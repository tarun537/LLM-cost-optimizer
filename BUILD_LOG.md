# Build Log — LLM Cost Optimizer

> **Instructions:** Record honest, factual daily progress, decisions, blockers, and time spent as work actually occurs. Do not invent completed work or hours for future days.

---

## Day 1 — Project Foundation (Phase 1)

- **Date:** `2026-12-17`
- **Status:** `[x] Completed`
- **Hours Spent:** `Not tracked`
- **Planned Scope:**
  - Monorepo setup (`frontend/`, `backend/`, root `package.json`)
  - Frontend & backend foundation, health check, Prisma preparation, CI, and documentation templates
- **Actual Work Completed:**
  - Initialized npm workspaces monorepo (`frontend/` with React + Vite + TypeScript + Tailwind CSS + React Router + Axios; `backend/` with Express + TypeScript + Zod + Helmet + CORS + Morgan + Prisma)
  - Implemented `GET /api/health`, `AppLayout`, `LandingPage`, `NotFoundPage`, `ApiStatusBadge`, ESLint, Prettier, Vitest, and initial `.github/workflows/ci.yml`
  - Created all 13 root assignment documentation templates and `.env.example` files
- **Decisions & Tradeoffs:**
  - Separated `app.ts` and `server.ts` so Supertest integration tests run without binding a network port
  - Prepared lazy Prisma initialization so `/api/health` works without a live database
- **Blockers / Open Questions:**
  - None; business schema and domain modules deferred to Phases 2–8

---

## Day 2 — Frontend UI & Workload Input System (Phase 2)

- **Date:** `2026-12-17`
- **Status:** `[x] Completed`
- **Hours Spent:** `Not tracked`
- **Planned Scope:**
  - Complete landing page, multi-workload input form, Zod validation, `localStorage` persistence, and workload review page
- **Actual Work Completed:**
  - Built `LandingPage.tsx` (`"Stop Overpaying for Your AI Workloads."`), `/workloads` (`WorkloadsPage.tsx`, `WorkloadCard.tsx`, `WorkloadForm.tsx`), and `/workloads/review` (`WorkloadReviewPage.tsx`)
  - Implemented `WorkloadContext`, `workloadSchema.ts` (Zod validation), and versioned `workloadStorage.ts` (`localStorage` persistence with malformed-data recovery)
  - Added reusable UI primitives (`Button`, `Card`, `Badge`, `ConfirmDialog`, `EmptyState`, `FormField`, `PageHeader`, `LoadingState`) and frontend unit/UI tests
- **Decisions & Tradeoffs:**
  - Used React Context + `localStorage` instead of Redux to keep client state lightweight and persistent across navigation
- **Blockers / Open Questions:**
  - Cost calculation deferred to Phase 5 deterministic backend engine

---

## Day 3 — Phase 3: Backend Foundation and Database

- **Date:** `2026-12-17`
- **Status:** `[x] Completed`
- **Hours Spent:** `Not tracked`
- **Planned Scope:**
  - PostgreSQL + Prisma schema (`Analysis`, `Workload`, `Lead`), initial migration SQL, and graceful Prisma lifecycle
  - Backend environment validation (`parseEnv`), request validation middleware (`validateRequest`), `GET /api/health/ready`, and unit/integration tests
- **Actual Work Completed:**
  - Added `Analysis`, `Workload`, and `Lead` models plus domain enums in `backend/prisma/schema.prisma` and generated `backend/prisma/migrations/20261217000000_init/migration.sql`
  - Hardened `env.ts`, `prisma.ts`, `errorHandler.ts`, `validateRequest.ts`, `apiResponse.ts`, `app.ts`, and `server.ts`
  - Added `GET /api/health/ready` returning `200` when PostgreSQL is reachable and `503 DATABASE_UNAVAILABLE` otherwise
  - Verified 20 backend tests and 13 frontend tests, Prettier, ESLint, TypeScript checks, and production builds
- **Decisions & Tradeoffs:**
  - Kept `DATABASE_URL` optional in `development`/`test` while requiring it in `production` so stateless `/api/health` and mocked tests run cleanly without a live PostgreSQL server
  - Generated offline initial migration SQL via `prisma migrate diff` because no local PostgreSQL daemon was running on port 5432
- **Blockers / Open Questions:**
  - Local PostgreSQL service was not running during Phase 3 verification (`pg_isready`: no response on port 5432); **subsequently resolved in Phase 4** when PostgreSQL `llm_optimizer` was started and all migrations (`20261217000000_init` through `20261218101200_add_public_reports`) were applied and verified.

---

## Day 4 — Phase 4: AI-Powered Workload Extraction

- **Date:** `2026-12-17`
- **Status:** `[x] Completed`
- **Hours Spent:** `Not tracked`
- **Planned Scope:**
  - OpenAI backend integration (`POST /api/ai-intake/extract`) with structured JSON output and strict Zod validation
  - PostgreSQL-backed `$5/day` UTC budget reservation/reconciliation (`AiDailyUsage`), per-IP rate limiting, and frontend AI intake + editable confirmation flow
- **Actual Work Completed:**
  - Installed `openai` and `@google/genai` SDKs in `backend` and implemented `LlmExtractionProvider`, `GeminiExtractionProvider`, `OpenAiExtractionProvider`, and `createLlmExtractionProvider` factory (`LLM_PROVIDER=gemini` / `openai`)
  - Verified `gemini-3.5-flash-lite` model ID and Standard Paid Tier pricing (`$0.30`/1M input, `$2.50`/1M output including thinking tokens) against official `ai.google.dev` documentation
  - Added `AiDailyUsage` model and applied migration `20261217095039_add_ai_daily_usage` to PostgreSQL `llm_optimizer`
  - Corrected `aiBudget.service.ts` to reserve the full worst-case input+output token cost atomically before calling the provider and reconcile exact actual usage afterward without silent clamping
  - Verified concurrent PostgreSQL row-locking budget reservations against live `llm_optimizer` (`aiBudget.pg.test.ts`), mocked provider/API tests, and frontend AI intake tests (no paid LLM calls executed)
- **Decisions & Tradeoffs:**
  - Disabled automatic SDK retries (`attempts: 1` for Gemini, `maxRetries: 0` for OpenAI) so one server budget reservation cannot trigger hidden duplicate upstream billing attempts
  - Used per-process in-memory per-IP rate limiting (explicitly documented as non-distributed across multiple server instances) alongside PostgreSQL-backed `$5/day` budget accounting
- **Blockers / Open Questions:**
  - Live paid Gemini/OpenAI API calls were intentionally not executed during automated verification (mocked in tests); server-side worst-case reservation relies on upstream providers honoring `maxOutputTokens` and published pricing remaining current

---

## Day 5 — Phase 5: Pricing Database & Deterministic Cost Engine

- **Date:** `2026-12-18`
- **Status:** `[x] Completed`
- **Hours Spent:** `Not tracked`
- **Planned Scope:**
  - Unified verified pricing registry (`backend/src/modules/pricing/`) shared with Phase 4 budget accounting
  - Deterministic cost calculation engine (`backend/src/modules/cost-engine/`) implementing baseline cost, 5 optimization levers, non-double-counting pipeline, and up to 3 compatible alternatives
  - API endpoints (`GET /api/pricing`, `POST /api/cost-engine/analyze`), minimal review-page integration, automated tests, and documentation
- **Actual Work Completed:**
  - Verified official pricing and model limits for OpenAI, Anthropic, Google Gemini, Mistral, and DeepSeek (`PRICING_SOURCES.md`, `MODEL_TIERS.md`)
  - Built `pricing.registry.ts`, `pricing.service.ts`, `pricing.routes.ts`, and unified `aiModelPricing.ts` to read from the same registry
  - Implemented `BigInt` pico-dollar arithmetic (`costEngine.calculator.ts`) and sequential non-double-counting lever pipeline (`costEngine.optimizations.ts`, `costEngine.service.ts`, `costEngine.routes.ts`)
  - Wired `Run Cost Analysis` in `WorkloadReviewPage.tsx` via `costEngineService.ts`
  - Verified 81 backend tests and 19 frontend tests, Prettier, ESLint, TypeScript checks, and production builds
  - **Phase 5 Pricing Audit Corrections (`2026-12-18`):**
    - Corrected `claude-sonnet-5-5` cached-read pricing from `$0.20/1M` to verified `$0.10/1M` (`0.05x`)
    - Added explicit `timeOfDayPricing` + `pricingWindow` (`peak` default vs `off_peak`) support for `deepseek-flash` (`$0.30/$1.20/$0.006` Peak vs `$0.15/$0.60/$0.003` Off-Peak UTC; noted `$1.32/1M` belongs to `deepseek-v4-pro` Peak input cache-miss)
    - Marked legacy OpenAI models (`gpt-4o`, `gpt-4o-mini`, `gpt-4.1`, `gpt-4.1-mini`) `deprecated` (`2027-01-14` scheduled shutdown) so they stay usable for baseline calculation while excluded from active alternative recommendations
    - Updated Mistral entries to canonical `mistral-large-4` and `mistral-small-2603` IDs alongside `-latest` aliases
    - Audited and added derived regression tests for the two-workload `$1,445 -> $71.50` (`95.05%`) example; total suite now 89 backend tests + 19 frontend tests (108 passing)
  - **Phase 5 Final Correction (`2026-12-18`):**
    - Separated recommendation outputs into `compatible` (eligible for primary savings), `conditional` (`uncertain_needs_eval` cross-provider/tier requiring evaluation), and `incompatible` (with explicit rejection reasons)
    - Excluded `uncertain_needs_eval` alternatives from primary `optimizedMonthlyCostUsd` and `monthlySavingsUsd`, surfacing their incremental post-compatible upside separately in `conditionalEvaluation` and `totals.potentialAdditionalMonthlySavingsUsd`
    - Labeled quality/latency suitability explicitly as deterministic estimates (`suitabilityDisclaimer`, `isEstimateOnly: true`) in API responses and `WorkloadReviewPage.tsx`
- **Decisions & Tradeoffs:**
  - Used `BigInt` pico-dollars (`1 USD = 10^12 pico-USD`) to avoid floating-point rounding drift across token prices like `$0.006/1M` and `$0.075/1M`
  - Marked committed capacity `unavailable` on public pay-as-you-go registry entries lacking uniform monthly commitment terms rather than inventing arbitrary commitment discounts
- **Blockers / Open Questions:**
  - None for Phase 5; interactive Phase 6 dashboard, charts, lead capture, and shareable report URLs are deferred to Phase 6

---

## Day 6 — Phase 6: Cost Analysis Results Dashboard

- **Date:** `2026-12-18`
- **Status:** `[x] Completed`
- **Hours Spent:** `Not tracked`
- **Planned Scope:**
  - Results Dashboard route (`/results`), shared `WorkloadContext` analysis state, pure chart data helpers, modular dashboard sections, and comprehensive frontend tests
- **Actual Work Completed:**
  - Added optional/backward-compatible `taskType` to `WorkloadCostAnalysisResult` in `costEngine.types.ts` and `costEngine.service.ts`
  - Extended `WorkloadContext` with `analysisResult`, `analysisError`, `isAnalyzing`, `runCostAnalysis`, and `clearAnalysisResult` (preventing duplicate submissions and preserving workloads across navigation)
  - Built `chartData.ts` and modular dashboard sections (`FinancialSummarySection`, `ConditionalSavingsSection`, `DashboardChartsSection`, `WorkloadBreakdownSection`, `AssumptionsSection`) plus `ResultsDashboardPage` and `/results` navigation
  - Verified 27 frontend tests (including `ResultsDashboardPage.test.tsx` and `chartData.test.ts`) and 89 backend tests (116 total passing), Prettier, ESLint, TypeScript checks, and production builds
  - **Conditional Savings Audit Fix (`2026-12-18`):**
    - Removed source-model prompt-caching/batch carry-over from `conditionalEvaluation` in `costEngine.optimizations.ts` so the single best mutually exclusive conditional alternative's standalone verified cost is compared directly against compatible optimized spend
    - Updated `AlternativeCard` in `WorkloadBreakdownSection.tsx` to show incremental savings vs. compatible spend (or `$0.00 additional savings` when an alternative exceeds compatible optimized spend)
    - Added regression tests in `costEngine.test.ts` and `ResultsDashboardPage.test.tsx` (now 90 backend tests + 28 frontend tests = 118 total)
- **Decisions & Tradeoffs:**
  - Implemented accessible, responsive HTML/CSS bar charts with pure TypeScript data helpers instead of installing Recharts, avoiding React 19 peer dependency conflicts and ~400 kB bundle growth
- **Blockers / Open Questions:**
  - Lead capture, transactional emails, and public shareable report URLs are deferred to later phases

---

## Phase 7 — Lead Capture & Transactional Email

- **Date:** `2026-12-18`
- **Status:** `[x] Completed`
- **Planned Scope:**
  - Expand `Lead` Prisma schema & migrate PostgreSQL, implement `POST /api/leads` with rate limiting and duplicate/concurrency safety, integrate Resend transactional email service, and add `LeadCaptureSection` on `ResultsDashboardPage`
- **Actual Work Completed:**
  - Added `EmailDeliveryStatus` enum and consent/delivery tracking fields (`name`, unique `email`, `company`, `jobTitle`, `consentGranted`, `consentText`, `consentTimestamp`, `emailStatus`, `emailAttempts`, `emailErrorCode`, `updatedAt`) to `Lead` in `backend/prisma/schema.prisma`, applied migration `20261218090800_add_lead_capture_fields`, and regenerated Prisma Client
  - Implemented `backend/src/modules/email/` (`ResendEmailProvider` using official `resend` SDK, HTML-escaped + plain-text templates, 1 transient retry, safe unconfigured handling)
  - Implemented `backend/src/modules/leads/` (`POST /api/leads`, strict Zod validation, `404 ANALYSIS_NOT_FOUND` verification, `P2002` duplicate protection without overwriting or leaking PII, independent DB save vs. email delivery, `TRUST_PROXY` + per-IP rate limiting)
  - Integrated `LeadCaptureSection.tsx` on `ResultsDashboardPage.tsx` with React Hook Form + Zod
  - Added `email.test.ts` (3 tests), `leads.test.ts` (7 tests including live PostgreSQL concurrency), and `LeadCaptureSection.test.tsx` (3 tests) — total 100 backend + 31 frontend = 131 tests
  - **Phase 7.1 Safe Retry Handling (`2026-12-18`):**
    - Replaced in-request multi-attempt auto-retry on `EMAIL_TIMEOUT` with 1 attempt per atomic PostgreSQL claim (`EMAIL_RETRY_COOLDOWN_MS=900000`, `EMAIL_MAX_ATTEMPTS=3`, `EMAIL_PENDING_GRACE_MS=30000`)
    - Implemented atomic conditional `prisma.lead.updateMany` claim in `leads.service.ts` so `sent` and active `pending` leads never resend, `failed` leads respect 15-minute cooldown, stale `pending` leads recover safely, and concurrent duplicate submissions trigger at most 1 retry without overwriting customer/consent data
    - Expanded tests to 102 backend + 32 frontend = 134 total passing
- **Limitations:**
  - Live Resend API delivery was not executed (no production sender domain or Resend API key configured in test environment; Resend is mocked in automated tests and `EMAIL_PROVIDER=none` in `.env.example`)
  - Disposable email domain blocking was intentionally omitted rather than using a fragile homemade domain blacklist

---

## Phase 8 — Shareable Public Reports, Secure Public Links & Dynamic OG Images

- **Date:** `2026-12-18`
- **Status:** `[x] Completed`
- **Planned Scope:**
  - Add `PublicReport` Prisma model and `Analysis.ownerTokenHash`, implement capability-based share link creation/listing/revocation, strict public DTO sanitization, dynamic `1200×630` PNG OG image generation, social crawler HTML metadata, `/report/:token` public route, and `ShareReportSection` on the results dashboard
- **Actual Work Completed:**
  - Added `ownerTokenHash` on `Analysis` and `PublicReport` model (`tokenHash @unique`, `sanitizedSnapshot`, `expiresAt`, `revokedAt`, cascade delete) in `backend/prisma/schema.prisma`, applied migration `20261218101200_add_public_reports`, and regenerated Prisma Client
  - Updated `POST /api/cost-engine/analyze` to persist `Analysis` + `Workload` rows when `DATABASE_URL` is configured and return an opaque 32-byte `ownerToken` once
  - Implemented `backend/src/modules/reports/` (`reports.tokens.ts`, `reports.auth.ts`, `reports.sanitizer.ts`, `reports.ogImage.ts` using `@resvg/resvg-js`, `reports.validation.ts`, `reports.service.ts`, `reports.controller.ts`, `reports.routes.ts`) and wired `GET /report/:token` in `app.ts`
  - Added `ShareReportSection.tsx` on `ResultsDashboardPage.tsx` and `/report/:token` (`PublicReportPage.tsx`) in `frontend/`
  - Added `backend/tests/reports.test.ts` (7 tests), `ShareReportSection.test.tsx` (2 tests), and `PublicReportPage.test.tsx` (2 tests) — total 109 backend + 36 frontend = 145 passing tests
- **Limitations:**
  - External live scraping by LinkedIn/WhatsApp crawlers and an interactive browser E2E walkthrough were not executed; crawler HTML metadata and OG PNG generation were verified via automated Supertest integration tests and live `curl` checks against the running backend

---

## Phase 9 — Production Hardening, Security Audit, Testing, CI/CD & Deployment Readiness

- **Date:** `2026-12-18`
- **Status:** `[x] Completed`
- **Planned Scope:**
  - Perform full security audit across secrets, CORS, auth, rate limiting, LLM budget/validation, and public reports; add observability correlation IDs, frontend lazy loading & Vercel SPA config, PostgreSQL-backed GitHub Actions CI, and security regression tests
- **Actual Work Completed:**
  - Hardened `backend/src/app.ts` CORS allowlist callback so untrusted origins do not receive `Access-Control-Allow-Origin` headers (previously single-string `origin` emitted the header unconditionally)
  - Hardened `backend/src/config/env.ts` & `backend/.env.example`: rejected wildcard `CLIENT_ORIGIN="*"`, required `EMAIL_API_KEY` + `EMAIL_FROM_ADDRESS` when `EMAIL_PROVIDER=resend` in production, enforced `PUBLIC_REPORT_DEFAULT_EXPIRES_DAYS <= PUBLIC_REPORT_MAX_EXPIRES_DAYS`, and added `COST_ENGINE_RATE_LIMIT_*`
  - Added per-IP rate limiting to `POST /api/cost-engine/analyze` (`costEngine.routes.ts`) and report management endpoints (`reports.routes.ts`)
  - Added `backend/src/middleware/requestId.ts` (`X-Request-Id` correlation header, Morgan `:request-id` token, and correlation IDs in unhandled error logs)
  - Added route-level `React.lazy` + `Suspense` in `frontend/src/App.tsx` (reducing main entry chunk from `572.85 kB` to `440.76 kB` / `137.58 kB` gzip) and created `frontend/vercel.json` SPA rewrites
  - Updated `.github/workflows/ci.yml` with `permissions: contents: read`, `postgres:16-alpine` service container, `prisma migrate deploy`, `prisma:validate`, `format:check`, `lint`, `typecheck`, backend + frontend tests, and production builds
  - Added `backend/tests/security.test.ts` (7 tests) — total **116 backend + 36 frontend = 152 passing tests**
- **Limitations:**
  - Lighthouse CLI was not installed locally, so automated Lighthouse scores were not measured
  - Live external deployment to Vercel/Render was not performed (deployment readiness verified via production builds, `vercel.json`, and local PostgreSQL/compiled-server checks)
  - In-memory rate limiters remain process-local rather than distributed across multiple backend instances
