import crypto from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { articles, discoveryCandidates, sources } from "@/src/db/schema";
import type { AppDatabase } from "@/src/db/client";
import { getSourceAdapter } from "./adapters";
import type { DiscoveredCandidate, SourceConfig } from "./types";

export interface DiscoveryRunStats {
  sourceId: string;
  sourceName: string;
  discoveredCount: number;
  insertedCount: number;
  duplicateCount: number;
  error: string | null;
}

async function storeCandidates(
  db: AppDatabase,
  sourceId: string,
  candidates: DiscoveredCandidate[]
): Promise<{ inserted: number; duplicates: number }> {
  if (candidates.length === 0) {
    return { inserted: 0, duplicates: 0 };
  }

  const now = new Date().toISOString();
  const normalizedUrls = candidates.map((c) => c.normalizedUrl);

  // Check existing candidates for this source AND already-extracted articles globally
  const existingCandidates = await db
    .select({ normalizedUrl: discoveryCandidates.normalizedUrl })
    .from(discoveryCandidates)
    .where(
      and(
        eq(discoveryCandidates.sourceId, sourceId),
        inArray(discoveryCandidates.normalizedUrl, normalizedUrls)
      )
    );

  const existingArticles = await db
    .select({ normalizedUrl: articles.normalizedUrl })
    .from(articles)
    .where(inArray(articles.normalizedUrl, normalizedUrls));

  const seenUrls = new Set<string>([
    ...existingCandidates.map((r) => r.normalizedUrl),
    ...existingArticles.map((r) => r.normalizedUrl),
  ]);

  let inserted = 0;
  let duplicates = 0;

  for (const candidate of candidates) {
    if (seenUrls.has(candidate.normalizedUrl)) {
      duplicates += 1;
      continue;
    }
    seenUrls.add(candidate.normalizedUrl);

    await db
      .insert(discoveryCandidates)
      .values({
        id: crypto.randomUUID(),
        sourceId,
        title: candidate.title,
        url: candidate.url,
        canonicalUrl: null,
        normalizedUrl: candidate.normalizedUrl,
        publishedAt: candidate.publishedAt,
        discoveredAt: now,
        description: candidate.description,
        status: "pending",
        createdAt: now,
      })
      .onConflictDoNothing();

    inserted += 1;
  }

  return { inserted, duplicates };
}

export async function discoverRecentForSource(
  db: AppDatabase,
  source: typeof sources.$inferSelect
): Promise<DiscoveryRunStats> {
  const now = new Date().toISOString();
  const config: SourceConfig = {
    id: source.id,
    name: source.name,
    websiteUrl: source.websiteUrl,
    category: source.category,
    feedUrl: source.feedUrl,
    sitemapUrl: source.sitemapUrl,
    archiveUrl: source.archiveUrl,
    discoveryMethod: source.discoveryMethod,
  };

  try {
    const adapter = getSourceAdapter(source.discoveryMethod);
    const candidates = await adapter.discoverRecent(config);
    const { inserted, duplicates } = await storeCandidates(
      db,
      source.id,
      candidates
    );

    await db
      .update(sources)
      .set({
        lastSyncedAt: now,
        lastError: null,
        totalDiscovered: sql`${sources.totalDiscovered} + ${inserted}`,
        updatedAt: now,
      })
      .where(eq(sources.id, source.id));

    return {
      sourceId: source.id,
      sourceName: source.name,
      discoveredCount: candidates.length,
      insertedCount: inserted,
      duplicateCount: duplicates,
      error: null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await db
      .update(sources)
      .set({
        lastError: message.slice(0, 500),
        updatedAt: now,
      })
      .where(eq(sources.id, source.id));

    return {
      sourceId: source.id,
      sourceName: source.name,
      discoveredCount: 0,
      insertedCount: 0,
      duplicateCount: 0,
      error: message,
    };
  }
}

export async function runRecentDiscoveryBatch(
  db: AppDatabase,
  maxSources: number = 5
): Promise<DiscoveryRunStats[]> {
  const activeSources = await db
    .select()
    .from(sources)
    .where(eq(sources.isActive, true));

  const nowMs = Date.now();
  const dueSources = activeSources
    .filter((s) => {
      if (!s.lastSyncedAt) return true;
      const elapsedMs = nowMs - Date.parse(s.lastSyncedAt);
      return elapsedMs >= s.requestFrequencyHours * 3600 * 1000;
    })
    .slice(0, maxSources);

  const results: DiscoveryRunStats[] = [];
  for (const source of dueSources) {
    results.push(await discoverRecentForSource(db, source));
  }
  return results;
}

export interface BackfillBatchStats extends DiscoveryRunStats {
  hasMore: boolean;
  nextCursor: string | null;
}

export async function backfillSourceBatch(
  db: AppDatabase,
  source: typeof sources.$inferSelect,
  batchLimit: number = 25
): Promise<BackfillBatchStats> {
  const now = new Date().toISOString();

  if (!source.historicalEnabled || source.backfillStatus === "paused") {
    return {
      sourceId: source.id,
      sourceName: source.name,
      discoveredCount: 0,
      insertedCount: 0,
      duplicateCount: 0,
      error: null,
      hasMore: source.backfillStatus !== "completed",
      nextCursor: source.backfillCursor,
    };
  }

  const config: SourceConfig = {
    id: source.id,
    name: source.name,
    websiteUrl: source.websiteUrl,
    category: source.category,
    feedUrl: source.feedUrl,
    sitemapUrl: source.sitemapUrl,
    archiveUrl: source.archiveUrl,
    discoveryMethod: source.sitemapUrl
      ? "sitemap_index"
      : source.discoveryMethod,
  };

  try {
    const adapter = getSourceAdapter(config.discoveryMethod);
    const batch = await adapter.discoverHistorical(
      config,
      source.backfillCursor,
      batchLimit
    );
    const { inserted, duplicates } = await storeCandidates(
      db,
      source.id,
      batch.candidates
    );

    const nextStatus = batch.hasMore ? "running" : "completed";

    await db
      .update(sources)
      .set({
        backfillCursor: batch.nextCursor,
        backfillStatus: nextStatus,
        lastError: null,
        totalDiscovered: sql`${sources.totalDiscovered} + ${inserted}`,
        updatedAt: now,
      })
      .where(eq(sources.id, source.id));

    return {
      sourceId: source.id,
      sourceName: source.name,
      discoveredCount: batch.candidates.length,
      insertedCount: inserted,
      duplicateCount: duplicates,
      error: null,
      hasMore: batch.hasMore,
      nextCursor: batch.nextCursor,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await db
      .update(sources)
      .set({
        lastError: message.slice(0, 500),
        updatedAt: now,
      })
      .where(eq(sources.id, source.id));

    return {
      sourceId: source.id,
      sourceName: source.name,
      discoveredCount: 0,
      insertedCount: 0,
      duplicateCount: 0,
      error: message,
      hasMore: true,
      nextCursor: source.backfillCursor,
    };
  }
}
