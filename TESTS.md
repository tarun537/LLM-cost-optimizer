# Test Inventory — LLM Cost Optimizer

## Assignment Requirement

- **Minimum Required Tests:** At least **8 automated tests** covering core calculation logic, validation, API contracts, and frontend service/UI behavior.
- **Current Verified Totals:** **152 passing tests** (**116 backend** across 15 files + **36 frontend** across 11 files), `0` failed, `0` skipped.
- **Policy:** Test counts and pass/fail statuses reflect actual Vitest + Supertest runs against the current codebase and PostgreSQL `llm_optimizer`.

## Phase 9 Security, Observability & Hardening Tests (Implemented & Verified)

| ID   | Suite                | Location                         | Description                                                                                                                                                                                    | Status            |
| ---- | -------------------- | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| B-19 | Security & Hardening | `backend/tests/security.test.ts` | 7 tests: wildcard CORS env rejection, prod `EMAIL_*` validation, `X-Request-Id` correlation, prod `500` sanitization, CORS origin allowlist, `POST /api/cost-engine/analyze` 429 rate limiting | Passing (Phase 9) |

## Phase 8 Shareable Public Reports & OG Image Tests (Implemented & Verified)

| ID   | Suite            | Location                                                        | Description                                                                                                            | Status            |
| ---- | ---------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ----------------- |
| B-18 | Public Reports   | `backend/tests/reports.test.ts`                                 | 7 tests: CSPRNG token/SHA-256 hash, `401`/`403` owner auth, revoke/replace, expiration, DTO/HTML/PNG sanitization, 429 | Passing (Phase 8) |
| F-11 | Share Report UI  | `frontend/src/components/dashboard/ShareReportSection.test.tsx` | 2 tests: disabled without analysis session, explicit warning/checkbox, link creation, copy, revoke, replacement        | Passing (Phase 8) |
| F-12 | Public Report UI | `frontend/src/pages/PublicReportPage.test.tsx`                  | 2 tests: loading state, sanitized DTO rendering with separated conditional savings & `noindex`/`no-referrer`, 404 UI   | Passing (Phase 8) |

## Phase 7 Lead Capture & Transactional Email Tests (Implemented & Verified)

| ID   | Suite               | Location                                                        | Description                                                                                                   | Status              |
| ---- | ------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------- |
| B-16 | Transactional Email | `backend/tests/email.test.ts`                                   | 4 tests: HTML escaping, plain-text/HTML summary, non-guarantee disclaimer, timeout non-retry, retryable test  | Passing (Phase 7.1) |
| B-17 | Lead Capture API    | `backend/tests/leads.test.ts`                                   | 8 tests: validation, DB save + email failure, duplicates, atomic PG retry/cooldown/max/stale/5x concurrency   | Passing (Phase 7.1) |
| F-10 | Lead Capture UI     | `frontend/src/components/dashboard/LeadCaptureSection.test.tsx` | 4 tests: Zod validation, unchecked consent default, loading/repeat-click prevention, sent/cooldown/429 states | Passing (Phase 7.1) |

## Phase 6 Results Dashboard Tests (Implemented & Verified)

| ID   | Suite                | Location                                            | Description                                                                                                       | Status            |
| ---- | -------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ----------------- |
| F-08 | Dashboard Chart Data | `frontend/src/features/dashboard/chartData.test.ts` | Pure chart data preparation, compatible-only monthly totals, zero-spend empty states, lever aggregation           | Passing (Phase 6) |
| F-09 | Results Dashboard UI | `frontend/src/pages/ResultsDashboardPage.test.tsx`  | 6 tests: financial summary, separated conditional savings, expensive-alternative zero upside, loading/error/rerun | Passing (Phase 6) |

## Phase 5 Pricing & Cost Engine Tests (Implemented & Verified)

| ID   | Suite            | Location                                         | Description                                                                                                    | Status            |
| ---- | ---------------- | ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- | ----------------- |
| B-13 | Pricing Registry | `backend/tests/pricing.test.ts`                  | 7 tests: Phase 4/5 parity, Anthropic `$0.10` cache, DeepSeek Peak/Off-Peak, OpenAI EOL, Mistral aliases        | Passing (Phase 5) |
| B-14 | Cost Engine      | `backend/tests/costEngine.test.ts`               | 23 deterministic tests covering baseline, 5 levers, conditional-vs-compatible isolation, no caching carry-over | Passing (Phase 5) |
| B-15 | Cost Engine API  | `backend/tests/costEngine.api.test.ts`           | Multi-workload `/analyze`, separated conditional savings, strict schema rejecting client pricing, `422`, `415` | Passing (Phase 5) |
| F-07 | Review Cost UI   | `frontend/src/pages/WorkloadReviewPage.test.tsx` | Run Cost Analysis UI, compatible vs conditional savings callouts, unsupported pricing errors                   | Passing (Phase 5) |

## Phase 4 AI Intake & Budget Cap Tests (Implemented & Verified)

| ID   | Suite         | Location                                                      | Description                                                                              | Status                    |
| ---- | ------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------- |
| B-08 | AI Intake API | `backend/tests/aiIntake.test.ts`                              | Valid extraction, missing-field defaults, malformed JSON, invalid enums/numbers          | Passing (Phase 4)         |
| B-09 | AI Security   | `backend/tests/aiIntake.test.ts`                              | Missing API key, auth failure, provider rate limit, input length, `415`, IP rate limit   | Passing (Phase 4)         |
| B-10 | AI Budget Cap | `backend/tests/aiBudget.test.ts`                              | Worst-case reservation, rejection at cap, 10x concurrency, honest reconcile, fail-closed | Passing (Phase 4)         |
| B-11 | PG Budget IT  | `backend/tests/aiBudget.pg.test.ts`                           | Live PostgreSQL concurrent row-locked reservations & actual usage reconciliation         | Passing (Live PostgreSQL) |
| B-12 | AI Provider   | `backend/tests/aiProvider.test.ts`                            | Provider factory, Gemini/OpenAI mocked success/auth/quota/timeout, sanitization          | Passing (Phase 4)         |
| F-06 | AI Intake UI  | `frontend/src/components/workloads/AiWorkloadIntake.test.tsx` | Form render, loading state, editable draft, error display, confirmation, manual entry    | Passing (Phase 4)         |

## Phase 3 Backend Foundation Tests (Implemented & Verified)

| ID   | Suite              | Location                           | Description                                                                        | Status            |
| ---- | ------------------ | ---------------------------------- | ---------------------------------------------------------------------------------- | ----------------- |
| B-01 | Health & Readiness | `backend/tests/health.test.ts`     | `GET /api/health` returns HTTP 200 and expected JSON payload                       | Passing (Phase 3) |
| B-02 | Health & Readiness | `backend/tests/health.test.ts`     | `GET /api/health/ready` returns 200 when database health check succeeds (mocked)   | Passing (Phase 3) |
| B-03 | Health & Readiness | `backend/tests/health.test.ts`     | `GET /api/health/ready` returns 503 without leaking secrets when DB is unavailable | Passing (Phase 3) |
| B-04 | Error Handling     | `backend/tests/health.test.ts`     | Unknown routes return `404`, unimplemented modules return `501`, bad JSON `400`    | Passing (Phase 3) |
| B-05 | Env Validation     | `backend/tests/env.test.ts`        | `parseEnv` defaults, comma-separated origins, invalid ports/URLs, prod DB check    | Passing (Phase 3) |
| B-06 | Middleware         | `backend/tests/middleware.test.ts` | `validateRequest` Zod validation and uniform `AppError` / `500` error responses    | Passing (Phase 3) |
| B-07 | Prisma Service     | `backend/tests/prisma.test.ts`     | Singleton `getPrismaClient`, `checkDatabaseHealth` (mocked), `disconnectPrisma`    | Passing (Phase 3) |

## Phase 2 Frontend Tests (Implemented & Verified)

| ID   | Suite            | Location                                                 | Description                                                           | Status            |
| ---- | ---------------- | -------------------------------------------------------- | --------------------------------------------------------------------- | ----------------- |
| F-01 | Frontend Service | `frontend/src/services/healthService.test.ts`            | `fetchApiHealth` calls `/health` via centralized `apiClient`          | Passing (Phase 2) |
| F-02 | Schema           | `frontend/src/features/workloads/workloadSchema.test.ts` | Validates workload fields, integer token counts, and cache percentage | Passing (Phase 2) |
| F-03 | Storage          | `frontend/src/services/workloadStorage.test.ts`          | `localStorage` persistence, restore, and malformed JSON recovery      | Passing (Phase 2) |
| F-04 | Workloads UI     | `frontend/src/pages/WorkloadsPage.test.tsx`              | Add, edit, duplicate, remove, validation errors, refresh restore      | Passing (Phase 2) |
| F-05 | Review UI        | `frontend/src/pages/WorkloadReviewPage.test.tsx`         | Empty state, workload summary rendering, Phase 3+ placeholder         | Passing (Phase 2) |

## Minimum 8 Core Domain & Integration Tests (Upcoming Phases)

| ID   | Area              | Planned Test Case                                                        | Target Phase | Status                                                                      |
| ---- | ----------------- | ------------------------------------------------------------------------ | ------------ | --------------------------------------------------------------------------- |
| T-01 | Cost Engine       | Accurate monthly token cost calculation (input + output + cached tokens) | Phase 2/3    | Passing (`costEngine.test.ts`)                                              |
| T-02 | Cost Engine       | Cross-provider model comparison & savings delta calculation              | Phase 2/3    | Passing (`costEngine.test.ts`)                                              |
| T-03 | Cost Engine       | Edge cases: zero volume, high context window, batch discount handling    | Phase 2/3    | Passing (`costEngine.test.ts`)                                              |
| T-04 | Validation        | Zod schema rejects negative token counts or invalid provider/model IDs   | Phase 3      | Passing (`workloadSchema.test.ts`, `aiIntake.test.ts`)                      |
| T-05 | AI Intake         | Structured workload extraction parses natural language into valid schema | Phase 4      | Passing (`aiIntake.test.ts`, mocked LLM)                                    |
| T-06 | AI Intake         | Malformed or partial AI intake output triggers validation fallback       | Phase 4      | Passing (`aiIntake.test.ts`, `422` & null defaults)                         |
| T-07 | API / Persistence | Creating and retrieving workload analysis records via API + Prisma       | Phase 3 / 8  | Passing (`costEngine.controller.ts` + `reports.test.ts` + `leads.test.ts`)  |
| T-08 | Reports / Leads   | Report export & lead capture endpoint validation and persistence         | Phase 7 / 8  | Passing (`leads.test.ts`, `reports.test.ts`, `LeadCaptureSection.test.tsx`) |

## Verification Commands

- Run all tests: `npm run test`
- Backend only: `npm --workspace=backend run test`
- Frontend only: `npm --workspace=frontend run test`
