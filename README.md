
# Meterline – LLM Cost Optimizer

> **Stop Overpaying for Your AI Workloads.**
Live Demo: (https://llm-cost-optimizer-frontend.vercel.app/workloads)
GitHub Repository:(https://github.com/tarun537/LLM-cost-optimizer)

## Overview

Meterline is an LLM FinOps and cost optimization platform designed for developers, engineering teams, and businesses that use large language model APIs. It helps users understand their AI workload spending, compare model alternatives, and identify potential cost savings.

The platform combines AI-powered workload extraction with a deterministic cost engine, interactive analytics, optimization recommendations, lead capture, and secure shareable reports. Its goal is to help businesses reduce LLM API expenses without compromising workload quality or performance requirements.

## Key Features

- Multi-workload management:** Create, edit, duplicate, and manage multiple LLM workloads.
- AI-powered workload intake:** Convert natural-language workload descriptions into structured data using Gemini or OpenAI.
- Human-reviewed extraction:** Review and edit AI-extracted workload information before analysis.
- Deterministic cost engine:** Calculate baseline and optimized costs using precise BigInt-based financial arithmetic.
- Five optimization strategies:** Model downgrade, model routing, prompt caching, batch processing, and committed capacity.
- Interactive dashboard:** View current spending, optimized spending, monthly savings, annual savings, and workload-level breakdowns.
- Conditional recommendations:** Separate potential savings requiring quality and latency evaluation from compatible savings.
- Lead capture:** Securely collect consultation requests with consent and transactional email support.
- Shareable reports:** Generate public reports with expiration, revocation, and social preview images.
- Security:** Zod validation, Helmet, CORS restrictions, rate limiting, and backend-only API credentials.
- AI spending protection:** PostgreSQL-backed daily budget reservations with an application-level $5 USD daily limit.

## Application Screenshots

### 1. Landing Page

![Meterline Landing Page](docs/screenshots/01-landing-page.png)

### 2. Workload Input

![Meterline Workload Input](docs/screenshots/02-workload-input.png)

### 3. AI Workload Extraction and Review

![Meterline AI Workload Extraction](docs/screenshots/03-ai-workload-intake.png)

### 4. Cost Analysis Results Dashboard

![Meterline Results Dashboard](docs/screenshots/04-results-dashboard.png)

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, TypeScript, Vite |
| Styling | Tailwind CSS |
| Routing | React Router |
| API Communication | Axios |
| Form Validation | React Hook Form, Zod |
| Backend | Node.js, Express, TypeScript |
| Database | PostgreSQL |
| ORM | Prisma |
| AI Integration | Google Gemini SDK|
| Email Service | Resend |
| Image Generation | @resvg/resvg-js |
| Testing | Vitest, Supertest, Testing Library |
| CI/CD | GitHub Actions |
| Hosting | Vercel, Render, Render PostgreSQL |

## Quick Start

### Prerequisites

Install the following tools:

- Node.js 22 or compatible supported version
- npm
- PostgreSQL
- Gemini or OpenAI API key for AI workload extraction

### 1. Clone the Repository

```bash
git clone https://github.com/tarun537/LLM-cost-optimizer.git
cd LLM-cost-optimizer
```

### 2. Install Dependencies

```bash
npm run install:all
```

### 3. Configure Environment Variables

Create environment files using the provided examples:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Configure the frontend environment:

**frontend/.env**

```env
VITE_API_BASE_URL=http://localhost:4000/api
```

Configure the backend environment:

**backend/.env**

```env
NODE_ENV=development
PORT=4000
CLIENT_ORIGIN=http://localhost:5173
JSON_BODY_LIMIT=1mb

DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/llm_optimizer

# AI workload extraction
LLM_PROVIDER=gemini
LLM_API_KEY=YOUR_GEMINI_API_KEY
LLM_MODEL=gemini-3.5-flash-lite
LLM_TIMEOUT_MS=15000

# AI spending protection
AI_DAILY_BUDGET_USD=5
AI_MAX_INPUT_LENGTH=2000
AI_RATE_LIMIT_WINDOW_MS=60000
AI_RATE_LIMIT_MAX_REQUESTS=10

# Reverse proxy and lead rate limiting
TRUST_PROXY=false
LEADS_RATE_LIMIT_WINDOW_MS=900000
LEADS_RATE_LIMIT_MAX_REQUESTS=5

# Transactional email
EMAIL_PROVIDER=resend
EMAIL_API_KEY=
EMAIL_FROM_ADDRESS=noreply@example.com
EMAIL_FROM_NAME=Meterline
EMAIL_TIMEOUT_MS=10000
EMAIL_RETRY_COOLDOWN_MS=900000
EMAIL_MAX_ATTEMPTS=3
EMAIL_PENDING_GRACE_MS=30000

# Application URLs
APP_URL=http://localhost:5173
BACKEND_PUBLIC_URL=http://localhost:4000

# Public reports
PUBLIC_REPORT_RATE_LIMIT_WINDOW_MS=60000
PUBLIC_REPORT_RATE_LIMIT_MAX_REQUESTS=60
PUBLIC_REPORT_DEFAULT_EXPIRES_DAYS=30
PUBLIC_REPORT_MAX_EXPIRES_DAYS=90

# Cost engine rate limiting
COST_ENGINE_RATE_LIMIT_WINDOW_MS=60000
COST_ENGINE_RATE_LIMIT_MAX_REQUESTS=30
```

**Important:** Never commit `.env` files or expose backend API keys in frontend code or GitHub.

### 4. Configure PostgreSQL

Start PostgreSQL:

```bash
sudo systemctl start postgresql
```

Create the database:

```bash
sudo -u postgres createdb llm_optimizer
```

Update `DATABASE_URL` in `backend/.env` with your PostgreSQL username and password.

### 5. Set Up Prisma

Generate Prisma Client:

```bash
npm --workspace=backend run prisma:generate
```

Apply database migrations:

```bash
npm --workspace=backend run prisma:migrate:deploy
```

Validate the database schema:

```bash
npm --workspace=backend run prisma:validate
```

### 6. Run the Application

Start the frontend and backend development servers:

```bash
npm run dev
```

Application URLs:

| Service | URL |
|---|---|
| Frontend | http://localhost:5173 |
| Backend | http://localhost:4000 |
| Health Check | http://localhost:4000/api/health |
| Database Readiness | http://localhost:4000/api/health/ready |

## Production Deployment

Meterline is designed to run using managed cloud infrastructure instead of depending on a locally running database or application server.

### Deployment Architecture

| Component | Platform |
|---|---|
| React + Vite Frontend | Vercel |
| Express Backend | Render Web Service |
| PostgreSQL Database | Render PostgreSQL |

### Backend Deployment – Render

Connect the GitHub repository to Render and configure:

| Setting | Value |
|---|---|
| Root Directory | `.` |
| Build Command | `npm ci && npm --workspace=backend run prisma:generate && npm run build:backend` |
| Pre-Deploy Command | `npm --workspace=backend run prisma:migrate:deploy` |
| Start Command | `npm --workspace=backend run start` |
| Health Check Path | `/api/health` |

Configure production environment variables in Render:

- `NODE_ENV`
- `DATABASE_URL`
- `CLIENT_ORIGIN`
- `TRUST_PROXY`
- `APP_URL`
- `BACKEND_PUBLIC_URL`
- `LLM_PROVIDER`
- `LLM_API_KEY`
- `LLM_MODEL`
- `EMAIL_PROVIDER`
- `EMAIL_API_KEY` (if using Resend)
- `EMAIL_FROM_ADDRESS` (if using Resend)

Use your actual Render PostgreSQL connection string and deployed application URLs.

### Frontend Deployment – Vercel

Import the GitHub repository into Vercel.

Configure:

| Setting | Value |
|---|---|
| Root Directory | `frontend` |
| Build Command | `npm run build` |
| Output Directory | `dist` |

Add the following production environment variable:

```env
VITE_API_BASE_URL=https://YOUR-RENDER-BACKEND.onrender.com/api
```

Replace the example with your actual Render backend URL.

**Deployment status:** Production deployment is pending. Add the live application URL here after successful deployment.

**Live Application:** https://llm-cost-optimizer-frontend.vercel.app/results

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Backend health check |
| GET | `/api/health/ready` | Database readiness check |
| POST | `/api/ai-intake/extract` | Extract workload information using AI |
| GET | `/api/pricing` | Retrieve model pricing information |
| POST | `/api/cost-engine/analyze` | Perform deterministic cost analysis |
| POST | `/api/leads` | Submit a lead |
| POST | `/api/reports` | Create a public report |
| GET | `/api/reports/manage/:analysisId` | Manage public reports |
| POST | `/api/reports/:reportId/revoke` | Revoke a public report |
| GET | `/api/reports/public/:token` | Retrieve a sanitized public report |
| GET | `/api/reports/public/:token/og-image.png` | Generate a social preview image |
| GET | `/report/:token` | Public report crawler metadata |

## Decisions

### 1. Deterministic Cost Calculations Instead of LLM Calculations

**Decision:** Use a deterministic cost engine with BigInt-based pico-dollar arithmetic.

**Reason:** Financial calculations should be reproducible and auditable. Using an LLM to calculate prices or savings could introduce inconsistencies. A deterministic engine ensures that the same workload and pricing inputs produce the same results.

### 2. Separate Compatible and Conditional Savings

**Decision:** Display compatible savings separately from conditional model alternatives.

**Reason:** A cheaper model is not automatically suitable for every workload. Cross-provider and lower-tier alternatives may require quality and latency testing. Separating these savings avoids presenting unverified potential savings as guaranteed results.

### 3. PostgreSQL-Backed AI Budget Reservations

**Decision:** Implement atomic database reservations for the daily AI spending limit.

**Reason:** Concurrent requests could otherwise pass individual budget checks and collectively exceed the application-level spending limit. Database-backed reservations provide stronger concurrency protection.

### 4. Separate Frontend and Backend Hosting

**Decision:** Use Vercel for the frontend and Render for the backend and database.

**Reason:** Separating services allows independent deployment, keeps API secrets on the backend, and removes the requirement to run PostgreSQL locally in production.

### 5. Hashed Tokens for Public Reports

**Decision:** Store hashed public sharing tokens and expose sanitized report snapshots.

**Reason:** Public reports should not reveal private customer information, company names, internal IDs, or ownership credentials. Token expiration and revocation provide additional access control.

## Testing

The latest recorded automated test results from Phase 9:

| Test Suite | Test Files | Passed |
|---|---:|---:|
| Backend | 15 | 116 |
| Frontend | 11 | 36 |
| **Total** | **26** | **152** |

**152 tests passed, 0 failed, and 0 skipped.**

Run the tests:

```bash
npm run test
```

Run additional quality checks:

```bash
npm run format:check
npm run lint
npm run typecheck
npm run build
npm --workspace=backend run prisma:validate
```

GitHub Actions provides automated CI checks for formatting, linting, typechecking, migrations, tests, and production builds.

## Security and Limitations

- Backend API keys are never intentionally exposed to the frontend.
- Zod validates incoming request data.
- Helmet provides HTTP security headers.
- CORS uses an explicit origin allowlist.
- Lead submissions require consent.
- Public reports exclude private lead information.
- The AI daily budget is an application-level control and does not replace provider-side billing limits.
- Current in-memory rate limiters are process-local; multi-instance deployments require a shared store.
- Rich social previews for Vercel-hosted report URLs require crawler routing to the backend.

## Project Structure

```text
meterline/
│
├── .github/
│   └── workflows/
│       └── ci.yml
│
├── docs/
│   ├── diagrams/
│   ├── research/
│   └── screenshots/
│       ├── 01-landing-page.png
│       ├── 02-workload-input.png
│       ├── 03-ai-workload-intake.png
│       └── 04-results-dashboard.png
│
├── backend/
│   ├── prisma/
│   │   ├── migrations/
│   │   └── schema.prisma
│   ├── src/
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
│   │   ├── app.ts
│   │   └── server.ts
│   └── package.json
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── features/
│   │   ├── hooks/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── types/
│   │   └── utils/
│   ├── vercel.json
│   └── package.json
│
├── .env.example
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
└── package-lock.json
```

## Project Documentation

- [Architecture](ARCHITECTURE.md)
- [Build Log](BUILD_LOG.md)
- [Testing](TESTS.md)
- [Pricing Sources](PRICING_SOURCES.md)
- [Model Tiers](MODEL_TIERS.md)
- [AI Prompts](PROMPTS.md)
- [Go-to-Market Strategy](GTM.md)
- [Unit Economics](UNIT_ECONOMICS.md)
- [Metrics](METRICS.md)
- [Landing Page Copy](LANDING_COPY.md)
- [Customer Conversations](CUSTOMER_CONVERSATIONS.md)
- [Retrospective](RETRO.md)

---

**Meterline – Making LLM spending transparent, measurable, and optimizable.**
