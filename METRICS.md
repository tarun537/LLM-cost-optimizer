# Product & Engineering Metrics — LLM Cost Optimizer

> **Status:** Metric framework defined in Phase 1. Event tracking and telemetry instrumentation will be wired in later phases.

---

## 1. North Star Metric

- **Metric:** **Weekly Completed Optimization Reports with Actionable Savings Identified**
- **Why It Matters:** Measures whether users successfully translate raw workload parameters (or AI intake descriptions) into a concrete cost-optimization decision.

## 2. Three Input Metrics

1. **Workload Analysis Completion Rate**
   - Definition: `% of users starting workload input who reach a full cross-provider cost comparison.`
2. **AI Intake Parse Success Rate**
   - Definition: `% of natural-language workload descriptions parsed into valid structured schemas on the first pass (Phase 4+).`
3. **Report Export / Lead Conversion Rate**
   - Definition: `% of completed analyses resulting in a saved/exported report or consultation lead submission (Phase 5+).`

## 3. Instrumentation Plan

- **Frontend Events (Planned):** `landing_viewed`, `health_check_status`, `workload_started`, `ai_intake_submitted`, `comparison_viewed`, `report_exported`, `lead_submitted`.
- **Backend Events (Planned):** API latency, validation error rates, AI intake schema fallback count, database query duration.
- **Privacy Guardrail:** Never log PII or raw sensitive customer prompt payloads in analytics events.

## 4. Decision Thresholds

- **API Health / Uptime:** Investigate immediately if `/api/health` availability drops below `99.5%`.
- **AI Intake Validation Failure Rate:** Refine system prompt/schema if first-pass Zod validation failures exceed `5%`.
- **Funnel Drop-off:** Simplify intake form if Workload Analysis Completion Rate falls below `40%`.
