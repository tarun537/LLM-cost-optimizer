# LLM Prompts and Output Schema

## 1. Purpose

Meterline uses an LLM to convert a user's natural-language description of an AI workload into structured workload data.

For example, a user might write:

> We run a customer-support chatbot with around 80,000 requests per month. Each request uses approximately 2,000 input tokens and 400 output tokens. Most questions are repetitive, so caching may help. We currently use GPT-4o and need responses within three seconds.

The AI extraction feature converts this description into structured fields that the cost engine can process.

The LLM is used only for understanding and extracting workload information. **All pricing calculations, baseline costs, optimization calculations, and savings estimates are performed by the deterministic backend cost engine.**

## 2. Model and Configuration

The backend supports configurable LLM providers.

Current development configuration:

- Provider: Google Gemini
- SDK: Official Google GenAI SDK (`@google/genai`)
- Model: `gemini-3.5-flash-lite`
- Output format: Structured JSON
- Maximum generated output: 800 tokens
- Timeout: Configurable through `LLM_TIMEOUT_MS`
- Retry behavior: Disabled at the provider request level
- Daily application budget: $5

The API key is stored in the backend environment and is never sent to the frontend.

Relevant environment variables:

```env
LLM_PROVIDER=gemini
LLM_API_KEY=your_private_api_key
LLM_MODEL=gemini-3.5-flash-lite
LLM_TIMEOUT_MS=15000
AI_DAILY_BUDGET_USD=5
AI_MAX_INPUT_LENGTH=2000
```

Never commit real API keys or other credentials to GitHub.

## 3. System Prompt

The system prompt establishes the model's role and limits its responsibilities.

```text
You are Meterline's AI workload extraction assistant.

Your task is to extract structured information about a user's
LLM or AI API workload from the description provided.

Extract only information that is explicitly stated or can be
reasonably interpreted from the user's description.

Rules:

1. Do not invent missing values.
2. Do not calculate API costs, monthly spending, or savings.
3. Do not recommend a cheaper model or optimization strategy.
4. Do not assume a provider or model when the user has not
   specified one.
5. If a numeric value is missing or unclear, return null
   where the schema permits it.
6. Preserve the user's stated performance requirements.
7. Do not change the user's request or reinterpret its
   business purpose.
8. Use the supported task type, provider, quality, and
   latency values defined by the output schema.
9. Extract monthly request volume, average input tokens,
   average output tokens, and cacheable input percentage
   only when supported by the description.
10. Set batch eligibility only when the description provides
    enough information to determine whether asynchronous
    processing is acceptable.
11. Keep notes concise and do not include unsupported claims.
12. Return only data that conforms to the required JSON schema.

The extracted information will be shown to the user for
review and editing before it is used by the cost engine.

Accuracy is more important than filling every field.
```

## 4. User Prompt Template

The user prompt supplies the workload description to the model.

```text
Extract the workload information from the following
description and return it using the required JSON schema.

Workload description:

{{USER_WORKLOAD_DESCRIPTION}}

Do not calculate costs or make optimization recommendations.
Extract only the workload details.
```

`{{USER_WORKLOAD_DESCRIPTION}}` represents the user's input supplied by the backend. It is not a literal value sent to the model.

## 5. Output Schema

The model must return structured JSON representing a workload.

Example output:

```json
{
  "name": "Customer Support Chatbot",
  "taskType": "customer_support",
  "provider": "openai",
  "modelName": "gpt-4o",
  "monthlyRequests": 80000,
  "averageInputTokens": 2000,
  "averageOutputTokens": 400,
  "cacheableInputPercentage": 60,
  "batchEligible": false,
  "qualityRequirement": "high",
  "latencyRequirement": "under_3s",
  "notes": "Customer-support chatbot. Responses are required within three seconds."
}
```

The example is illustrative. Values must come from the actual workload description rather than being copied as defaults.

### Field descriptions

| Field | Purpose |
|---|---|
| `name` | Workload name |
| `taskType` | Type of AI workload |
| `provider` | LLM provider, when specified |
| `modelName` | Current model, when specified |
| `monthlyRequests` | Estimated monthly API requests |
| `averageInputTokens` | Average input tokens per request |
| `averageOutputTokens` | Average output tokens per request |
| `cacheableInputPercentage` | Estimated percentage of reusable input |
| `batchEligible` | Whether asynchronous batch processing is acceptable |
| `qualityRequirement` | Required output quality |
| `latencyRequirement` | Required response-time category |
| `notes` | Additional workload information |

## 6. Validation and User Review

LLM output is treated as untrusted input.

The backend validates the response against the application's structured schema before accepting it.

Validation checks include:

- Required fields and supported data types.
- Valid task type, provider, quality, and latency values.
- Positive request and token counts.
- Cacheable input percentage between 0 and 100.
- Valid optional values and string-length limits.
- Rejection of malformed or unexpected output.

Invalid output must not be passed directly to the cost engine.

After successful extraction, the frontend displays the extracted workload for user review. Users can correct missing or inaccurate information before proceeding.

Manual workload entry remains available when AI extraction is unavailable or unsuitable.

## 7. Why These Prompts Were Designed This Way

### Separation of responsibilities

The LLM extracts workload information, while the backend cost engine performs all financial calculations.

This separation prevents generated AI responses from becoming the source of financial calculations.

### Avoiding invented information

Workload descriptions are often incomplete. The prompt instructs the model not to guess missing request counts, token usage, providers, or model names.

This reduces the risk of misleading cost estimates.

### Structured output

JSON output makes it easier for the backend to validate extracted information and convert it into the application's workload format.

### User confirmation

The extracted information is reviewed by the user before analysis. This is important because an incorrect token count or request volume can significantly affect the estimated monthly cost.

### Security and budget controls

The API key stays on the backend. Input length limits, request rate limits, timeouts, and the daily application spending budget help control misuse and unexpected API expenses.

## 8. Approaches Tried or Avoided

| Approach | Problem | Decision |
|---|---|---|
| Free-form text output | Difficult to validate and process consistently | Use structured JSON |
| Letting the LLM calculate costs | Generated calculations may be inconsistent or incorrect | Use the deterministic cost engine |
| Guessing missing workload values | Can produce misleading financial estimates | Preserve missing values and require user review |
| Automatically accepting extracted data | Extraction errors could affect recommendations | Add a review and editing step |
| Retrying every failed request | Could increase API usage and spending | Disable automatic provider retries |
| Sending the API key to the frontend | Exposes credentials to users | Keep all LLM requests on the backend |

## 9. Limitations

- Extraction accuracy depends on the completeness and clarity of the user's description.
- Approximate request volumes and token counts may require user correction.
- The model may return incomplete or invalid data; backend validation is therefore required.
- Provider availability, model behavior, and API pricing can change.
- AI extraction does not replace human review.
- The application-level daily budget is not a guarantee of an absolute provider billing limit. Provider-side spending alerts and limits should also be configured.

## 10. Final Design Decision

Meterline uses the LLM as a workload-understanding tool, not as a financial decision-making engine.

The final workflow is:

1. User describes an AI workload.
2. Backend sends the description to the configured LLM provider.
3. The model extracts structured workload information.
4. Backend validates the returned data.
5. User reviews and edits the extracted workload.
6. The deterministic cost engine calculates baseline costs and optimization scenarios.

This design keeps the AI-assisted experience convenient while keeping financial calculations predictable, testable, and independent of LLM-generated estimates.