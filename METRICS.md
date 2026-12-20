# Metrics — Meterline (LLM Cost Optimizer)

## North Star Metric

**Qualified High-Savings Reports Generated per Month**  
*(Definition: Completed cost analyses that identify ≥$1,000/month in validated, non-double-counted savings **and** capture a verified work email.)*

**Why this metric (and not DAU):**  
Most engineering teams only audit their LLM spend a few times a year—when an invoice spikes, before a board meeting, or when a major model drops. Measuring Daily Active Users (DAU) or retention streaks would optimize for the wrong behavior. Meterline's tool exists to turn cold technical visitors into qualified pipeline for committed-use capacity and the routing gateway[cite: 2]. A completed report with ≥$1,000/month in real savings and an email attached proves both **user value** (we found meaningful money they can actually save) and **business value** (they are large enough for Meterline's sales motion to be profitable)[cite: 4].

---

## 3 Input Metrics That Drive the North Star

1. **Visitor-to-Completed-Report Rate (%)**  
   Measures how effectively the landing page and intake flow (both plain-English AI intake and manual form) remove friction so cold traffic actually finishes a calculation.
2. **Completed-Report-to-Email-Capture Rate (%)**  
   Measures trust in the results page. Users only hand over their email after seeing the numbers[cite: 2]—if they bounce here, either the recommendations feel unconvincing or the savings aren't actionable.
3. **Shareable Report Viral Factor (Public URL Shares & Opens per Report)**  
   Tracks how often users copy their unique public URL (and how many new visitors arrive via those links with the Open Graph savings preview)[cite: 4]. This drives low-CAC organic growth.

---

## What We Would Instrument First

On day one, keep analytics lightweight and tied directly to the funnel (no bloated event taxonomy):

1. `intake_started` (with `mode`: `plain_english` vs. `manual`)
2. `ai_extraction_completed` / `ai_extraction_failed` (tracking fallback rate and latency)
3. `report_generated` (storing `total_monthly_spend`, `total_monthly_savings`, `is_high_savings` boolean, `workload_count`)
4. `email_captured` (triggered on report save; tagged with `spend_band` and `savings_tier`)
5. `share_url_copied` & `shared_report_viewed` (with referrer)
6. `meterline_cta_clicked` (clicks on the >$1,000/month call-booking CTA)

---

## What Number Would Make Us Change Direction

- **If Completed-Report-to-Email-Capture falls below 10% after 200 completed reports:** Users don't trust the math or don't see enough value to save the report. *Action:* Shift focus from acquisition to credibility—surface benchmark links inline, improve side-by-side model trade-offs, or add live prompt spot-checks.
- **If <5% of completed reports hit ≥$1,000/month in savings (even with healthy traffic):** Our GTM channels are attracting hobbyists and tiny side projects rather than Seed/Series A teams with real AI COGS. *Action:* Rework distribution toward technical buyers managing production spend and adjust landing-page positioning to filter out low-volume traffic.
