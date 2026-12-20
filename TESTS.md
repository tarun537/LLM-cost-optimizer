# TEST.md — Meterline (LLM Cost Optimizer)

## 1. Testing Overview

Meterline uses **Vitest** for automated unit and frontend tests and **Supertest** for backend API integration tests.

The test suite covers workload validation, AI-powered workload extraction, deterministic cost calculations, optimization strategies, database operations, API security, lead capture, public reports, and frontend behavior.

### Current Test Results

| Category | Test Files | Passing Tests |
|---|---:|---:|
| Backend | 15 | 116 |
| Frontend | 11 | 36 |
| **Total** | **26** | **152** |

- Passing: 152
- Failed: 0
- Skipped: 0

These are the recorded Phase 9 test results.

## 2. Backend Automated Tests

All backend tests are located in `backend/tests/`.

| Test file | What it covers |
|---|---|
| `backend/tests/health.test.ts` | Health endpoint, database readiness, unavailable database responses, unknown routes, invalid JSON, and error handling. |
| `backend/tests/env.test.ts` | Environment variable defaults, allowed origins, invalid ports and URLs, and production database configuration. |
| `backend/tests/middleware.test.ts` | Zod request validation, application errors, and consistent error responses. |
| `backend/tests/prisma.test.ts` | Prisma client singleton, database health checks, and database disconnection. |
| `backend/tests/aiIntake.test.ts` | AI workload extraction, missing-field defaults, malformed JSON, invalid enums, invalid numbers, missing API keys, provider failures, input limits, content types, and IP rate limiting. |
| `backend/tests/aiBudget.test.ts` | Worst-case API cost reservations, daily budget enforcement, concurrent requests, actual usage reconciliation, and fail-closed behavior. |
| `backend/tests/aiBudget.pg.test.ts` | PostgreSQL integration tests for concurrent daily budget reservations and actual usage reconciliation. |
| `backend/tests/aiProvider.test.ts` | Provider factory, mocked Gemini and OpenAI success responses, authentication errors, quota errors, timeouts, and error sanitization. |
| `backend/tests/pricing.test.ts` | Pricing registry validation, pricing parity, cached-token pricing, DeepSeek peak/off-peak rates, OpenAI model lifecycle, and Mistral aliases. |
| `backend/tests/costEngine.test.ts` | 23 deterministic cost-engine tests covering baseline cost, model downgrade, prompt caching, batch processing, model routing, committed capacity, optimization compatibility, conditional savings, and prevention of double-counting. |
| `backend/tests/costEngine.api.test.ts` | Multi-workload cost analysis API, separated conditional savings, strict request validation, rejection of client-supplied pricing, and invalid content-type handling. |
| `backend/tests/email.test.ts` | Email HTML escaping, plain-text and HTML summaries, disclaimers, timeout behavior, and retry handling. |
| `backend/tests/leads.test.ts` | Lead validation, database persistence, email failures, duplicate submissions, retry cooldown, maximum attempts, stale pending recovery, and concurrent retry protection. |
| `backend/tests/reports.test.ts` | Secure report tokens, SHA-256 token hashing, owner authentication, expiration, revocation, replacement, public DTO sanitization, social metadata, OG images, and rate limiting. |
| `backend/tests/security.test.ts` | Wildcard CORS rejection, production email configuration, request ID handling, production error sanitization, CORS allowlists, and cost-engine API rate limiting. |

## 3. Cost Engine Test Coverage

The deterministic cost engine is one of the most important parts of Meterline because incorrect calculations can produce misleading business savings estimates.

The main test file is:

`backend/tests/costEngine.test.ts`

It contains 23 tests covering the following areas:

1. Baseline monthly input and output token cost calculation.
2. Model downgrade calculations.
3. Prompt caching savings.
4. Batch processing discounts.
5. Model routing calculations.
6. Committed capacity calculations.
7. Multiple workload calculations.
8. Provider and model pricing lookup.
9. Compatible optimization combinations.
10. Incompatible optimization combinations.
11. Conditional alternatives requiring quality or latency evaluation.
12. Separation of compatible and conditional savings.
13. Prevention of savings double-counting.
14. Standalone alternative model cost calculations.
15. Avoiding inherited caching assumptions across providers.

### Double-counting protection

Meterline applies optimization strategies through a controlled calculation pipeline.

The engine does not simply add the individual savings from every strategy. It checks whether strategies are compatible and calculates the resulting cost using the applicable pricing assumptions.

A dedicated test verifies that incompatible or overlapping optimization benefits are not counted twice.

Conditional alternatives are also kept separate from the primary optimized spend. Potential savings requiring additional quality or latency evaluation are not included in the validated savings KPI.

Additional API-level coverage is available in:

`backend/tests/costEngine.api.test.ts`

## 4. LLM Output Validation Tests

AI extraction output is treated as untrusted input. The backend validates generated data before allowing it into the workload analysis flow.

The primary validation test file is:

`backend/tests/aiIntake.test.ts`

It covers:

1. Valid structured extraction output.
2. Missing-field defaults.
3. Malformed JSON responses.
4. Invalid task types and provider enums.
5. Invalid numeric values.
6. Missing API key handling.
7. Provider authentication and rate-limit failures.
8. Input-length and content-type validation.

At least two important validation cases are:

- **Malformed output:** The backend rejects invalid JSON instead of passing it to the cost engine.
- **Invalid field values:** The backend rejects unsupported enums and invalid numeric values.

The AI provider integration is tested separately in:

`backend/tests/aiProvider.test.ts`

Provider tests use mocked responses rather than requiring a live paid API request.

## 5. Frontend Automated Tests

Frontend tests are located in `frontend/src/`.

| Test file | What it covers |
|---|---|
| `frontend/src/services/healthService.test.ts` | API health service and centralized API client behavior. |
| `frontend/src/features/workloads/workloadSchema.test.ts` | Workload field validation, positive integer token counts, and cache percentage validation. |
| `frontend/src/services/workloadStorage.test.ts` | Local storage persistence, restoration, and malformed JSON recovery. |
| `frontend/src/pages/WorkloadsPage.test.tsx` | Adding, editing, duplicating, removing, and validating workloads, including restoration after refresh. |
| `frontend/src/pages/WorkloadReviewPage.test.tsx` | Workload review display, empty states, cost analysis actions, conditional savings information, and unsupported pricing errors. |
| `frontend/src/components/workloads/AiWorkloadIntake.test.tsx` | AI intake form, loading state, editable extracted data, error handling, confirmation, and manual entry. |
| `frontend/src/features/dashboard/chartData.test.ts` | Chart data preparation, compatible-only totals, zero-spend states, and optimization lever aggregation. |
| `frontend/src/pages/ResultsDashboardPage.test.tsx` | Financial summary, conditional savings separation, expensive alternative handling, loading, errors, and reruns. |
| `frontend/src/components/dashboard/LeadCaptureSection.test.tsx` | Lead form validation, consent, loading state, duplicate-click prevention, email status, cooldown, and rate-limit messages. |
| `frontend/src/components/dashboard/ShareReportSection.test.tsx` | Share confirmation, link creation, copying, revocation, and replacement. |
| `frontend/src/pages/PublicReportPage.test.tsx` | Public report loading, sanitized report display, conditional savings separation, metadata behavior, and unavailable reports. |

## 6. Running the Tests

Run commands from the project root.

### Install dependencies

```bash
npm ci
```

### Run all tests

```bash
npm run test
```

### Run backend tests only

```bash
npm --workspace=backend run test
```

### Run frontend tests only

```bash
npm --workspace=frontend run test
```

### Run formatting, linting, and type checks

```bash
npm run format:check
npm run lint
npm run typecheck
```

### Validate the Prisma schema

```bash
npm --workspace=backend run prisma:validate
```

### Build the application

```bash
npm run build
```

## 7. PostgreSQL Integration Test Requirements

Some integration tests require a running PostgreSQL database.

The following tests exercise real PostgreSQL behavior:

- `backend/tests/aiBudget.pg.test.ts`
- `backend/tests/leads.test.ts`
- `backend/tests/reports.test.ts`

For local execution, configure the backend `DATABASE_URL` to point to a test database and apply the Prisma migrations before running the tests.

Do not use a production database for automated testing.

The GitHub Actions CI workflow also provisions PostgreSQL for integration testing.

## 8. Continuous Integration

The GitHub Actions workflow is located at:

`.github/workflows/ci.yml`

It runs the automated quality checks when code is pushed to the main branch or a pull request is opened.

The workflow includes:

1. Dependency installation.
2. Prisma client generation.
3. Prisma schema validation and migrations.
4. Formatting checks.
5. Linting.
6. Type checking.
7. Backend automated tests.
8. Frontend automated tests.
9. Production build verification.

## 9. Testing Limitations

- Gemini and OpenAI provider behavior is tested using mocked responses; a live paid provider request is not part of the automated suite.
- PostgreSQL integration tests require a correctly configured test database.
- Automated frontend tests do not replace a complete browser-based end-to-end test.
- External social media crawler behavior has not been fully verified against every platform.
- Automated tests cannot guarantee that external provider pricing or model availability will remain unchanged.

## 10. Conclusion

Meterline has 152 recorded passing automated tests across 26 test files.

Testing focuses particularly on financial calculation accuracy, optimization compatibility, prevention of double-counting, AI output validation, security, and the reliability of the user-facing dashboard.

The cost engine remains deterministic and independent of LLM-generated financial calculations, while AI extraction output must pass backend validation and user review before analysis.