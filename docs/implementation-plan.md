# Engineering Intelligence & Reading Platform — Implementation Plan

## 1. Repository Assessment & Baseline

- **Existing Stack**: Next.js `15.4.8` (App Router), React `19.1.0`, TypeScript `5`, Tailwind CSS `v4`, Jest `30.3.0` + Testing Library, ESLint `9`.
- **Existing Routes**: `/` (portfolio home), `/blog`, `/bookshelf`, `/connect`, `/llms.txt`, `/md`, `/api/contact`, `/api/og`.
- **Baseline Checks**:
  - `npx tsc --noEmit`: passes with 0 errors.
  - `npm run lint`: passes with 0 errors (3 pre-existing warnings in unrelated portfolio files).
  - `npx jest`: 2 pre-existing failing suites (`__tests__/bookshelf/page.test.tsx`, `__tests__/qr-connect/connect-page.test.tsx`) in unrelated portfolio components; documented and left untouched per Section 26.D.
- **Route Integration Strategy**:
  - Preserve all existing portfolio routes untouched.
  - Mount the Engineering Intelligence & Reading Platform under dedicated routes: `/feed` (Daily Feed), `/latest`, `/discover`, `/articles/[id]`, `/reading-list`, `/library`, `/collections`, `/sources`, `/settings`, and `/curated` (Public Curated Feed), plus `/api/*` endpoints.

## 2. Cloudflare Free-Tier Feasibility & Architectural Risks

| Resource | Free-Tier Limit | Mitigation Strategy |
|---|---|---|
| **Cloudflare Workers** | 100k req/day, 10 ms CPU/invocation, 50 subrequests/req, 128 MB RAM | Bounded batch sizes (e.g., 3–5 articles per extraction/evaluation run), streaming/lightweight HTML parsing, `waitUntil` / cron-driven incremental processing. |
| **Cloudflare D1** | 5M rows read/day, 100k rows written/day, 500 MB/DB | Proper indexes, SQLite FTS5 virtual table for search, D1-backed `pipeline_jobs` with transactional claiming and lock recovery. |
| **Cloudflare Workers AI** | 10,000 Neurons/day | Concise prompts, structured JSON output, content-hash evaluation caching, daily usage tracking table, automatic deterministic heuristic fallback when quota is reached or binding is unavailable. |

### Key Architectural Risks & Mitigations
1. **CPU / Subrequest limits on Workers Free during extraction**: HTML parsing with heavy DOM libraries (JSDOM) can be CPU-intensive. We will use `linkedom` / `cheerio` + `@mozilla/readability` (or lightweight DOM adapter) with strict payload size caps (e.g., 512 KB HTML max) and bounded batches.
2. **OpenNext + Cron Triggers**: `@opennextjs/cloudflare` generates `.open-next/worker.js` for `fetch`. We will create a custom `worker.ts` entrypoint wrapping OpenNext's `fetch` handler and exporting `scheduled` for Cloudflare Cron Triggers.
3. **SSRF & Malicious HTML**: All outbound fetches validate URLs (HTTP/HTTPS only, reject private/loopback/link-local IPs) and extracted HTML/text is sanitized before storage/rendering.
4. **Private vs. Public Data Isolation**: Private endpoints and pages require session/admin token authentication when `ADMIN_SECRET` is configured; `/curated` and `/api/curated` strictly query only `is_published = 1` articles and never join `reading_states`, `personal_notes`, or `recommendation_feedback`.

---

## 3. Milestone Breakdown

### Milestone 0: Repository and Infrastructure Foundation
1. Install `@opennextjs/cloudflare`, `wrangler`, `drizzle-orm`, `drizzle-kit`, `zod`, and testing helpers (`better-sqlite3` for local/unit DB tests if needed).
2. Configure `wrangler.jsonc`, `open-next.config.ts`, `worker.ts` (fetch + scheduled stub), and `drizzle.config.ts`.
3. Design and implement the complete D1 Drizzle schema (`src/db/schema.ts`) and initial SQL migration (`drizzle/0000_initial.sql`) including FTS5 search table.
4. Add DB client helper (`src/db/client.ts`) supporting Cloudflare D1 binding and local SQLite/D1 dev.
5. Verify `tsc`, `lint`, `jest`, and local Drizzle migration execution.

### Milestone 1: Source Management and Discovery
1. Implement SSRF-safe HTTP fetcher with timeouts and rate-limit awareness.
2. Implement URL normalization and canonicalization (`src/lib/discovery/url.ts`).
3. Implement source adapter interface and parsers: RSS, Atom, XML Sitemap, Sitemap Index, HTML Archive (`fast-xml-parser`, `cheerio`).
4. Implement Source Registry CRUD + seed default 15 engineering sources.
5. Implement Recent Discovery and Resumable Historical Backfill with D1 `pipeline_jobs` locking, retries, and checkpoints.
6. Add comprehensive unit and integration tests for discovery, malformed XML, deduplication, and job lock recovery.

### Milestone 2: Article Extraction
1. Implement metadata extraction (OpenGraph, JSON-LD, meta tags, canonical link).
2. Implement main content extraction (Readability + Cheerio), word count, reading time, and SHA-256 content fingerprinting.
3. Implement extraction pipeline stage updating `discovery_candidates` -> `articles` + `article_sources` deduplication.
4. Add tests for valid HTML, missing metadata, malformed HTML, empty content, and multi-source deduplication.

### Milestone 3: Evaluation Engine
1. Implement Zod schema for structured evaluation output (5 quality scores, content type, difficulty, lifespan, topics, technologies, summary, trade-offs, learning outcomes).
2. Implement Cloudflare Workers AI client with daily neuron/quota tracking and caching by `(content_hash, prompt_version)`.
3. Implement deterministic rule-based heuristic fallback when AI is unavailable or quota is exhausted.
4. Implement evaluation pipeline stage storing `article_evaluations`, `topics`, `technologies`, and FTS5 index updates.
5. Add tests for valid AI JSON, malformed responses, quota exhaustion, caching, and deterministic fallback.

### Milestone 4: Recommendation Engine & Feedback
1. Implement generic quality score formula and personal relevance score formula.
2. Implement temporal usefulness and source/topic diversity constraints (max 2–3 per source/day, evergreen historical inclusion).
3. Implement daily recommendation snapshot generation (`recommendation_sets`, `recommendation_items`) with human-readable explanations.
4. Implement feedback processing (`more_like_this`, `less_like_this`, `not_relevant`, `already_familiar`, `too_basic`, `too_advanced`, `outdated`, `interesting_later`) updating topic/technology preferences.
5. Add tests for scoring, diversity, historical eligibility, feedback updates, and insufficient candidates.

### Milestone 5: Reading Platform UI & APIs
1. Implement all REST API routes with Zod validation and auth guard for private routes.
2. Implement editorial UI layout and navigation (`/feed`, `/latest`, `/discover`, `/articles/[id]`, `/reading-list`, `/library`, `/collections`, `/sources`, `/settings`).
3. Implement search (FTS5 + filters + sorting), reading status management, private notes, collections, and interest profile settings.
4. Add API and UI tests.

### Milestone 6: Public Curated Feed, CI/CD & Polish
1. Implement `/curated` public page and `/api/curated` endpoint + publish/unpublish controls.
2. Verify strict isolation of private notes, reading history, and feedback.
3. Add GitHub Actions CI/CD workflow (`.github/workflows/ci.yml`) for typecheck, lint, test, and Cloudflare build.
4. Update `README.md` and `docs/operations.md` covering local dev, migrations, cron triggers, and deployment.
