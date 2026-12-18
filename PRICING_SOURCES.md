# Pricing Sources — LLM Cost Optimizer

> **Policy:** All prices below are verified from official provider pricing documentation with exact check dates. Unsupported models fail closed and are never silently substituted. AI-intake budget accounting (`aiModelPricing.ts`) delegates directly to the authoritative Phase 5 pricing registry (`backend/src/modules/pricing/pricing.registry.ts`).

**Currency & Units:** All prices are in **USD** per **1,000,000 (1M) tokens**.

---

## 1. OpenAI

- **Official Pricing URL:** `https://openai.com/api/pricing/`
- **Checked Date:** `2026-12-18`
- **Models Tracked:**
  - `gpt-4o`: `$2.50` / 1M input, `$10.00` / 1M output | Cached input: `$1.25` / 1M (min 1,024 tokens) | Batch API: `$1.25` input / `$5.00` output (50% discount) | Context: `128,000`, Max Output: `16,384`
  - `gpt-4o-mini`: `$0.15` / 1M input, `$0.60` / 1M output | Cached input: `$0.075` / 1M (min 1,024 tokens) | Batch API: `$0.075` input / `$0.30` output | Context: `128,000`, Max Output: `16,384`
  - `gpt-4.1`: `$2.00` / 1M input, `$8.00` / 1M output | Cached input: `$0.50` / 1M (min 1,024 tokens) | Batch API: `$1.00` input / `$4.00` output | Context: `1,047,576`, Max Output: `32,768`
  - `gpt-4.1-mini`: `$0.40` / 1M input, `$1.60` / 1M output | Cached input: `$0.10` / 1M (min 1,024 tokens) | Batch API: `$0.20` input / `$0.80` output | Context: `1,047,576`, Max Output: `32,768`
- **Conditions:** Batch API requires 24-hour asynchronous SLA; Batch and prompt caching are not stacked in the engine to prevent double-counting.

## 2. Anthropic

- **Official Pricing URL:** `https://www.anthropic.com/pricing`
- **Checked Date:** `2026-12-18`
- **Models Tracked:**
  - `claude-sonnet-5-5`: `$2.00` / 1M input, `$10.00` / 1M output | Cache read: `$0.20` / 1M (0.1x base input) | Batch API: `$1.00` input / `$5.00` output (50% discount) | Context: `1,000,000`, Max Output: `128,000`
  - `claude-haiku-5-5`:
    - Prompts `<= 100,000` input tokens: `$0.10` / 1M input, `$0.50` / 1M output | Cache read: `$0.01` / 1M | Batch: `$0.05` input / `$0.25` output
    - Prompts `> 100,000` input tokens: `$0.50` / 1M input, `$2.50` / 1M output | Cache read: `$0.05` / 1M | Context: `1,000,000`, Max Output: `128,000`
- **Conditions:** Global endpoint pricing shown (US-only data routing adds `1.1x`). Cache writes incur `1.25x` (5m TTL) or `2.0x` (1h TTL) on initial write (excluded from steady-state read savings).

## 3. Google (Gemini API)

- **Official Pricing URL:** `https://ai.google.dev/gemini-api/docs/pricing`
- **Official Models URL:** `https://ai.google.dev/gemini-api/docs/models`
- **Checked Date:** `2026-12-18`
- **Models Tracked:**
  - `gemini-3.5-flash-lite` (Active, Standard Paid Tier): `$0.30` / 1M input, `$2.50` / 1M output (includes response + reasoning/thinking tokens) | Cached input: `$0.03` / 1M (`$1.00`/1M/hr storage) | Batch: `$0.15` input / `$1.25` output | Context: `1,048,576`, Max Output: `65,536`
  - `gemini-2.5-flash-lite` (Active, Standard Paid Tier): `$0.10` / 1M input, `$0.40` / 1M output | Cached input: `$0.01` / 1M | Batch: `$0.05` input / `$0.20` output | Context: `1,048,576`, Max Output: `65,536`
  - `gemini-2.5-flash` (Deprecated — baseline estimation only): `$0.30` / 1M input, `$2.50` / 1M output | Cached: `$0.03` / 1M | Batch: `$0.15` / `$1.25` | Context: `1,048,576`, Max Output: `65,536`
  - `gemini-2.5-pro` (Deprecated — baseline estimation only, `<=200k` prompt tier): `$1.25` / 1M input, `$10.00` / 1M output | Batch: `$0.625` / `$5.00` | Context: `1,048,576`, Max Output: `65,536`
- **Conditions:** Google AI Studio also offers a rate-limited Free Tier; Standard Paid Tier rates are used conservatively. Vertex AI Provisioned Throughput (GSUs) depends on model burndown rates and term/region, so committed capacity is marked unavailable for standard Gemini API entries.

## 4. Mistral

- **Official Pricing URL:** `https://mistral.ai/pricing`
- **Official Models URL:** `https://docs.mistral.ai`
- **Checked Date:** `2026-12-18`
- **Models Tracked:**
  - `mistral-large-latest` (Mistral Large 4): `$0.70` / 1M input, `$2.10` / 1M output | Cached input: `$0.07` / 1M | Batch: `$0.35` input / `$1.05` output | Context: `1,048,576`
  - `mistral-small-latest` (Mistral Small 4): `$0.15` / 1M input, `$0.60` / 1M output | Batch: `$0.075` input / `$0.30` output | Context: `256,000`
- **Conditions:** Global endpoint pricing shown; US/EU regional processing adds `~10%` surcharge. Max output tokens are omitted where not explicitly verified.

## 5. DeepSeek

- **Official Pricing URL:** `https://api-docs.deepseek.com`
- **Checked Date:** `2026-12-18`
- **Models Tracked:**
  - `deepseek-flash` (DeepSeek-V4.1-Flash): Peak standard cache-miss `$0.30` / 1M input, `$1.20` / 1M output | Peak cache-hit: `$0.006` / 1M input
- **Conditions:** Peak-hour rates (01:00–04:00 & 06:00–10:00 UTC Mon–Fri) are used conservatively as baseline; off-peak hours are 50% lower. Context window and max output are marked `null` until explicitly verified, so large-context recommendations do not select it blindly.

## 6. Hosted Open-Weight / Self-Hosted (`other_self_hosted`)

- **Status:** Marked **unsupported** (`UNSUPPORTED_MODEL_PRICING`) in the cost engine because self-hosted GPU cluster or custom third-party inference costs depend on deployment hardware, quantization, and utilization rather than uniform public per-token rates.
