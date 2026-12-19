# Architecture — LLM Cost Optimizer

## 1. Architecture Overview

**Meterline (LLM Cost Optimizer)** is structured as a modular npm-workspaces monorepo with two decoupled TypeScript applications:

- **`frontend/`**: Single-page application built with React 19, Vite, Tailwind CSS, React Router (lazy-loaded feature routes), React Hook Form, Zod, and Axios, with `vercel.json` SPA rewrites.
- **`backend/`**: REST API built with Express, Zod, Helmet, CORS allowlist, `X-Request-Id` correlation middleware, Morgan, per-IP rate limiters, and Prisma ORM targeting PostgreSQL (`Analysis`, `PublicReport`, `Workload`, `Lead`, `AiDailyUsage`).

## 2. System Architecture Diagram

```mermaid
flowchart LR
  User["User Browser / Crawler"] -->|"HTTPS / Static SPA"| FE["Frontend (React + Vite + TS)"]
  FE -->|"Axios REST JSON (VITE_API_BASE_URL)"| API["Backend API (Express + TS)"]
  User -->|"GET /report/:token (OG HTML)"| API

  subgraph Backend["Backend Modular Architecture"]
    API --> MW["Middleware (RequestId, Helmet, CORS, Morgan, RateLimit, ErrorHandler)"]
    MW --> Routes["API Router (/api)"]
    Routes --> Health["GET /api/health & /ready"]
    Routes --> AiIntake["POST /api/ai-intake/extract"]
    Routes --> Pricing["GET /api/pricing"]
    Routes --> CostEngine["POST /api/cost-engine/analyze"]
    Routes --> Leads["POST /api/leads"]
    Routes --> Reports["/api/reports/* & /report/:token"]
    Routes --> Future["501 Placeholder: /api/workloads"]
    AiIntake --> Provider["LlmExtractionProvider (Gemini / OpenAI SDKs)"]
    AiIntake --> PricingReg["Unified Pricing Registry"]
    CostEngine --> PricingReg
    Pricing --> PricingReg
    Leads --> EmailSvc["ResendEmailProvider"]
    Reports --> OgImg["@resvg/resvg-js (1200x630 PNG)"]
    AiIntake --> Prisma["Prisma ORM (Lazy Client)"]
    CostEngine --> Prisma
    Leads --> Prisma
    Reports --> Prisma
  end

  Prisma -->|"PostgreSQL Wire Protocol"| DB[("PostgreSQL Database")]
```

## 3. Frontend & Backend Responsibilities

### Frontend (`frontend/src/`)

- **`layouts/` & `pages/`**: Shared `AppLayout`, eager `LandingPage`, and lazy-loaded `WorkloadsPage`, `WorkloadReviewPage`, `ResultsDashboardPage`, `PublicReportPage` (`/report/:token`), and `NotFoundPage`.
- **`components/`**: Reusable UI primitives (`components/ui/*`), `workloads/*` (manual editor + `AiWorkloadIntake`), and `dashboard/*` (`FinancialSummarySection`, `ConditionalSavingsSection`, `DashboardChartsSection`, `WorkloadBreakdownSection`, `AssumptionsSection`, `LeadCaptureSection`, `ShareReportSection`).
- **`services/`**: Centralized Axios instance (`apiClient.ts`) and typed endpoint modules (`healthService.ts`, `aiIntakeService.ts`, `costEngineService.ts`, `leadService.ts`, `reportService.ts`, `workloadStorage.ts`).
- **`hooks/` & `features/`**: `useApiHealth`, `useWorkloads`, `WorkloadContext`, `chartData.ts`, `leadSchema.ts`, and `workloadSchema.ts`.
- **`utils/` & `types/`**: Environment parsing (`env.ts`), `cn.ts`, `workloadOptions.ts`, and shared TypeScript contracts.

### Backend (`backend/src/`)

- **`app.ts` vs `server.ts`**: `app.ts` configures middleware, routes, and error handlers for testability; `server.ts` handles network binding and graceful shutdown.
- **`config/`**: Zod-validated environment configuration (`env.ts`) and lazy Prisma client management (`prisma.ts`).
- **`routes/` & `controllers/`**: Request routing and HTTP response formatting.
- **`modules/`**: Domain boundaries prepared for `workload`, `ai-intake`, `pricing`, `cost-engine`, `reports`, and `leads`.
- **`middleware/` & `utils/`**: Uniform 404/error serialization (`AppError`, `errorHandler`, `notFoundHandler`).

## 4. End-to-End Request & Data Flow

1. **Health & Readiness:** `LandingPage` calls `GET /api/health` on load; `GET /api/health/ready` checks PostgreSQL connectivity via Prisma.
2. **Workload Intake (`/workloads`):** Users enter workloads manually (persisted in `localStorage`) or via `POST /api/ai-intake/extract`, which reserves worst-case cost in `AiDailyUsage`, calls Gemini/OpenAI with strict JSON schema output, validates with Zod, and reconciles actual usage.
3. **Deterministic Cost Analysis (`/workloads/review` -> `/results`):** `POST /api/cost-engine/analyze` computes `BigInt` pico-dollar costs across 5 optimization levers using `PRICING_REGISTRY`, separates compatible vs. conditional (`uncertain_needs_eval`) savings, persists `Analysis` + `Workload` with SHA-256 `ownerTokenHash`, and returns `analysisId` + `ownerToken` once.
4. **Lead Capture & Public Sharing:** `POST /api/leads` persists consent-tracked leads and sends Resend confirmation emails with atomic retry claims. `POST /api/reports` creates a 32-byte CSPRNG share token (stored as SHA-256 `tokenHash` in `PublicReport`) serving sanitized `PublicReportDto` JSON, Open Graph HTML (`/report/:token`), and `1200×630` PNG images.

## 5. Database Strategy & Model Relationships

- **Engine**: PostgreSQL via Prisma ORM (`backend/prisma/schema.prisma`).
- **Phase 4 Schema**: Added `AiDailyUsage` (`usageDateUtc`, `totalSpentUsd`, `reservedUsd`, `requestCount`, `inputTokens`, `outputTokens`) for persistent UTC daily AI spending cap enforcement.
- **Budget Reservation & Reconciliation Algorithm**:
  1. Verify configured provider (`gemini` or `openai`) via `createLlmExtractionProvider` and look up verified pricing in `aiModelPricing.ts` (fail closed with `503 AI_MODEL_PRICING_UNKNOWN` for unknown models).
  2. Compute exact worst-case input tokens (`SYSTEM_AND_SCHEMA_OVERHEAD_CHARS + ceil(maxInputChars * 1.25)`) and max output tokens (`800`), then calculate `worstCaseCostUsd` from verified input/output pricing.
  3. Atomically `INSERT ... ON CONFLICT DO NOTHING` for today's UTC date (`YYYY-MM-DD`), then `UPDATE ... WHERE ("totalSpentUsd" + "reservedUsd" + worstCaseCostUsd) <= $5.00 RETURNING ...`. Row-level locking serializes concurrent requests; if the worst-case cost does not fit, reject with `429 AI_DAILY_BUDGET_EXCEEDED`.
  4. Call the selected `LlmExtractionProvider` with SDK retries disabled (`attempts: 1` for Gemini, `maxRetries: 0` for OpenAI) and `maxOutputTokens` / `max_tokens` = `800`.
  5. Reconcile honestly:
     - Safe pre-inference failures (`401`/`403`/`429`/`400`/`404`) roll back `reservedUsd` and `requestCount`.
     - Ambiguous/timeout failures or missing `usage` convert the full worst-case `reservedUsd` into `totalSpentUsd` (no automatic refund).
     - Successful calls with `usage` (including Gemini `thoughtsTokenCount` billed at output rates) subtract `reservedUsd` and add the true `actualCostUsd` to `totalSpentUsd` without silent clamping.
- **Known Security & Billing Limitations (Phase 4)**:
  - `createIpRateLimiter` uses an in-memory `Map`, so rate limits are enforced per backend process instance (not across horizontally scaled replicas).
  - Prompt injection defenses (delimiter wrapping, control-character stripping, strict JSON schema, Zod `.strict()` validation) reduce risk but cannot guarantee immunity if an LLM misinterprets text without executing tools.
  - External provider billing guarantees depend on upstream token counting and pricing stability: if an upstream provider counts hidden prompt/schema/thinking tokens above our upper-bound estimate or updates pricing before our table is updated, server-side reservation cannot prevent that single in-flight request from exceeding $5, though honest reconciliation immediately records the charge and blocks subsequent requests.
- **Connection Lifecycle**: `getPrismaClient()` lazily initializes a singleton `PrismaClient` so `GET /api/health` and mocked unit tests run without a live database, while `checkDatabaseHealth()` powers `GET /api/health/ready` and `disconnectPrisma()` runs on `SIGINT`/`SIGTERM`.
- **Relationships & Deletion Behavior**:
  - `Analysis` (`1`) -> `Workload` (`many`): `onDelete: Cascade` removes child workloads when an analysis expires or is deleted.
  - `Analysis` (`1`) -> `Lead` (`many`, optional): `onDelete: SetNull` preserves captured lead records even if an associated analysis is removed.

```mermaid
erDiagram
  Analysis ||--o{ Workload : "contains (Cascade)"
  Analysis ||--o{ Lead : "associated with (SetNull)"
  Analysis ||--o{ PublicReport : "shared via (Cascade)"

  Analysis {
    string id PK
    string publicId UK
    string ownerTokenHash
    json inputSnapshot
    json resultSnapshot
    datetime createdAt
    datetime updatedAt
    datetime expiresAt
  }

  AiDailyUsage {
    string id PK
    string usageDateUtc UK
    decimal totalSpentUsd
    decimal reservedUsd
    int requestCount
    int inputTokens
    int outputTokens
    datetime createdAt
    datetime updatedAt
  }

  Workload {
    string id PK
    string analysisId FK
    string name
    enum taskType
    enum provider
    string modelName
    int monthlyRequests
    int averageInputTokens
    int averageOutputTokens
    int cacheableInputPercentage
    boolean batchEligible
    enum qualityRequirement
    enum latencyRequirement
    string notes
    datetime createdAt
    datetime updatedAt
  }

  Lead {
    string id PK
    string analysisId FK
    string name
    string email UK
    string company
    string jobTitle
    boolean consentGranted
    string consentText
    datetime consentTimestamp
    enum emailStatus
    int emailAttempts
    datetime emailLastAttemptAt
    datetime emailSentAt
    string emailErrorCode
    datetime createdAt
    datetime updatedAt
  }
  PublicReport {
    uuid id PK
    uuid analysisId FK
    string tokenHash UK
    json sanitizedSnapshot
    datetime createdAt
    datetime expiresAt
    datetime revokedAt
  }
```

## 6. Security Approach

- **HTTP Headers**: `helmet` sets secure HTTP response headers by default.
- **CORS**: Restricted to `env.CLIENT_ORIGIN` via `cors`.
- **Payload Limits**: JSON body size capped at `1mb`.
- **Lead Capture & Privacy**: `POST /api/leads` uses `TRUST_PROXY` (default `false`), per-IP rate limiting (`429 LEADS_RATE_LIMIT_EXCEEDED`), strict Zod validation rejecting HTML angle brackets and extra properties, HTML escaping in email templates, DB-level unique email constraint against duplicates, atomic PostgreSQL conditional `updateMany` retry claims (`EMAIL_RETRY_COOLDOWN_MS`, `EMAIL_MAX_ATTEMPTS`, `EMAIL_PENDING_GRACE_MS`) so concurrent duplicates cannot double-send or overwrite customer data, timeout-safe single attempt per claim, and no public `GET /api/leads` endpoint. Live email delivery uses server-side `Resend` credentials (`EMAIL_API_KEY`) only.
- **Shareable Public Reports (Phase 8)**: `POST /api/cost-engine/analyze` issues a 32-byte `ownerToken` stored as SHA-256 `Analysis.ownerTokenHash` and verified via `crypto.timingSafeEqual`. `PublicReport` tokens use 32-byte CSPRNG URL-safe base64 strings stored only as SHA-256 `tokenHash` values. `mapAnalysisToPublicReportDto` strips all private workload names, notes, lead PII, and internal IDs, returning generic `Workload N` labels and preserving the Phase 5/6 separation between validated compatible savings and conditional savings. Public report JSON, crawler HTML (`GET /report/:token`), and dynamic `1200×630` PNG OG images (`@resvg/resvg-js`) enforce `Cache-Control: no-store`, `X-Robots-Tag: noindex, nofollow`, `Referrer-Policy: no-referrer`, and per-IP rate limiting (`429 PUBLIC_REPORT_RATE_LIMIT_EXCEEDED`).
- **Secret Isolation**: Backend credentials (`DATABASE_URL`, future LLM API keys) remain exclusively in `backend/.env` and are never prefixed with `VITE_`.
- **Input Validation & Env Hardening**: `zod` validates all request payloads and startup environment variables, rejecting wildcard `CLIENT_ORIGIN="*"` and requiring `EMAIL_API_KEY` + `EMAIL_FROM_ADDRESS` when `EMAIL_PROVIDER=resend` in production.
- **CORS & Rate Limiting**: `cors` validates request `Origin` against the configured `clientOrigins` allowlist (omitting CORS headers for untrusted origins). Per-IP rate limiters protect `/api/ai-intake/extract`, `/api/cost-engine/analyze`, `/api/leads`, `/api/reports/*`, and `/report/:token` (process-local in-memory buckets; multi-instance scaling requires Redis/PostgreSQL).
- **Observability & Error Sanitization**: `requestIdMiddleware` attaches a sanitized `X-Request-Id` correlation header to responses, Morgan logs, and unhandled error logs; stack traces and internal error details are suppressed in `production` mode.

## 7. Deterministic Cost Engine & Double-Counting Prevention (Phase 5)

- **Unified Pricing Source (`backend/src/modules/pricing/`):** `PRICING_REGISTRY` is the single source of truth for both Phase 4 AI-intake daily budget accounting (`aiModelPricing.ts`) and Phase 5 cost calculations (`costEngine.service.ts`). Unsupported or self-hosted models fail cleanly with `422 UNSUPPORTED_MODEL_PRICING`.
- **Exact Integer Pico-Dollar Math (`costEngine.calculator.ts`):** All token costs use `BigInt` pico-dollars (`1 USD = 10^12 pico-USD`) by multiplying integer token counts by integer micro-dollars-per-million (`Math.round(priceUsdPerMillion * 1_000_000)`), eliminating floating-point drift.
- **Sequential Pipeline Order (`CALCULATION_SEQUENCE`):**
  1. **`model_downgrade`** vs **`model_routing`** (mutually exclusive request partitions summing to `100%`): if an explicit partial routing split (`0 < pct < 100`) is configured, `model_downgrade` is skipped; if `model_downgrade` moves `100%` of requests to the cheapest compatible active model, `model_routing` is skipped.
  2. **`prompt_caching`**: applies verified cached-input pricing only to `cacheableInputPercentage` when per-request cacheable tokens meet `minimumCacheableTokens`.
  3. **`batch_processing`**: replaces real-time standard/cached rates on `batchEligible` segments **only** if Batch API cost is strictly lower than post-caching cost (never stacked onto cached-input pricing).
  4. **`committed_capacity`**: compares verified commitment cost + unused capacity + overage against post-Step-4 cost; marked `unavailable` when official commitment pricing is missing.
- **Invariants:** Every step's `incrementalSavingsUsd >= 0`, `sum(step.incrementalSavingsUsd) === monthlySavingsUsd`, and `0 <= optimizedMonthlyCostUsd <= baselineMonthlyCostUsd`.

## 8. Scaling Considerations

- **Stateless API**: Express carries no in-memory session state, enabling horizontal scaling behind a load balancer.
- **Module Isolation**: Domain logic under `backend/src/modules/` can later be extracted into background workers (e.g., report generation or async AI intake) without rewriting HTTP boundaries.
- **Connection Pooling**: Prisma can be paired with PgBouncer or Prisma Accelerate when concurrent database traffic scales.

## 9. CI/CD Pipeline (`.github/workflows/ci.yml`)

- Runs on pushes and pull requests to `main` with `permissions: contents: read`.
- Provisions a `postgres:16-alpine` service container with healthcheck and non-production CI environment variables.
- Executes `npm ci`, `prisma:generate`, `prisma:validate`, `prisma:migrate:deploy`, `format:check`, `lint`, `typecheck`, backend Vitest suite, frontend Vitest suite, and production builds (`npm run build`).
