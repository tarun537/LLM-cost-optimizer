# Pricing Sources — LLM Cost Optimizer

> **Policy:** All prices below are verified from official provider pricing documentation with exact check dates. Unsupported models fail closed and are never silently substituted. AI-intake budget accounting (`aiModelPricing.ts`) delegates directly to the authoritative Phase 5 pricing registry (`backend/src/modules/pricing/pricing.registry.ts`).

**Currency & Units:** All prices are in **USD** per **1,000,000 (1M) tokens**.

---

## 1. OpenAI

- **Official Pricing URL:** `https://openai.com/api/pricing/`
- **Deprecations URL:** `https://platform.openai.com/docs/deprecations`
- **Checked Date:** `2026-12-18`

### Models Tracked (Legacy Baseline-Only — Scheduled Shutdown `2027-01-14`)

- `gpt-4o` (`deprecated`, notice `2026-10-14`, shutdown `2027-01-14`; alias `gpt-4o-2024-08-06`): input `$2.50` / output `$10.00` per 1M tokens — `https://openai.com/api/pricing/` — checked `2026-12-18`
  - Prompt caching: write N/A / read `$1.25` per 1M tokens (min 1,024 tokens) — `https://openai.com/api/pricing/` — checked `2026-12-18`
  - Batch API: input `$1.25` / output `$5.00` per 1M tokens (50% discount) | Context: `128,000`, Max Output: `16,384`
- `gpt-4o-mini` (`deprecated`, notice `2026-10-14`, shutdown `2027-01-14`; alias `gpt-4o-mini-2024-07-18`): input `$0.15` / output `$0.60` per 1M tokens — `https://openai.com/api/pricing/` — checked `2026-12-18`
  - Prompt caching: write N/A / read `$0.075` per 1M tokens (min 1,024 tokens) — `https://openai.com/api/pricing/` — checked `2026-12-18`
  - Batch API: input `$0.075` / output `$0.30` per 1M tokens | Context: `128,000`, Max Output: `16,384`
- `gpt-4.1` (`deprecated`, notice `2026-10-14`, shutdown `2027-01-14`; alias `gpt-4.1-2025-04-14`): input `$2.00` / output `$8.00` per 1M tokens — `https://openai.com/api/pricing/` — checked `2026-12-18`
  - Prompt caching: write N/A / read `$0.50` per 1M tokens (min 1,024 tokens) — `https://openai.com/api/pricing/` — checked `2026-12-18`
  - Batch API: input `$1.00` / output `$4.00` per 1M tokens | Context: `1,047,576`, Max Output: `32,768`
- `gpt-4.1-mini` (`deprecated`, notice `2026-10-14`, shutdown `2027-01-14`; alias `gpt-4.1-mini-2025-04-14`): input `$0.40` / output `$1.60` per 1M tokens — `https://openai.com/api/pricing/` — checked `2026-12-18`
  - Prompt caching: write N/A / read `$0.10` per 1M tokens (min 1,024 tokens) — `https://openai.com/api/pricing/` — checked `2026-12-18`
  - Batch API: input `$0.20` / output `$0.80` per 1M tokens | Context: `1,047,576`, Max Output: `32,768`

- **Conditions:** Historical standard and batch pricing is preserved for existing/historical baseline cost calculations. All four entries are marked `status: 'deprecated'` and are excluded from active `GET /api/pricing` defaults, model downgrades, and routing recommendations. Batch API requires 24-hour asynchronous SLA; Batch and prompt caching are never stacked.

---

## 2. Anthropic

- **Official Pricing URL:** `https://www.anthropic.com/pricing`
- **Checked Date:** `2026-12-18`

### Models Tracked

- `claude-sonnet-5-5`: input `$2.00` / output `$10.00` per 1M tokens — `https://www.anthropic.com/pricing` — checked `2026-12-18`
  - Prompt caching: write `$2.50` (1.25x, 5m TTL) or `$4.00` (2.0x, 1h TTL) / read `$0.10` (0.05x base input) per 1M tokens — `https://www.anthropic.com/pricing` — checked `2026-12-18`
  - Batch API: input `$1.00` / output `$5.00` per 1M tokens (50% discount) | Context: `1,000,000`, Max Output: `128,000`
- `claude-haiku-5-5` (prompts `<= 100,000` input tokens): input `$0.10` / output `$0.50` per 1M tokens — `https://www.anthropic.com/pricing` — checked `2026-12-18`
  - Prompt caching: write `$0.125` (1.25x, 5m TTL) or `$0.20` (2.0x, 1h TTL) / read `$0.01` per 1M tokens — `https://www.anthropic.com/pricing` — checked `2026-12-18`
  - Batch API: input `$0.05` / output `$0.25` per 1M tokens
- `claude-haiku-5-5` (prompts `> 100,000` input tokens): input `$0.50` / output `$2.50` per 1M tokens — `https://www.anthropic.com/pricing` — checked `2026-12-18`
  - Prompt caching: write `$0.625` (1.25x, 5m TTL) or `$1.00` (2.0x, 1h TTL) / read `$0.05` per 1M tokens — `https://www.anthropic.com/pricing` — checked `2026-12-18`
  - Context: `1,000,000`, Max Output: `128,000`

- **Conditions:** Global endpoint pricing shown (US-only data routing adds `1.1x`). Cache writes incur `1.25x` (5m TTL) or `2.0x` (1h TTL) on initial write (excluded from steady-state read savings).

---

## 3. Google (Gemini API)

- **Official Pricing URL:** `https://ai.google.dev/gemini-api/docs/pricing`
- **Official Models URL:** `https://ai.google.dev/gemini-api/docs/models`
- **Checked Date:** `2026-12-18`

### Models Tracked

- `gemini-3.5-flash-lite` (Active, Standard Paid Tier): input `$0.30` / output `$2.50` per 1M tokens (includes response + reasoning/thinking tokens) — `https://ai.google.dev/gemini-api/docs/pricing` — checked `2026-12-18`
  - Prompt caching: write N/A (`$1.00`/1M/hr storage) / read `$0.03` per 1M tokens — `https://ai.google.dev/gemini-api/docs/pricing` — checked `2026-12-18`
  - Batch API: input `$0.15` / output `$1.25` per 1M tokens | Context: `1,048,576`, Max Output: `65,536`
- `gemini-2.5-flash-lite` (Active, Standard Paid Tier): input `$0.10` / output `$0.40` per 1M tokens — `https://ai.google.dev/gemini-api/docs/pricing` — checked `2026-12-18`
  - Prompt caching: write N/A / read `$0.01` per 1M tokens — `https://ai.google.dev/gemini-api/docs/pricing` — checked `2026-12-18`
  - Batch API: input `$0.05` / output `$0.20` per 1M tokens | Context: `1,048,576`, Max Output: `65,536`
- `gemini-2.5-flash` (Deprecated — baseline estimation only): input `$0.30` / output `$2.50` per 1M tokens — `https://ai.google.dev/gemini-api/docs/pricing` — checked `2026-12-18`
  - Prompt caching: write N/A / read `$0.03` per 1M tokens — `https://ai.google.dev/gemini-api/docs/pricing` — checked `2026-12-18`
  - Batch API: input `$0.15` / output `$1.25` per 1M tokens | Context: `1,048,576`, Max Output: `65,536`
- `gemini-2.5-pro` (Deprecated — baseline estimation only, `<= 200k` prompt tier): input `$1.25` / output `$10.00` per 1M tokens — `https://ai.google.dev/gemini-api/docs/pricing` — checked `2026-12-18`
  - Batch API: input `$0.625` / output `$5.00` per 1M tokens | Context: `1,048,576`, Max Output: `65,536`

- **Conditions:** Google AI Studio also offers a rate-limited Free Tier; Standard Paid Tier rates are used conservatively. Vertex AI Provisioned Throughput (GSUs) depends on model burndown rates and term/region, so committed capacity is marked unavailable for standard Gemini API entries.

---

## 4. Mistral

- **Official Pricing URL:** `https://mistral.ai/pricing`
- **Official Models URL:** `https://docs.mistral.ai`
- **Checked Date:** `2026-12-18`

### Models Tracked

- `mistral-large-4` (Mistral Large 4; rolling alias `mistral-large-latest`): input `$0.70` / output `$2.10` per 1M tokens — `https://mistral.ai/pricing` — checked `2026-12-18`
  - Prompt caching: write N/A / read `$0.07` per 1M tokens — `https://mistral.ai/pricing` — checked `2026-12-18`
  - Batch API: input `$0.35` / output `$1.05` per 1M tokens | Context: `1,048,576`
- `mistral-small-2603` (Mistral Small 4; snapshot `mistral-small-4-0-26-03`, rolling alias `mistral-small-latest`): input `$0.15` / output `$0.60` per 1M tokens — `https://mistral.ai/pricing` — checked `2026-12-18`
  - Batch API: input `$0.075` / output `$0.30` per 1M tokens | Context: `256,000`

- **Conditions:** Canonical versioned API IDs are paired directly with their rolling `-latest` aliases so model version, display name, and pricing cannot drift. Global endpoint pricing shown; US/EU regional processing adds `~10%` surcharge. Max output tokens are omitted where not explicitly verified.

---

## 5. DeepSeek

- **Official Pricing URL:** `https://api-docs.deepseek.com`
- **Checked Date:** `2026-12-18`

### Models Tracked

- `deepseek-flash` (DeepSeek-V4.1-Flash — **Peak UTC Window**: `01:00–04:00` & `06:00–10:00 UTC` Mon–Fri excl. Chinese holidays): input `$0.30` / output `$1.20` per 1M tokens — `https://api-docs.deepseek.com` — checked `2026-12-18`
  - Prompt caching: write N/A / read `$0.006` per 1M tokens — `https://api-docs.deepseek.com` — checked `2026-12-18`
- `deepseek-flash` (DeepSeek-V4.1-Flash — **Off-Peak UTC Window**: all other UTC hours, weekends, and Chinese holidays — 50% off Peak): input `$0.15` / output `$0.60` per 1M tokens — `https://api-docs.deepseek.com` — checked `2026-12-18`
  - Prompt caching: write N/A / read `$0.003` per 1M tokens — `https://api-docs.deepseek.com` — checked `2026-12-18`

- **Conditions:** Both windows are stored explicitly in `timeOfDayPricing` (`pricingWindow: 'peak' | 'off_peak'`). When no window is specified by the caller, the engine defaults conservatively to **Peak**. Note: verified `api-docs.deepseek.com` Peak output for `deepseek-flash` is `$1.20`/1M (`$1.32`/1M belongs to `deepseek-v4-pro` Peak input cache-miss). Context window and max output are marked `null` until verified, so large-context recommendations exclude it safely.

---

## 6. Hosted Open-Weight / Self-Hosted (`other_self_hosted`)

- **Status:** Marked **unsupported** (`UNSUPPORTED_MODEL_PRICING`) in the cost engine because self-hosted GPU cluster or custom third-party inference costs depend on deployment hardware, quantization, and utilization rather than uniform public per-token rates.
