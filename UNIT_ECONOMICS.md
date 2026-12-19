# Unit Economics — Meterline (LLM Cost Optimizer)

> **Disclaimer:** Meterline currently has **\$0 actual revenue, 0 paying customers, and unmeasured production hosting traffic**. Every figure below is an **illustrative planning assumption** to test business viability, not observed financial performance.

---

## 1. Illustrative Revenue & ARPA Assumptions

Assuming the planned Pro/Team SaaS tier from `GTM.md` launches at **\$99/month** with an illustrative mix of 90% Pro accounts (\$99/month) and 10% Team/Advisory upgrades (\$249/month, hypothetical):

- **Illustrative ARPA Formula:** `(0.90 × \$99) + (0.10 × \$249) = \$89.10 + \$24.90 = \$114.00 / month` (illustrative assumption).

## 2. Variable & Infrastructure Cost Assumptions (COGS)

1. **AI Workload Extraction (`POST /api/ai-intake/extract`):**
   - Configured default model: `gemini-3.5-flash-lite` (`\$0.30` / 1M input tokens, `\$2.50` / 1M output tokens including thinking tokens).
   - Illustrative session: `2` AI extractions per user session, each using `1,000` input tokens and `350` output tokens:
     - Input cost per call: `(1,000 / 1,000,000) × \$0.30 = \$0.0003`
     - Output cost per call: `(350 / 1,000,000) × \$2.50 = \$0.000875`
     - Cost per call: `\$0.001175` -> `\$0.00235` per 2-call session.
   - Even with 50 free-tier sessions per paid conversion, AI intake COGS per paid customer is `50 × \$0.00235 = \$0.1175`. Hard server-enforced cap limits total app AI spend to `\$5.00/UTC day` (`<= \$155/month` worst-case ceiling).
2. **Hosting, PostgreSQL & Transactional Email (Illustrative Baseline):**
   - Vercel static frontend + Render backend + managed PostgreSQL + Resend email tier: assumed **\$45/month** fixed baseline at early scale (e.g., 50 paid accounts -> `\$0.90 / account / month`).
3. **Illustrative Gross Margin:**
   - At 50 paid accounts: `Monthly COGS per paid account ≈ \$0.90 (infra) + \$0.12 (AI intake) = \$1.02`.
   - **Illustrative Gross Margin:** `(\$114.00 - \$1.02) / \$114.00 = 99.1%` (before payment processing fees of ~2.9% + \$0.30, or `~96%` net of Stripe fees — illustrative).

## 3. Customer Acquisition Cost (CAC) & Payback Assumptions

- **Organic / Content-Led Blend (Hypothesis):** Assuming `\$1,500/month` in content/founder-time equivalent + `\$500/month` targeted outbound tooling = `\$2,000/month` acquisition spend yielding `8` new paid accounts/month:
  - **Illustrative Blended CAC:** `\$2,000 / 8 = \$250` per paid customer.
- **Illustrative CAC Payback Period:**
  - `CAC / (ARPA × Gross Margin) = \$250 / (\$114.00 × 0.96) ≈ 2.28 months` (illustrative).

## 4. Illustrative ARR & Sensitivity Projections

- **Month 6 Illustrative Target (25 paid accounts):**
  - `MRR = 25 × \$114.00 = \$2,850/month` -> **\$34,200 ARR** (illustrative).
- **Month 12 Illustrative Target (75 paid accounts):**
  - `MRR = 75 × \$114.00 = \$8,550/month` -> **\$102,600 ARR** (illustrative).
- **Primary Sensitivity Drivers:**
  1. Free-to-paid conversion rate (`< 2%` raises CAC payback significantly).
  2. Monthly logo churn (if teams cancel immediately after a single optimization audit, LTV drops below CAC).
  3. AI intake abuse (mitigated by per-IP rate limiting and the PostgreSQL `\$5/UTC day` cap).
