# LLM Cost Optimizer

> **Current Status:** Phase 5 — Pricing Database & Deterministic Cost Engine (Meterline)

## 1. Project Overview

**LLM Cost Optimizer** is a production-oriented web application designed to help engineering and product teams analyze their Large Language Model (LLM) workloads, compare model pricing and quality tiers across major providers, and identify cost-saving optimizations without degrading output quality.

Phase 1 establishes a clean, modular monorepo foundation (`frontend/` + `backend/`) with TypeScript, Tailwind CSS, Express, Prisma ORM preparation, automated testing, linting, and CI.

## 2. Target Users

- **AI / ML Engineers & Full-Stack Developers** building LLM-powered features who want transparent token and cost modeling across providers.
- **Engineering Managers & CTOs** at seed-to-growth startups monitoring monthly LLM API burn.
- **Product & FinOps Teams** evaluating model routing, prompt caching, and open-weight alternatives.

## 3. Technology Stack

### Frontend (`frontend/`)

- React + TypeScript + Vite
- Tailwind CSS + shadcn/ui foundation (`components.json`, theme tokens, `cn` utility)
- React Router (`react-router-dom`)
- Axios (centralized API client)
- Lucide React icons

### Backend (`backend/`)

- Node.js + Express + TypeScript
- Zod (environment and request validation)
- Prisma ORM + PostgreSQL (configured for Phase 3 data modeling)
- `dotenv`, `cors`, `helmet`, `morgan`

### Quality & Tooling

- ESLint + Prettier
- Vitest + Supertest
- Git + GitHub Actions

## 4. Installation Instructions

1. **Clone the repository** and move into the project root:
   ```bash
   git clone <REPOSITORY_URL>
   cd llm-cost-optimizer
   ```
2. **Install all workspace dependencies**:
   ```bash
   npm run install:all
   ```
3. **Configure environment variables** by copying the example files:
   ```bash
   cp .env.example .env
   cp frontend/.env.example frontend/.env
   cp backend/.env.example backend/.env
   ```
4. **Generate the Prisma client** (no live database connection is needed in Phase 1):
   ```bash
   npm --workspace=backend run prisma:generate
   ```

## 5. Development Commands

Run all commands from the repository root:

| Command                | Description                                                 |
| ---------------------- | ----------------------------------------------------------- |
| `npm run install:all`  | Install root, frontend, and backend dependencies            |
| `npm run dev`          | Start backend (`:4000`) and frontend (`:5173`) concurrently |
| `npm run dev:frontend` | Start only the Vite frontend dev server                     |
| `npm run dev:backend`  | Start only the Express backend dev server                   |
| `npm run build`        | Build both backend and frontend for production              |
| `npm run lint`         | Run ESLint across backend and frontend                      |
| `npm run typecheck`    | Run TypeScript type checks across both workspaces           |
| `npm run test`         | Run Vitest suites in backend and frontend                   |
| `npm run format`       | Format codebase with Prettier                               |
| `npm run format:check` | Check Prettier formatting                                   |

## 6. Environment Variables

Never commit real `.env` files or secrets. Only `.env.example` templates are tracked in Git.

- **Root (`.env.example`)**: `NODE_ENV`
- **Frontend (`frontend/.env.example`)**:
  - `VITE_API_BASE_URL` — Base URL for the backend API (e.g., `http://localhost:4000/api`)
- **Backend (`backend/.env.example`)**:
  - `NODE_ENV` — `development` | `test` | `production`
  - `PORT` — HTTP listen port (default `4000`)
  - `CLIENT_ORIGIN` — Allowed CORS origin(s) for the frontend (comma-separated supported)
  - `JSON_BODY_LIMIT` — Express JSON body size limit (default `1mb`)
  - `DATABASE_URL` — PostgreSQL connection string for Prisma (required in `production`; optional for stateless `GET /api/health` in `development`/`test`)
  - `LLM_PROVIDER` — AI intake provider identifier (`gemini` or `openai` supported via `llmProviderFactory`, default `gemini`)
  - `LLM_API_KEY` — Backend-only provider API key (never exposed to Vite; optional so manual workload entry always works)
  - `LLM_MODEL` — Extraction model ID (`gemini-3.5-flash-lite` default; `gemini-2.5-flash-lite`, `gpt-4o-mini`, `gpt-4o` also verified for budget accounting)
  - `LLM_TIMEOUT_MS` — Provider request timeout in milliseconds (default `15000`)
  - `AI_DAILY_BUDGET_USD` — Hard UTC daily spending cap in USD (`<= 5`, default `5`)
  - `AI_MAX_INPUT_LENGTH` — Max character length for workload descriptions (default `2000`)
  - `AI_RATE_LIMIT_WINDOW_MS` — Per-IP rate-limit window in ms (default `60000`)
  - `AI_RATE_LIMIT_MAX_REQUESTS` — Max AI extraction requests per IP per window (default `10`)

## 7. AI Workload Extraction & Spending Cap (`POST /api/ai-intake/extract`)

- **Endpoint:** `POST /api/ai-intake/extract` (requires `Content-Type: application/json`, body `{ "description": "..." }` between `10` and `AI_MAX_INPUT_LENGTH` characters).
- **Supported Providers:** Google Gemini (`@google/genai` SDK via `GeminiExtractionProvider`) and OpenAI (`openai` SDK via `OpenAiExtractionProvider`), selected dynamically by `createLlmExtractionProvider`.
- **Extraction Contract:** Returns `{ success: true, data: { workload, confidence, missingFields, uncertainFields, clarificationQuestions }, timestamp }`. Does not generate IDs or calculate pricing/savings.
- **Worst-Case `$5/day` UTC Budget Cap:** Backed by the PostgreSQL `AiDailyUsage` table (`20261217095039_add_ai_daily_usage`). Before calling the provider, the backend computes the request's maximum worst-case USD cost from verified model pricing, `calculateWorstCaseMaxInputTokens(AI_MAX_INPUT_LENGTH)`, and `maxOutputTokens` (`800`), reserving that full worst-case amount atomically in PostgreSQL and rejecting requests when the cap cannot cover it. Actual token usage (including Gemini thinking tokens) is reconciled honestly afterward without silent clamping.
- **Per-IP Rate Limiting:** Configurable in-memory per-IP rate limiter (`429 AI_RATE_LIMIT_EXCEEDED`). Note: in-memory enforcement is per server instance.

## 8. Pricing Database & Deterministic Cost Engine (Phase 5)

- **`GET /api/pricing`:** Lists verified models from `backend/src/modules/pricing/pricing.registry.ts` (supports `?provider=...&includeDeprecated=true|false`).
- **`POST /api/cost-engine/analyze`:** Deterministically computes baseline monthly spend, primary optimized spend & savings from compatible optimizations only, separate conditional potential savings requiring evaluation, per-step optimization breakdowns across 5 levers (`model_downgrade`, `model_routing`, `prompt_caching`, `batch_processing`, `committed_capacity`), and separated `compatible`, `conditional`, and `incompatible` alternatives per workload.
- **Strict Rules:** No LLM is ever called for pricing or savings calculations, client-supplied pricing fields are rejected (`400 VALIDATION_ERROR`), unsupported models fail explicitly (`422 UNSUPPORTED_MODEL_PRICING`), quality/latency suitability is explicitly marked as an estimate rather than a guarantee, cross-provider/cross-tier alternatives (`uncertain_needs_eval`) are excluded from primary optimized savings, and exact `BigInt` pico-dollar math + sequential mutually exclusive lever rules prevent double-counting.

## 8b. Lead Capture & Transactional Email (Phase 7)

- **`POST /api/leads`:** Validates inquiry fields (`name`, `email`, `company`, optional `jobTitle`, required `consent: true`, optional `analysisId`) with strict Zod schemas, records server-generated UTC `consentTimestamp`, enforces DB-level uniqueness on normalized email without overwriting existing customer info, and limits requests per IP (`LEADS_RATE_LIMIT_MAX_REQUESTS` / `LEADS_RATE_LIMIT_WINDOW_MS`, `429 LEADS_RATE_LIMIT_EXCEEDED`).
- **Transactional Email & Safe Retry:** Uses Resend (`EMAIL_PROVIDER=resend` + `EMAIL_API_KEY` + `EMAIL_FROM_ADDRESS` in `backend/.env` only) with HTML-escaped and plain-text templates. Database storage succeeds independently of email delivery. Duplicate submissions for `failed` leads (after `EMAIL_RETRY_COOLDOWN_MS`, default 15 min) or stale `pending` leads (after `EMAIL_TIMEOUT_MS + EMAIL_PENDING_GRACE_MS`) use atomic PostgreSQL conditional `updateMany` claims capped at `EMAIL_MAX_ATTEMPTS` (default 3) so concurrent duplicates never trigger double sends, and timeouts never immediately auto-retry.
- **Reverse Proxy & Rate Limiting:** Express `trust proxy` defaults to `false` (`TRUST_PROXY` env) so `X-Forwarded-For` cannot be spoofed directly; in-memory rate limiting is per process (multi-instance deployments require a shared store).

## 8c. Shareable Public Reports & Dynamic OG Previews (Phase 8)

- **Capability-Based Share Links (`POST /api/reports`, `GET /api/reports/manage/:analysisId`, `POST /api/reports/:reportId/revoke`):** When `POST /api/cost-engine/analyze` runs with PostgreSQL configured, it persists the `Analysis` and generates a 32-byte cryptographically random `ownerToken` (stored as a SHA-256 `ownerTokenHash`). Creating a share link requires the `ownerToken`, explicit public-access confirmation (`confirmPublicShare: true`), and optional expiration (`1–90` days, default `30`). Share tokens are 32-byte URL-safe base64 opaque strings stored only as SHA-256 `tokenHash` values in `PublicReport`. Revoked or expired links cannot be reactivated.
- **Strict Public Sanitization (`GET /api/reports/public/:token`):** Maps the analysis to a dedicated `PublicReportDto` using generic labels (`Workload 1`, `Workload 2`, ...) and excludes all private workload names, notes, lead PII, internal IDs, and owner tokens. Primary public savings reflect validated compatible optimizations only; conditional savings remain separated with an evaluation disclaimer.
- **Social Crawler Previews & Dynamic OG Images (`GET /report/:token`, `GET /api/reports/public/:token/og-image.png`):** Backend serves Open Graph / Twitter Card HTML (`og:title`, `og:description`, `og:image`, `og:url`, `twitter:card`) with `noindex, nofollow` and `no-referrer` policies, alongside a `1200×630` PNG rendered via `@resvg/resvg-js`. Public report endpoints enforce `Cache-Control: no-store` and per-IP rate limiting (`PUBLIC_REPORT_RATE_LIMIT_MAX_REQUESTS` / `PUBLIC_REPORT_RATE_LIMIT_WINDOW_MS`).

## 9. Local PostgreSQL Setup & Prisma Migrations

Prisma is configured in `backend/prisma/schema.prisma` with `Analysis`, `Workload`, and `Lead` models, and an initial SQL migration is located at `backend/prisma/migrations/20261217000000_init/migration.sql`.

1. **Ensure PostgreSQL is installed and running locally** (default port `5432`), and create the database:
   ```bash
   createdb llm_optimizer
   ```
2. **Configure `backend/.env`** (copied from `backend/.env.example`) with your local PostgreSQL credentials:
   ```env
   DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/llm_optimizer
   ```
3. **Generate the Prisma Client**:
   ```bash
   npm --workspace=backend run prisma:generate
   ```
4. **Apply migrations** once PostgreSQL is running:
   ```bash
   npm --workspace=backend run prisma:migrate:deploy
   ```
   _(For schema changes during active development, use `npm --workspace=backend run prisma:migrate:dev`.)_
5. **Verify health & database readiness endpoints**:
   - `GET /api/health` — Returns `200 OK` when the Express API is running.
   - `GET /api/health/ready` — Returns `200 OK` when PostgreSQL is reachable via Prisma, or `503 Service Unavailable` when unavailable.

## 9. Deployment & Production Readiness (Phase 9)

- **Frontend (Vercel):** Deploy `frontend/dist` (`npm run build:frontend`) with `VITE_API_BASE_URL` pointing to the deployed backend API URL. `frontend/vercel.json` configures SPA rewrites (`/(.*) -> /index.html`) so direct refreshes on `/workloads`, `/results`, and `/report/:token` resolve cleanly. Heavy routes (`ResultsDashboardPage`, `WorkloadsPage`, `WorkloadReviewPage`, `PublicReportPage`) are lazy-loaded via `React.lazy`.
- **Backend (Render + PostgreSQL):** Build with `npm run build:backend`, apply migrations via `npm --workspace=backend run prisma:migrate:deploy`, and run `npm --workspace=backend run start`. Configure `NODE_ENV=production`, `DATABASE_URL`, `CLIENT_ORIGIN` (explicit HTTPS origin, wildcard `*` is rejected), `TRUST_PROXY` (set to `1` behind Render's reverse proxy), `APP_URL`, `BACKEND_PUBLIC_URL`, and backend-only `LLM_*` / `EMAIL_*` secrets.
- **CI/CD (`.github/workflows/ci.yml`):** Runs on pushes and PRs to `main` with `contents: read` permissions, a `postgres:16-alpine` service container, `npm ci`, Prisma generate/validate/deploy, `format:check`, `lint`, `typecheck`, backend + frontend tests, and production builds.
- **Operational Limitations:** In-memory per-IP rate limiters (`aiIntake`, `costEngine`, `leads`, `reports`) are process-local and not shared across multiple backend instances (multi-instance deployments require a shared store such as Redis or PostgreSQL). No external APM/error-tracking service is attached.

## 10. Architectural Decisions

- **Independent npm workspaces (`frontend/` and `backend/`)**: Keeps client and server dependencies, builds, and runtime concerns strictly separated while enabling single-command coordination from the root.
- **Separate `app.ts` and `server.ts` in backend**: Allows Supertest integration tests to exercise the Express app without binding a network port.
- **Lazy Prisma initialization**: Prevents startup failures when running stateless health checks or CI unit tests before PostgreSQL models are introduced.

## 11. Screenshots & Demo Video

- **Screenshots**: Place phase screenshots under `docs/screenshots/`.
  - `[Placeholder: Phase 1 Landing Page & API Connectivity Indicator]`
- **Demo Video**:
  - `[Placeholder: Walkthrough video link to be added upon feature completion]`
