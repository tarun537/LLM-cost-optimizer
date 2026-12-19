# Meterline — LLM Cost Optimizer

> **Current Status:** Phases 1–9 implemented and verified locally (`89ceacc`). Phase 10 documentation/screenshot completion in progress; production deployment has not been executed yet.

## 1. Overview & Problem Statement

Engineering and product teams building LLM-powered features frequently overpay for API tokens because they default to frontier reasoning models for every endpoint, send uncached repeated context, run asynchronous batchable workloads on real-time tiers, and lack task-level model routing.

**Meterline (LLM Cost Optimizer)** helps teams model their LLM workloads, extract structured workload specifications from plain English (with a PostgreSQL-enforced `$5.00/UTC day` AI spending cap), run deterministic `BigInt` cost and optimization calculations across verified provider pricing, visualize validated vs. conditional savings, capture consultation leads with transactional email confirmation, and share sanitized read-only public optimization reports.

## 2. Key Features

- **Manual & AI-Assisted Workload Intake (`/workloads`):** Multi-workload editor with Zod validation, `localStorage` persistence, and natural-language extraction (`POST /api/ai-intake/extract`) via Google Gemini (`@google/genai`) or OpenAI (`openai`) with strict Zod output validation and atomic PostgreSQL `$5/UTC day` budget reservation.
- **Unified Verified Pricing Registry (`GET /api/pricing`):** Tracks verified pricing, context/output limits, deprecation status, and DeepSeek Peak/Off-Peak UTC windows across OpenAI (legacy baseline-only), Anthropic, Google Gemini, Mistral, and DeepSeek.
- **Deterministic Cost Engine (`POST /api/cost-engine/analyze`):** Uses exact `BigInt` pico-dollar math (`1 USD = 10^12 pico-USD`) and a sequential non-double-counting pipeline across five optimization levers (`model_downgrade`, `model_routing`, `prompt_caching`, `batch_processing`, `committed_capacity`).
- **Results Dashboard (`/results`):** Separates primary validated compatible savings from conditional cross-provider/tier alternatives (`uncertain_needs_eval`) requiring quality/latency evaluation.
- **Lead Capture & Safe Transactional Email (`POST /api/leads`):** Validates explicit consent with server-generated UTC timestamps, prevents duplicate rows, and sends Resend confirmation emails using atomic conditional PostgreSQL retry claims (`15m` cooldown, max `3` attempts).
- **Shareable Public Reports & Dynamic OG Previews (`/report/:token`):** Capability-based `ownerToken` management, 32-byte CSPRNG share tokens stored as SHA-256 hashes, strict `PublicReportDto` sanitization (`Workload 1`, `Workload 2`, ...), revocation/expiration, Open Graph HTML metadata, and `1200×630` PNG previews via `@resvg/resvg-js`.

## 3. Technology Stack

- **Frontend (`frontend/`):** React 19, TypeScript, Vite, Tailwind CSS, shadcn/ui conventions, React Router, Axios, React Hook Form, Zod, Lucide React.
- **Backend (`backend/`):** Node.js (>=20, tested on Node 22), Express, TypeScript, Zod, Prisma ORM, PostgreSQL, Helmet, CORS, Morgan, `@google/genai`, `openai`, `resend`, `@resvg/resvg-js`.
- **Quality & CI/CD:** ESLint, Prettier, Vitest, Supertest, Testing Library, GitHub Actions (`.github/workflows/ci.yml` with `postgres:16-alpine`).

## 4. Application Screenshots

The `docs/screenshots/` directory is prepared for live browser captures (`1440×900` desktop viewport). Automated browser capture could not run in this environment because Chrome remote debugging (`DevToolsActivePort`) was unavailable, so the following 7 screenshots are pending manual capture:

1. `docs/screenshots/01-landing-page.png` — Landing page (`/`) showing headline, primary CTA, and API connectivity indicator.
2. `docs/screenshots/02-workload-input.png` — Workload input page (`/workloads`) showing entered workload cards and form fields.
3. `docs/screenshots/03-workload-review.png` — Workload review page (`/workloads/review`) showing workload summaries before analysis.
4. `docs/screenshots/04-results-dashboard.png` — Results dashboard (`/results`) showing baseline spend, compatible optimized spend, savings, and charts.
5. `docs/screenshots/05-optimization-recommendations.png` — Workload breakdown showing compatible, conditional, and incompatible recommendations.
6. `docs/screenshots/06-lead-capture.png` — Lead capture form on the results dashboard.
7. `docs/screenshots/07-shareable-report.png` — Sanitized public report (`/report/:token`) showing generic `Workload 1` / `Workload 2` labels and no private PII.

## 5. Local Installation & Environment Setup

1. **Clone and install dependencies:**
   ```bash
   git clone <REPOSITORY_URL>
   cd meterline
   npm run install:all
   ```
2. **Create local `.env` files from templates** (never commit `.env` files or real secrets):
   ```bash
   cp .env.example .env
   cp frontend/.env.example frontend/.env
   cp backend/.env.example backend/.env
   ```
3. **Configure environment variables:**
   - **Root (`.env.example`):** `NODE_ENV`
   - **Frontend (`frontend/.env.example`):** `VITE_API_BASE_URL` (e.g., `http://localhost:4000/api`)
   - **Backend (`backend/.env.example`):**
     - Core: `NODE_ENV`, `PORT`, `CLIENT_ORIGIN`, `JSON_BODY_LIMIT`, `DATABASE_URL`, `TRUST_PROXY`
     - AI Intake: `LLM_PROVIDER` (`gemini` | `openai`), `LLM_API_KEY`, `LLM_MODEL`, `LLM_TIMEOUT_MS`, `AI_DAILY_BUDGET_USD` (`<= 5`), `AI_MAX_INPUT_LENGTH`, `AI_RATE_LIMIT_WINDOW_MS`, `AI_RATE_LIMIT_MAX_REQUESTS`
     - Cost Engine Rate Limit: `COST_ENGINE_RATE_LIMIT_WINDOW_MS`, `COST_ENGINE_RATE_LIMIT_MAX_REQUESTS`
     - Leads & Email: `LEADS_RATE_LIMIT_WINDOW_MS`, `LEADS_RATE_LIMIT_MAX_REQUESTS`, `EMAIL_PROVIDER` (`resend` | `none`), `EMAIL_API_KEY`, `EMAIL_FROM_ADDRESS`, `EMAIL_FROM_NAME`, `EMAIL_TIMEOUT_MS`, `EMAIL_RETRY_COOLDOWN_MS`, `EMAIL_MAX_ATTEMPTS`, `EMAIL_PENDING_GRACE_MS`, `APP_URL`
     - Public Reports: `BACKEND_PUBLIC_URL`, `PUBLIC_REPORT_RATE_LIMIT_WINDOW_MS`, `PUBLIC_REPORT_RATE_LIMIT_MAX_REQUESTS`, `PUBLIC_REPORT_DEFAULT_EXPIRES_DAYS`, `PUBLIC_REPORT_MAX_EXPIRES_DAYS`

## 6. Database Setup & Migrations

Prisma schema (`backend/prisma/schema.prisma`) defines `Analysis`, `PublicReport`, `Workload`, `Lead`, and `AiDailyUsage` with 4 SQL migrations under `backend/prisma/migrations/`.

1. **Create the PostgreSQL database:**
   ```bash
   createdb llm_optimizer
   ```
2. **Generate Prisma Client and deploy migrations:**
   ```bash
   npm --workspace=backend run prisma:generate
   npm --workspace=backend run prisma:migrate:deploy
   ```
3. **Verify schema and readiness:**
   - `npm --workspace=backend run prisma:validate`
   - `GET /api/health` (`200` when Express is running) and `GET /api/health/ready` (`200` when PostgreSQL is reachable, `503` otherwise).

## 7. Development, Testing & Build Commands

Run all commands from the repository root (`package.json`):

| Command                | Description                                                 |
| ---------------------- | ----------------------------------------------------------- |
| `npm run install:all`  | Install root, frontend, and backend dependencies            |
| `npm run dev`          | Start backend (`:4000`) and frontend (`:5173`) concurrently |
| `npm run dev:frontend` | Start Vite frontend dev server only                         |
| `npm run dev:backend`  | Start Express backend dev server only                       |
| `npm run build`        | Build backend (`tsc`) and frontend (`tsc -b && vite build`) |
| `npm run lint`         | Run ESLint across backend and frontend                      |
| `npm run typecheck`    | Run TypeScript type checks across both workspaces           |
| `npm run test`         | Run Vitest suites in backend and frontend                   |
| `npm run format`       | Format codebase with Prettier                               |
| `npm run format:check` | Check Prettier formatting                                   |

## 8. API Endpoint Overview

- `GET /api/health` & `GET /api/health/ready` — Application health and PostgreSQL readiness.
- `POST /api/ai-intake/extract` — Natural-language workload extraction with `$5/UTC day` PostgreSQL budget cap and per-IP rate limiting.
- `GET /api/pricing` — Verified model pricing registry (`?provider=...&includeDeprecated=true|false`).
- `POST /api/cost-engine/analyze` — Deterministic cost analysis; persists `Analysis` + `Workload` when `DATABASE_URL` is set and returns `analysisId` + `ownerToken`.
- `POST /api/leads` — Consent-tracked lead capture and Resend email confirmation with atomic retry handling.
- `POST /api/reports`, `GET /api/reports/manage/:analysisId`, `POST /api/reports/:reportId/revoke` — Owner-token-authenticated share link lifecycle.
- `GET /api/reports/public/:token`, `GET /api/reports/public/:token/og-image.png`, `GET /report/:token` — Sanitized public report JSON, `1200×630` PNG OG image, and social crawler HTML metadata.
- `ALL /api/workloads` — Returns `501 NOT_IMPLEMENTED` placeholder.

## 9. Architecture Overview

- **Decoupled Workspaces:** `frontend/` and `backend/` maintain independent dependencies, builds, and environment configs; backend secrets are never prefixed with `VITE_`.
- **Deterministic Pricing & Math:** All financial calculations run server-side in `BigInt` pico-dollars using `PRICING_REGISTRY`; LLMs never compute prices or savings.
- **Security & Limitations:** Helmet, strict CORS allowlist (rejecting `*`), Zod validation, `X-Request-Id` correlation headers, `no-store` + `noindex, nofollow` on public reports, and per-IP in-memory rate limiting (process-local; multi-instance deployments require Redis or PostgreSQL).

See [ARCHITECTURE.md](ARCHITECTURE.md) for system diagrams, database ER schema, and detailed module boundaries.

## 10. Deployment Status & Instructions

- **Current Status:** Deployment-ready configurations are in place, but **live production deployment to Vercel/Render has not been performed yet**.
- **Frontend (Vercel):** Build `frontend/dist` (`npm run build:frontend`) with `VITE_API_BASE_URL` pointing to the backend API URL. `frontend/vercel.json` configures SPA rewrites (`/(.*) -> /index.html`).
- **Backend (Render + PostgreSQL):** Build with `npm run build:backend`, run `npm --workspace=backend run prisma:migrate:deploy`, and start with `npm --workspace=backend run start`. Set `NODE_ENV=production`, `DATABASE_URL`, explicit HTTPS `CLIENT_ORIGIN`, `TRUST_PROXY=1`, `APP_URL`, `BACKEND_PUBLIC_URL`, and backend-only `LLM_*` / `EMAIL_*` secrets.
- **CI/CD:** `.github/workflows/ci.yml` runs on pushes/PRs to `main` with `postgres:16-alpine`, `npm ci`, Prisma generate/validate/deploy, `format:check`, `lint`, `typecheck`, backend & frontend tests, and production builds.

## 11. Project Structure

```text
.
├── .env.example
├── .github/
│   └── workflows/
│       └── ci.yml
├── .prettierignore
├── .prettierrc
├── ARCHITECTURE.md
├── BUILD_LOG.md
├── CUSTOMER_CONVERSATIONS.md
├── GTM.md
├── LANDING_COPY.md
├── METRICS.md
├── MODEL_TIERS.md
├── PRICING_SOURCES.md
├── PROMPTS.md
├── README.md
├── RETRO.md
├── TESTS.md
├── UNIT_ECONOMICS.md
├── package.json
├── package-lock.json
├── docs/
│   ├── diagrams/
│   ├── research/
│   └── screenshots/
├── backend/
│   ├── .env.example
│   ├── eslint.config.mjs
│   ├── package.json
│   ├── tsconfig.json
│   ├── vitest.config.ts
│   ├── prisma/
│   │   ├── schema.prisma
│   │   └── migrations/
│   │       ├── 20261217000000_init/
│   │       ├── 20261217095039_add_ai_daily_usage/
│   │       ├── 20261218090800_add_lead_capture_fields/
│   │       ├── 20261218101200_add_public_reports/
│   │       └── migration_lock.toml
│   ├── src/
│   │   ├── app.ts
│   │   ├── server.ts
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── modules/
│   │   │   ├── ai-intake/
│   │   │   ├── cost-engine/
│   │   │   ├── email/
│   │   │   ├── leads/
│   │   │   ├── pricing/
│   │   │   ├── reports/
│   │   │   └── workload/
│   │   ├── routes/
│   │   └── utils/
│   └── tests/
└── frontend/
    ├── .env.example
    ├── components.json
    ├── eslint.config.mjs
    ├── index.html
    ├── package.json
    ├── postcss.config.js
    ├── tailwind.config.ts
    ├── tsconfig.app.json
    ├── tsconfig.json
    ├── tsconfig.node.json
    ├── vercel.json
    ├── vite.config.ts
    ├── vitest.config.ts
    └── src/
        ├── App.tsx
        ├── index.css
        ├── main.tsx
        ├── components/
        │   ├── dashboard/
        │   ├── ui/
        │   └── workloads/
        ├── features/
        │   ├── dashboard/
        │   ├── leads/
        │   └── workloads/
        ├── hooks/
        ├── layouts/
        ├── pages/
        ├── services/
        ├── test/
        ├── types/
        └── utils/
```
