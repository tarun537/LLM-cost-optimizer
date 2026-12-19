# Landing Page Copy — Meterline (LLM Cost Optimizer)

> **Alignment:** This copy matches the implemented landing page in `frontend/src/pages/LandingPage.tsx`. No fabricated customer testimonials, user counts, or guaranteed savings claims are shipped.

---

## 1. Hero Section

- **Headline:** `Stop Overpaying for Your AI Workloads.`
- **Subheadline:** `Understand your LLM spending, compare model alternatives, and discover opportunities to reduce API costs without sacrificing quality.`
- **Primary CTA:** `Analyze My LLM Costs` (links to `/workloads`)
- **Secondary CTA:** `How It Works` (anchors to `#how-it-works`)

## 2. Problem Section

- **Expensive premium models:** Teams often default to flagship reasoning models for classification, extraction, or simple routing where smaller models meet quality bars.
- **Unoptimized token usage:** Verbose system prompts, oversized retrieved context, and unconstrained output lengths silently multiply monthly token bills.
- **Lack of model routing:** Without task-level separation, high-volume low-complexity endpoints pay the same per-token rate as critical reasoning workflows.
- **Missed caching opportunities:** Repeated instruction prefixes and static context blocks are sent uncached even when providers support prompt caching or batch tiers.

## 3. How It Works

1. **Describe your workloads:** Capture each LLM-powered feature with its current provider, model identifier, request volume, token averages, and latency constraints.
2. **Analyze your spending:** Review structured usage profiles across all workloads to see where token volume, caching potential, and batch eligibility concentrate.
3. **Discover optimization opportunities:** Run deterministic cross-provider model comparison, tier matching, and transparent cost calculations.

## 4. Key Features

- **Multi-workload analysis:** Model every AI feature independently—from customer support chat to background data extraction—with its own volume and quality requirements.
- **Model comparison:** Organize provider, model identifier, and quality-tier constraints so alternatives can be evaluated against real workload requirements.
- **Cost optimization:** Identify prompt caching percentages and asynchronous batch eligibility before locking into expensive real-time inference.
- **Transparent calculations:** Built around explicit token math, verifiable official provider pricing, and auditable assumptions rather than opaque black-box estimates.

## 5. Social Proof Policy

No customer testimonials or usage metrics are displayed on the landing page because zero external customer interviews or production user counts have been collected yet.

## 6. Frequently Asked Questions (FAQ)

### How are model prices sourced?

All model prices are tracked directly from official provider pricing pages with explicit verification dates documented in `PRICING_SOURCES.md` and enforced by `backend/src/modules/pricing/pricing.registry.ts`.

### Will switching to a cheaper model hurt output quality?

Meterline separates validated compatible optimizations from cross-provider or lower-tier alternatives (`uncertain_needs_eval`). Conditional savings are excluded from primary savings totals and flagged as requiring quality and latency evaluation before adoption.

### Do I need to connect my production API keys?

No. Workload modeling works from token volume and request estimates (or optional natural-language descriptions) without requiring access to your production LLM keys.
