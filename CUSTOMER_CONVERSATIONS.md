 LLM cost optimizer

1. Purpose

This document records customer discovery responses collected during the development of LLM Cost Optimizer.

The objective was to understand how developers, startups, and AI product builders currently manage LLM API expenses, identify their challenges, and evaluate the potential usefulness of an LLM cost optimization tool.

Three separate questionnaires were shared with respondents from different target audience categories.

The responses are documented as received, with findings and product implications derived from their feedback.

2. Interview Overview

Interview	Target Audience	Status
A	A Developer	Response Received
B	Startup / Business	Response Received
C	AI Product Builder / Agency	Response Received

Response collection date: 17 December 2026

Respondents are identified by interview slot rather than personal names.

⸻

3. Interview A — A Developer

Background

The respondent builds small independent projects and primarily uses Google Gemini and OpenAI APIs.

Responses

Q1. Do you currently use AI APIs?

Yes. The respondent mainly uses Gemini and OpenAI, selecting providers based on rate limits and project requirements.

Q2. How do you track AI API expenses?

The respondent checks provider billing dashboards every few days, maintains a spending cap, and occasionally estimates token costs manually or through small scripts.

Q3. Have you experienced unexpectedly high API bills?

Yes. A retry loop running with almost no delay during debugging caused API usage to increase rapidly.

Q4. What is the biggest challenge when choosing models?

Determining whether a smaller, cheaper model is sufficiently capable for real-world inputs. Benchmarks do not always represent actual workload complexity.

Q5. Have you tried cost optimization?

Yes. Switching simple tasks such as formatting and basic extraction to smaller models reduced costs. Prompt reduction sometimes caused lower output quality and additional retries.

Q6. Would a cost optimization tool be useful?

Potentially, especially when scaling projects or running background jobs. The respondent indicated that a separate tool may not be worthwhile for small prototypes with very low monthly spending.

Q7. What feature would make the tool valuable?

Workload-specific recommendations showing measurable cost savings alongside output-quality trade-offs, rather than generic pricing comparisons.

Key Insights

* Independent developers often rely on manual billing checks.
* Retry loops can create unexpected expenses.
* Model selection requires practical quality testing.
* Tool adoption depends partly on workload scale.
* Developers value recommendations based on actual prompts.

⸻

4. Interview B — Startup / Business

Background

The respondent represents an early-stage startup using OpenAI and Claude across customer support automation and internal document summarization.

Responses

Q1. Does the organization use LLM APIs?

Yes. The startup uses LLM APIs across customer support automation and internal document summarization.

Q2. How important is controlling AI expenditure?

Very important. The company monitors recurring infrastructure and API expenses because they directly affect its financial runway.

Q3. How is API spending currently monitored?

An engineering lead checks provider billing dashboards weekly and records totals in a shared spreadsheet. Basic cloud budget alerts are also configured.

Q4. What difficulties exist when estimating AI costs?

Predicting usage spikes caused by new customer onboarding and unusually large documents is difficult. Per-token pricing alone does not provide a clear picture of customer-level unit economics.

Q5. What matters most when selecting an AI provider?

Reliability and accuracy come first. Cost and latency become important once a model meets the required quality standards.

Q6. Would a centralized cost optimization tool be useful?

Yes. The respondent particularly values connecting API expenditure to individual product features instead of showing only an overall spending figure.

Q7. What would be required before adopting such a tool?

* Strong data protection and zero-data-retention guarantees.
* Minimal setup requirements.
* Clear evidence that recommended model changes will not negatively affect output quality.

Key Insights

* AI API expenditure directly affects startup unit economics.
* Weekly manual tracking may not adequately predict usage spikes.
* Feature-level cost attribution could improve spending decisions.
* Data protection and trust are essential adoption requirements.
* Cost optimization must preserve reliability and accuracy.

⸻

5. Interview C — AI Product Builder / Agency

Background

The respondent develops custom AI workflows, chatbots, and document pipelines for clients and maintains internal AI tools.

Responses

Q1. Do you build applications using LLM APIs?

Yes. The respondent builds and maintains AI-powered client applications and internal tools.

Q2. Do different projects use different providers?

Yes. Projects use OpenAI, Gemini, and Anthropic depending on client requirements, compliance needs, and cost considerations.

Q3. How do you select cost-effective models?

The usual process starts with a reliable flagship model. Cheaper or faster alternatives are then evaluated using real sample cases to determine whether output quality remains acceptable.

Q4. What challenges arise when balancing cost, speed, and quality?

Clients expect fast and accurate responses but are concerned about increasing monthly token usage. Cheaper models can introduce errors and edge cases that increase support costs.

Q5. Do you use optimization techniques?

Yes. Batching is used for non-urgent workloads, and caching is applied to repeated system prompts when appropriate. Dynamic routing is considered when workload edge cases are predictable.

Q6. Would a cost optimization tool be useful?

Yes, particularly during client scoping and early product launches, when accurate running-cost estimates help avoid underquoting or overcharging.

Q7. What additional functionality would be valuable?

* Per-client and per-project cost breakdowns.
* Shareable reports.
* Alerts for increasing traffic or prompt sizes.

Key Insights

* Agencies manage multiple providers and client-specific requirements.
* Real-world testing is important before switching models.
* Batching and caching already have practical value.
* Client-level cost estimation supports better project pricing.
* Per-project reports and usage alerts could provide additional value.

⸻

6. Cross-Interview Findings

The three responses reveal several recurring problems.

Finding 1: Manual Cost Monitoring

All three respondents described some form of manual or dashboard-based spending monitoring.

Product implication: Meterline should make workload cost estimation and comparison easier and more structured.

Finding 2: Model Selection Is a Quality-Cost Trade-off

Respondents do not want cheaper models at the expense of accuracy or reliability.

Product implication: Recommendations should communicate cost differences and quality-related limitations instead of presenting the cheapest model as automatically best.

Finding 3: Real Workloads Matter More Than Generic Benchmarks

Respondents emphasized testing actual prompts and production-like workloads.

Product implication: Workload-specific analysis should remain central to LLM Cost Optimizer.

Finding 4: Better Cost Visibility Is Valuable

The startup wanted feature-level spending visibility, while the agency wanted client-level and project-level breakdowns.

Product implication: Future versions could explore more detailed workload attribution and reporting.

Finding 5: Trust and Data Protection Matter

The startup explicitly identified data protection and zero-data-retention guarantees as adoption requirements.

Product implication: It should clearly communicate how workload information is processed, stored, and shared.

⸻

7. Product Decisions and Opportunities

Based on the feedback, the following opportunities were identified:

Customer Feedback	Potential Product Improvement
Manual spending monitoring	Easier workload analysis
Difficulty choosing cheaper models	Alternative model comparisons
Quality concerns	Clear optimization assumptions and trade-offs
Unpredictable usage spikes	Workload sensitivity analysis
Feature-level spending visibility	Detailed workload breakdowns
Client-level cost tracking	Project-based reports
Increasing traffic and prompt sizes	Usage alerts
Data protection concerns	Clear privacy and data handling documentation

These are product opportunities identified through discovery, not features that have already been implemented.

8. Research Limitations

* Three responses were collected from different target audience categories.
* The research represents a small qualitative sample.
* Responses reflect individual experiences and should not be treated as statistically representative of the broader market.
* Willingness to use a product does not necessarily establish willingness to pay.
* The findings require further validation through additional conversations and real-world product usage.

9. Next Steps

1. Validate the identified problems with additional potential customers.
2. Explore feature-level and project-level cost attribution.
3. Investigate workload-specific model quality comparisons.
4. Evaluate customer expectations around privacy and data retention.
5. Gather feedback on It’s actual usability and recommendations.

10. Conclusion

The three customer discovery responses identified meaningful challenges in LLM cost management across independent development, startup operations, and AI product development.

The strongest recurring opportunity is to help users make better workload-specific cost decisions without compromising output quality or reliability.

The findings provide an initial qualitative foundation for future It's product improvements. They should not be interpreted as proof of broad market demand or validated willingness to pay.