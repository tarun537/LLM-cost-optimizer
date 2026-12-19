# Go-To-Market (GTM) Strategy — Meterline (LLM Cost Optimizer)

> **Policy & Validation Status:** All segments, channels, conversion rates, and pricing tiers below are **unvalidated planning hypotheses**. They must not be treated as verified market research until three or more practitioner interviews are completed and recorded in `CUSTOMER_CONVERSATIONS.md`.

---

## 1. Target Customers (Hypothesis)

Meterline targets **seed-to-Series-B software companies** running production LLM features with monthly API spend between **\$1,000 and \$50,000** (unvalidated range). The primary buyer and technical champion is a **VP of Engineering, CTO, or Lead AI Engineer** responsible for both product quality and cloud/inference gross margins. Secondary stakeholders include FinOps and Product leads evaluating unit costs per customer request.

## 2. Customer Pain Points

Teams building AI features frequently overpay because they:

- Default to flagship frontier models for routine classification, summarization, or support triage.
- Send uncached repeated system instructions and static RAG context on every request.
- Run asynchronous background jobs on real-time pricing instead of batch APIs.
- Lack deterministic, workload-level visibility separating safe compatible optimizations from risky cross-provider downgrades that require quality evaluation.

## 3. Product Positioning

Meterline is positioned as a **transparent, deterministic LLM FinOps analyzer** rather than an opaque proxy or auto-router. Teams model workloads without sharing production API keys, review exact `BigInt` token math backed by official provider pricing pages, and see validated compatible savings separated from conditional cross-provider alternatives (`uncertain_needs_eval`).

## 4. Acquisition Channels (Planned)

1. **Developer-Led Content & Open Benchmarks:** Technical teardown posts showing real math for prompt caching, DeepSeek peak/off-peak UTC windows, and OpenAI legacy deprecation migrations (Dev.to, Hacker News, engineering blogs).
2. **Product-Led Shareable Reports:** Users generate sanitized `/report/:token` links and Open Graph previews (`1200×630` PNG) to share savings findings internally with CTOs or FinOps peers, driving organic referral traffic.
3. **Targeted Outbound:** Direct outreach to AI engineering teams at startups hiring for LLM/RAG roles or discussing inference costs.

## 5. Launch Strategy & Conversion Funnel

- **Stage 1 (Current):** Local full-stack build complete; pending real customer discovery interviews (`CUSTOMER_CONVERSATIONS.md`) and production deployment.
- **Stage 2 (Planned Public Beta):** Launch free self-serve workload calculator + AI intake, instrumented with privacy-safe funnel events (`METRICS.md`).
- **Planned Funnel:** Landing Page Visitor -> Workload Input (`/workloads`) -> Deterministic Analysis (`/results`) -> Sanitized Report Share (`/report/:token`) or Consultation Lead Submission (`POST /api/leads`).

## 6. Pricing Hypotheses (Unvalidated)

- **Free Tier:** Manual & AI-assisted workload modeling, deterministic savings breakdown, and shareable public reports.
- **Pro / Team Tier (Hypothesis — \$99/month):** Saved multi-snapshot history, custom evaluation checklists, and pricing-change alerts when providers deprecate models or adjust token rates.
- **Advisory / Audit Engagement (Hypothesis):** Optional engineering consultation triggered via the `/results` lead capture form for teams seeking hands-on prompt caching or model-routing implementation.

## 7. Validation Plan & Business Risks

- **Validation Gate:** Conduct at least 3 structured 10–15 minute customer interviews (`CUSTOMER_CONVERSATIONS.md`) before locking Pro pricing or building paid billing.
- **Key Risks:**
  1. _Pricing Drift:_ Provider token rates change frequently, requiring disciplined `PRICING_SOURCES.md` updates.
  2. _Trust Barrier:_ Engineering teams may distrust savings claims unless quality-evaluation caveats remain prominent.
  3. _Low Retention:_ One-time calculators risk low repeat usage unless ongoing pricing-alert or monitoring workflows prove valuable.
