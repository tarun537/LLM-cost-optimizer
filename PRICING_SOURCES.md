# Pricing Sources — LLM Cost Optimizer

> **Policy:** All prices below are verified from official provider pricing documentation with exact check dates. Unsupported models fail closed and are never silently substituted. AI-intake budget accounting (`aiModelPricing.ts`) delegates directly to the authoritative Phase 5 pricing registry (`backend/src/modules/pricing/pricing.registry.ts`).

**Currency & Units:** All prices are in **USD** per **1,000,000 (1M) tokens**.

---

## 1. OpenAI

- **Official Pricing URL:** `https://openai.com/api/pricing/`
- **Deprecations URL:** `https://platform.openai.com/docs/deprecations`
- **Checked Date:** `2026-12-18`
- **Models Tracked (Legacy Baseline-Only — Scheduled Shutdown `2027-01-14`):**
  - `gpt-4o` (`deprecated`, notice `2026-10-14`, shutdown `2027-01-14`; alias `gpt-4o-2024-08-06`): `$2.50` / 1M input, `$10.00` / 1M output | Cached input: `$1.25` / 1M (min 1,024 tokens) | Batch API: `$1.25` input / `$5.00` output (50% discount) | Context: `128,000`, Max Output: `16,384`
  - `gpt-4o-mini` (`deprecated`, notice `2026-10-14`, shutdown `2027-01-14`; alias `gpt-4o-mini-2024-07-18`): `$0.15` / 1M input, `$0.60` / 1M output | Cached input: `$0.075` / 1M (min 1,024 tokens) | Batch API: `$0.075` input / `$0.30` output | Context: `128,000`, Max Output: `16,384`
  - `gpt-4.1` (`deprecated`, notice `2026-10-14`, shutdown `2027-01-14`; alias `gpt-4.1-2025-04-14`): `$2.00` / 1M input, `$8.00` / 1M output | Cached input: `$0.50` / 1M (min 1,024 tokens) | Batch API: `$1.00` input / `$4.00` output | Context: `1,047,576`, Max Output: `32,768`
  - `gpt-4.1-mini` (`deprecated`, notice `2026-10-14`, shutdown `2027-01-14`; alias `gpt-4.1-mini-2025-04-14`): `$0.40` / 1M input, `$1.60` / 1M output | Cached input: `$0.10` / 1M (min 1,024 tokens) | Batch API: `$0.20` input / `$0.80` output | Context: `1,047,576`, Max Output: `32,768`
- **Conditions:** Historical standard & batch pricing is preserved for existing/historical baseline cost calculations. All four entries are marked `status: 'deprecated'` and are excluded from active `GET /api/pricing` defaults, model downgrades, and routing recommendations. Batch API requires 24-hour asynchronous SLA; Batch and prompt caching are never stacked.

## 2. Anthropic

- **Official Pricing URL:** `https://www.anthropic.com/pricing`
- **Checked Date:** `2026-12-18`
- **Models Tracked:**
  - `claude-sonnet-5-5`: `$2.00` / 1M input, `$10.00` / 1M output | Cache read: `$0.10` / 1M (0.05x base input) | Batch API: `$1.00` input / `$5.00` output (50% discount) | Context: `1,000,000`, Max Output: `128,000`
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
  - `mistral-large-4` (Mistral Large 4; rolling alias `mistral-large-latest`): `$0.70` / 1M input, `$2.10` / 1M output | Cached input: `$0.07` / 1M | Batch: `$0.35` input / `$1.05` output | Context: `1,048,576`
  - `mistral-small-2603` (Mistral Small 4; snapshot `mistral-small-4-0-26-03`, rolling alias `mistral-small-latest`): `$0.15` / 1M input, `$0.60` / 1M output | Batch: `$0.075` input / `$0.30` output | Context: `256,000`
- **Conditions:** Canonical versioned API IDs are paired directly with their rolling `-latest` aliases so model version, display name, and pricing cannot drift. Global endpoint pricing shown; US/EU regional processing adds `~10%` surcharge. Max output tokens are omitted where not explicitly verified.

## 5. DeepSeek

- **Official Pricing URL:** `https://api-docs.deepseek.com`
- **Checked Date:** `2026-12-18`
- **Models Tracked:**
  - `deepseek-flash` (DeepSeek-V4.1-Flash):
    - **Peak UTC Window (`01:00–04:00` & `06:00–10:00 UTC` Mon–Fri excl. Chinese holidays):** `$0.30` / 1M input cache-miss, `$1.20` / 1M output, `$0.006` / 1M cache-hit
    - **Off-Peak UTC Window (all other UTC hours, weekends, and Chinese holidays — 50% off Peak):** `$0.15` / 1M input cache-miss, `$0.60` / 1M output, `$0.003` / 1M cache-hit
- **Conditions:** Both windows are stored explicitly in `timeOfDayPricing` (`pricingWindow: 'peak' | 'off_peak'`). When no window is specified by the caller, the engine defaults conservatively to **Peak**. Note: verified `api-docs.deepseek.com` Peak output for `deepseek-flash` is `$1.20`/1M (`$1.32`/1M belongs to `deepseek-v4-pro` Peak input cache-miss). Context window and max output are marked `null` until verified, so large-context recommendations exclude it safely.

## 6. Hosted Open-Weight / Self-Hosted (`other_self_hosted`)

- **Status:** Marked **unsupported** (`UNSUPPORTED_MODEL_PRICING`) in the cost engine because self-hosted GPU cluster or custom third-party inference costs depend on deployment hardware, quantization, and utilization rather than uniform public per-token rates.
