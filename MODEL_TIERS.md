# Model Quality Tiers — LLM Cost Optimizer

> **Policy:** Do not fabricate benchmark scores or assume a cheaper model is automatically suitable for every workload. Quality suitability is gated by capability tier, context window, and latency constraints, and cross-tier or cross-provider alternatives are explicitly flagged as `uncertain_needs_eval`.

---

## Tier Definitions

- **`frontier` (Tier 1 — Complex Reasoning & Critical Quality):** Supports `basic`, `medium`, `high`, and `critical` quality workloads (complex reasoning, high-stakes code generation, multi-step synthesis).
- **`balanced` (Tier 2 — General Production):** Supports `basic`, `medium`, and `high` quality workloads (standard RAG, customer support, structured extraction, summarization).
- **`fast` (Tier 3 — High-Volume / Low-Latency / Cost-Optimized):** Primarily suited for `basic` and `medium` (and selected `high`-quality extraction/classification) workloads; **never** recommended automatically for `critical` quality workloads.

---

## Provider Classifications (`backend/src/modules/pricing/pricing.registry.ts`)

### 1. OpenAI (`https://openai.com/api/pricing/`, `https://platform.openai.com/docs/deprecations`, checked `2026-12-18`)

- `gpt-4o` (`deprecated` — shutdown `2027-01-14`) — `frontier` (`128k` context, `16,384` max output) | Baseline lookup only; excluded from active recommendations
- `gpt-4.1` (`deprecated` — shutdown `2027-01-14`) — `frontier` (`1M` context, `32,768` max output) | Baseline lookup only; excluded from active recommendations
- `gpt-4.1-mini` (`deprecated` — shutdown `2027-01-14`) — `balanced` (`1M` context, `32,768` max output) | Baseline lookup only; excluded from active recommendations
- `gpt-4o-mini` (`deprecated` — shutdown `2027-01-14`) — `fast` (`128k` context, `16,384` max output) | Baseline lookup only; excluded from active recommendations

### 2. Anthropic (`https://www.anthropic.com/pricing`, checked `2026-12-18`)

- `claude-sonnet-5-5` — `frontier` (`1M` context, `128k` max output) | Quality: `basic..critical` | Latency: `flexible`, `under_5s`, `under_2s`
- `claude-haiku-5-5` — `fast` (`1M` context, `128k` max output) | Quality: `basic..high` | Latency: `flexible..under_500ms`

### 3. Google (`https://ai.google.dev/gemini-api/docs/models`, checked `2026-12-18`)

- `gemini-3.5-flash-lite` — `fast` (`1M` context, `65,536` max output) | Quality: `basic..high` | Latency: `flexible..under_500ms`
- `gemini-2.5-flash-lite` — `fast` (`1M` context, `65,536` max output) | Quality: `basic..medium` | Latency: `flexible..under_500ms`
- `gemini-2.5-flash` (`deprecated`) — `balanced` | Retained for baseline cost lookup only
- `gemini-2.5-pro` (`deprecated`) — `frontier` | Retained for baseline cost lookup only

### 4. Mistral (`https://docs.mistral.ai`, checked `2026-12-18`)

- `mistral-large-4` (alias `mistral-large-latest`) — `frontier` (`1M` context) | Quality: `basic..critical` | Latency: `flexible`, `under_5s`, `under_2s`
- `mistral-small-2603` (aliases `mistral-small-4-0-26-03`, `mistral-small-latest`) — `fast` (`256k` context) | Quality: `basic..medium` | Latency: `flexible..under_500ms`

### 5. DeepSeek (`https://api-docs.deepseek.com`, checked `2026-12-18`)

- `deepseek-flash` — `fast` (unverified context window omitted; excluded from large-context automatic recommendations) | Quality: `basic..high` | Latency: `flexible`, `under_5s`, `under_2s`

---

## Suitability & Evaluation Rules

- **Estimates, Not Guarantees:** Quality and latency compatibility classifications are deterministic estimates (`isEstimateOnly: true`) derived from documented capability tiers and stated workload requirements, never benchmark guarantees.
- **Separated Alternative Groups:** Alternatives are partitioned into `compatible` (same provider and same-or-higher tier), `conditional` (`uncertain_needs_eval`: cross-provider or lower-tier alternatives requiring evaluation), and `incompatible` (failing quality, latency, context window, output limit, or deprecated status).
- **Primary vs Conditional Savings Isolation:** Only `compatible` alternatives contribute to primary optimized cost and estimated savings; `conditional` alternatives (`uncertain_needs_eval`) are excluded from primary savings and surfaced separately as potential additional savings pending evaluation.
- Models with `status: 'deprecated'` or `contextWindow: null` are excluded from automatic downgrade/alternative recommendations.
