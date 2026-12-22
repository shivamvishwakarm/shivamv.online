# Engineering Intelligence & Reading Platform — Operations Guide

## Architecture Overview

- **Framework**: Next.js 15 (App Router) + TypeScript, deployed on **Cloudflare Workers** via `@opennextjs/cloudflare`.
- **Database**: **Cloudflare D1** (SQLite) with **Drizzle ORM** and SQLite **FTS5** (`articles_fts`).
- **AI Evaluation**: **Cloudflare Workers AI** (`@cf/meta/llama-3.1-8b-instruct-fast`), capped at 9,000 neurons/day (within the 10,000 neurons/day free tier) with automatic **deterministic heuristic fallback** when quota is exhausted or AI is unavailable.
- **Scheduling**: **Cloudflare Cron Triggers** handled in `worker.ts`:
  - `0 */6 * * *`: Recent discovery across active sources (`runRecentDiscoveryBatch`)
  - `0 */2 * * *`: Bounded extraction + evaluation (`runExtractionBatch`, `runEvaluationBatch`)
  - `0 2 * * *`: Resumable historical backfill (`backfillSourceBatch`)
  - `0 6 * * *`: Daily recommendation snapshot (`generateDailyRecommendations`)

## Local Development

1. Apply D1 migrations locally:
   ```bash
   npm run db:migrate:local
   ```
2. Run Next.js dev server:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000/feed` for the Daily Feed, `/sources` to sync sources and trigger bounded extraction/evaluation batches, and `/curated` for the Public Curated Feed.
3. Preview the Cloudflare Worker bundle locally with Wrangler:
   ```bash
   npm run cf:preview
   ```

## Database Migrations

- Edit `src/db/schema.ts`, then generate SQL migrations:
  ```bash
  npm run db:generate
  ```
- Apply locally: `npm run db:migrate:local`
- Apply to production D1: `npm run db:migrate:remote`

## Security & Privacy

- Set `ADMIN_SECRET` via `wrangler secret put ADMIN_SECRET` in production to protect all private endpoints (`/api/feed`, `/api/articles/*`, `/api/sources/*`, `/api/collections/*`, `/api/settings/*`, `/api/pipeline/*`).
- `/curated` and `/api/curated` are public and strictly return only `is_published = 1` articles without any `reading_states`, `personal_notes`, or `recommendation_feedback`.
- All outbound HTTP fetches use `safeFetchText` (`src/lib/net/safe-fetch.ts`) with SSRF protection, redirect validation, timeouts, and byte limits.

## Testing

Run the platform test suite:
```bash
npx jest __tests__/platform/
```
Run typecheck and lint:
```bash
npm run typecheck && npm run lint
```
