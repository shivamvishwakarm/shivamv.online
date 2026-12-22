# Engineering Intelligence & Reading Platform — Architecture Decisions, Configuration & Setup Guide

This document explains the key architectural decisions made for the Engineering Intelligence & Reading Platform, the required Cloudflare and local configuration, and step-by-step instructions to run, test, and deploy the project.

---

## System Architecture Diagram

```mermaid
flowchart TB
    subgraph External["External Content Sources"]
        RSS["RSS / Atom Feeds"]
        SITEMAP["XML Sitemaps & Indexes"]
        ARCHIVE["HTML Archives & JSON APIs"]
    end

    subgraph Users["Clients"]
        OWNER["Owner Browser (Private App)"]
        PUBLIC["Public Visitor (/curated)"]
    end

    subgraph CFWorker["Cloudflare Workers Free Runtime (worker.ts)"]
        FETCH["fetch() -> OpenNext Next.js 15 App"]
        CRON["scheduled() -> Cloudflare Cron Triggers"]
        ASSETS["ASSETS Binding (Static Assets)"]

        subgraph WebApp["Next.js App Router & APIs"]
            PUB_UI["Public Routes (/curated, /api/curated, Portfolio)"]
            AUTH["ADMIN_SECRET Auth Guard"]
            PRIV_UI["Private UI (/feed, /latest, /discover, /articles/[id], /reading-list, /library, /collections, /sources, /settings)"]
            PRIV_API["Private APIs (/api/feed, /api/articles/*, /api/sources/*, /api/collections/*, /api/settings/*, /api/pipeline/jobs)"]
        end

        subgraph Pipeline["Modular Pipeline (src/lib/)"]
            DISC["Discovery (safeFetchText SSRF Guard + URL Normalizer + Adapters)"]
            EXT["Extraction (Cheerio + Linkedom + Readability + SHA-256)"]
            EVAL["Evaluation (Workers AI + 9k Neuron Cap + Heuristic Fallback)"]
            REC["Recommendations (0.40Q + 0.40P + 0.15F + 0.05D + Diversity)"]
        end
    end

    subgraph CFBindings["Cloudflare Free Bindings"]
        D1["Cloudflare D1 (SQLite + Drizzle ORM + FTS5 + pipeline_jobs)"]
        AI["Cloudflare Workers AI (@cf/meta/llama-3.1-8b-instruct-fast)"]
    end

    OWNER --> FETCH
    PUBLIC --> FETCH
    FETCH --> ASSETS
    FETCH --> PUB_UI
    FETCH --> AUTH
    AUTH --> PRIV_UI
    AUTH --> PRIV_API

    CRON -->|"0 */6 * * * Recent"| DISC
    CRON -->|"0 2 * * * Backfill"| DISC
    CRON -->|"0 */2 * * * Process"| EXT
    CRON -->|"0 */2 * * * Process"| EVAL
    CRON -->|"0 6 * * * Daily Brief"| REC

    PRIV_API --> DISC
    PRIV_API --> EXT
    PRIV_API --> EVAL
    PRIV_API --> REC

    RSS --> DISC
    SITEMAP --> DISC
    ARCHIVE --> DISC

    DISC -->|"discovery_candidates"| D1
    EXT -->|"articles + article_sources + FTS5"| D1
    EVAL -->|"<= 9,000 neurons/day"| AI
    EVAL -->|"article_evaluations + topics + techs"| D1
    REC -->|"recommendation_sets + items"| D1

    PRIV_UI --> D1
    PUB_UI -->|"is_published = 1 only (no notes/state)"| D1
```

---

## 1. Key Project & Architectural Decisions

### 1.1 Modular Monolith on Next.js + Cloudflare Workers (₹0/month)
- **Decision**: Build a modular monolith using **Next.js 15 (App Router)**, **TypeScript**, and **`@opennextjs/cloudflare`**, rather than microservices, always-on Node servers, or separate worker fleets.
- **Why**: Keeps infrastructure at ₹0/month within Cloudflare Workers Free tier (`100,000` requests/day, `10 ms` CPU time/invocation, `50` subrequests/request, `128 MB` memory). All pipeline stages (`discovery`, `extraction`, `evaluation`, `recommendations`) are modular libraries under `src/lib/` that can be invoked either from Next.js API Route Handlers or from Cloudflare Cron Triggers.
- **Custom Worker Entrypoint (`worker.ts`)**: `@opennextjs/cloudflare` generates `.open-next/worker.js` for HTTP `fetch` requests. We wrap it in `worker.ts` so a single Worker handles both web/API traffic (`fetch`) and scheduled background pipelines (`scheduled` Cron Triggers).

### 1.2 Coexistence with Existing Portfolio
- **Decision**: Preserve all existing portfolio routes (`/`, `/blog`, `/bookshelf`, `/connect`, `/llms.txt`, `/md`, `/api/contact`, `/api/og`) untouched, and mount the reading platform under dedicated routes (`/feed`, `/latest`, `/discover`, `/articles/[id]`, `/reading-list`, `/library`, `/collections`, `/sources`, `/settings`, `/curated`).
- **Why**: Zero regression risk to the existing personal portfolio while sharing the same Next.js app, Tailwind CSS v4 theme, and deployment target.

### 1.3 Cloudflare D1 + Drizzle ORM + SQLite FTS5
- **Decision**: Use **Cloudflare D1** (SQLite) with **Drizzle ORM** (`src/db/schema.ts`) and a SQLite **FTS5** virtual table (`articles_fts` in `drizzle/0001_articles_fts.sql`) instead of external databases, Redis, or vector stores.
- **Why**: D1's free tier (`5M` rows read/day, `100k` rows written/day, `500 MB` per DB) requires no external hosting or paid add-ons. FTS5 triggers automatically index `title`, `publisher`, `description`, and `extracted_content` for fast full-text search without semantic/vector infrastructure.

### 1.4 D1-Backed Job Queue Instead of Cloudflare Queues / Redis / Temporal
- **Decision**: Implement `pipeline_jobs` in D1 (`src/lib/pipeline/jobs.ts`) with optimistic compare-and-set claiming (`status = 'pending' -> 'running'`), bounded retries (`maxAttempts`), exponential backoff, and expired execution lock recovery (`lockExpiresAt`).
- **Why**: Avoids external queue/workflow infrastructure while guaranteeing idempotent, resumable, bounded-batch execution that fits within Worker CPU/subrequest limits.

### 1.5 Lightweight HTML Extraction (`linkedom` + `@mozilla/readability` + `cheerio`)
- **Decision**: Use native `fetch` (wrapped in `safeFetchText` with SSRF protection, 10s timeout, and 1–2 MB size caps) paired with `cheerio`, `linkedom`, and `@mozilla/readability` instead of Playwright, Puppeteer, or JSDOM.
- **Why**: Headless browsers cannot run on Cloudflare Workers Free, and `linkedom` is significantly lighter and faster than JSDOM, keeping CPU time well below the 10 ms Worker limit. Stored text is plain text capped at 32,000 characters—never raw untrusted HTML.

### 1.6 Zero-Cost AI with Deterministic Heuristic Fallback
- **Decision**: Use **Cloudflare Workers AI** (`@cf/meta/llama-3.1-8b-instruct-fast`) with Zod schema validation (`src/lib/evaluation/schema.ts`), content-hash + prompt-version caching, and daily neuron tracking (`ai_usage_daily`) capped at **9,000 neurons/day** (leaving a 1,000-neuron safety buffer under the 10,000/day free tier).
- **Fallback**: When the AI binding is unavailable (e.g., local dev without remote AI), the daily budget is reached, or the model returns malformed JSON twice, the pipeline automatically falls back to `evaluateHeuristic` (`src/lib/evaluation/heuristic.ts`) and labels the evaluation as `heuristic`.

### 1.7 Strict Separation of Quality, Personal Relevance, and Public Data
- **Two-Stage Scoring**: Generic `qualityScore` (0–100) is computed once per article/content-hash and stored in `article_evaluations`. Personal `relevanceScore` and `finalScore` (`0.40Q + 0.40P + 0.15F + 0.05D`) are computed separately in `src/lib/recommendations/scoring.ts` so changing user interests or feedback does not trigger AI re-evaluation.
- **Public vs. Private Isolation**: `/curated` and `GET /api/curated` query `getPublicCuratedArticles`, which strictly filters `is_published = true` and never joins `reading_states`, `personal_notes`, or `recommendation_feedback`.

---

## 2. Required Configuration

### 2.1 `wrangler.jsonc`
Located at the repository root (`wrangler.jsonc`), it configures:
- **`main`**: `worker.ts` (custom entrypoint wrapping `.open-next/worker.js`)
- **`compatibility_flags`**: `["nodejs_compat"]` (required by Next.js 15 on Workers)
- **`d1_databases`**:
  - `binding`: `"DB"`
  - `database_name`: `"engineering-intelligence-db"`
  - `database_id`: Replace `"00000000-0000-0000-0000-000000000000"` with your real Cloudflare D1 database ID before deploying to production.
  - `migrations_dir`: `"drizzle"`
- **`ai`**: `{ "binding": "AI" }` (Cloudflare Workers AI binding)
- **`triggers.crons`**:
  - `"0 */6 * * *"` — Recent discovery across active sources
  - `"0 */2 * * *"` — Bounded article extraction & evaluation batch
  - `"0 2 * * *"` — Resumable historical backfill batch
  - `"0 6 * * *"` — Daily recommendation snapshot generation

### 2.2 Environment Variables & Secrets
| Variable | Where Used | Required? | Purpose |
|---|---|---|---|
| `ADMIN_SECRET` | `src/lib/auth/guard.ts` | Optional locally; **Recommended in production** | Protects all private API routes (`/api/feed`, `/api/articles/*`, `/api/sources/*`, `/api/collections/*`, `/api/settings/*`, `/api/pipeline/*`). Accepts `Authorization: Bearer <ADMIN_SECRET>` or an `ei_admin_session` cookie. When unset (local dev), private routes are accessible for single-user use. |

### 2.3 Other Configuration Files
- `open-next.config.ts`: OpenNext Cloudflare adapter configuration (minimal zero-cost setup without paid R2 caching).
- `drizzle.config.ts`: Drizzle Kit config pointing to `./src/db/schema.ts` and `./drizzle`.
- `jest.config.js`: Configured with `ts-jest` and `transformIgnorePatterns` to support `linkedom` ESM sub-dependencies in Jest tests.

---

## 3. How to Run the Project

### 3.1 Prerequisites
- **Node.js 22+** and **npm**
- A free **Cloudflare** account (only needed for remote preview/deployment)

### 3.2 Local Development (Next.js + Local D1)
1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Apply D1 migrations locally** (creates `.wrangler/state/v3/d1` SQLite database and FTS5 triggers):
   ```bash
   npm run db:migrate:local
   ```
3. **Start the development server**:
   ```bash
   npm run dev
   ```
4. **Explore the platform**:
   - **Daily Feed**: `http://localhost:3000/feed`
   - **Sources & Pipeline**: `http://localhost:3000/sources` (automatically seeds 15 default engineering sources on first visit; click **Sync** on any source, then **Run Extraction & Eval Batch**, then **Refresh Today's Brief** on `/feed`)
   - **Latest / Discover / Library / Reading List / Collections / Settings**: `/latest`, `/discover`, `/library`, `/reading-list`, `/collections`, `/settings`
   - **Public Curated Feed**: `http://localhost:3000/curated`

### 3.3 Local Cloudflare Worker Preview
To test the compiled OpenNext + `worker.ts` bundle locally inside Wrangler's Workers runtime:
```bash
npm run cf:build
npm run cf:preview
```

### 3.4 Running Tests, Typecheck & Lint
- **Platform unit & integration tests** (uses fast in-memory SQLite via `src/db/test-db.ts` with all Drizzle + FTS5 migrations):
  ```bash
  npx jest __tests__/platform/
  ```
- **TypeScript typecheck**:
  ```bash
  npm run typecheck
  ```
- **ESLint**:
  ```bash
  npm run lint
  ```
- **Production Next.js build**:
  ```bash
  npm run build
  ```

---

## 4. Production Deployment to Cloudflare (Free Tier)

1. **Authenticate Wrangler**:
   ```bash
   npx wrangler login
   ```
2. **Create the production D1 database**:
   ```bash
   npx wrangler d1 create engineering-intelligence-db
   ```
   Copy the returned `database_id` into `wrangler.jsonc`.
3. **Set the private access secret**:
   ```bash
   npx wrangler secret put ADMIN_SECRET
   ```
4. **Apply D1 migrations to remote**:
   ```bash
   npm run db:migrate:remote
   ```
5. **Build and deploy**:
   ```bash
   npm run cf:deploy
   ```
6. **Verify**:
   - Visit `https://<your-worker-url>/curated` (public, no auth required).
   - Visit `https://<your-worker-url>/sources` (authenticated) to verify initial source seeding and sync.
   - Monitor Cloudflare Workers & D1 free-tier usage in the Cloudflare dashboard and AI neuron usage on `/settings`.
