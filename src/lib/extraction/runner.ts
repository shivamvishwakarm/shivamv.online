import crypto from "node:crypto";
import { eq, or, sql } from "drizzle-orm";
import {
  articles,
  articleSources,
  discoveryCandidates,
  sources,
} from "@/src/db/schema";
import type { AppDatabase } from "@/src/db/client";
import { safeFetchText } from "../net/safe-fetch";
import { extractArticleFromHtml } from "./extractor";

export interface ExtractionBatchResult {
  processed: number;
  extracted: number;
  duplicates: number;
  rejected: number;
  failed: number;
}

const MIN_WORD_COUNT = 50;

/**
 * Processes a bounded batch of pending discovery candidates:
 * fetches HTML, extracts metadata & readable text, deduplicates by normalizedUrl
 * and contentHash, and persists articles + source attributions.
 */
export async function runExtractionBatch(
  db: AppDatabase,
  batchLimit: number = 5
): Promise<ExtractionBatchResult> {
  const pending = await db
    .select()
    .from(discoveryCandidates)
    .where(eq(discoveryCandidates.status, "pending"))
    .limit(batchLimit);

  const stats: ExtractionBatchResult = {
    processed: 0,
    extracted: 0,
    duplicates: 0,
    rejected: 0,
    failed: 0,
  };

  for (const candidate of pending) {
    stats.processed += 1;
    const now = new Date().toISOString();

    try {
      const res = await safeFetchText(candidate.url, {
        maxBytes: 1024 * 1024,
        timeoutMs: 10_000,
      });

      const ct = res.contentType.toLowerCase();
      if (
        ct &&
        !ct.includes("text/html") &&
        !ct.includes("application/xhtml+xml")
      ) {
        await db
          .update(discoveryCandidates)
          .set({
            status: "rejected",
            failureReason: `Unsupported content-type: ${ct}`,
          })
          .where(eq(discoveryCandidates.id, candidate.id));
        stats.rejected += 1;
        continue;
      }

      const data = await extractArticleFromHtml(res.body, res.url);

      if (data.wordCount < MIN_WORD_COUNT) {
        await db
          .update(discoveryCandidates)
          .set({
            status: "rejected",
            failureReason: `Insufficient content (${data.wordCount} words)`,
          })
          .where(eq(discoveryCandidates.id, candidate.id));
        stats.rejected += 1;
        continue;
      }

      // Deduplicate by normalizedUrl OR contentHash
      const existing = await db
        .select({ id: articles.id })
        .from(articles)
        .where(
          or(
            eq(articles.normalizedUrl, data.normalizedUrl),
            eq(articles.contentHash, data.contentHash)
          )
        )
        .limit(1);

      if (existing.length > 0) {
        await db
          .insert(articleSources)
          .values({
            articleId: existing[0].id,
            sourceId: candidate.sourceId,
            sourceUrl: candidate.url,
            discoveredAt: candidate.discoveredAt,
          })
          .onConflictDoNothing();

        await db
          .update(discoveryCandidates)
          .set({
            status: "duplicate",
            canonicalUrl: data.canonicalUrl,
          })
          .where(eq(discoveryCandidates.id, candidate.id));
        stats.duplicates += 1;
        continue;
      }

      const [srcRow] = await db
        .select({ name: sources.name })
        .from(sources)
        .where(eq(sources.id, candidate.sourceId))
        .limit(1);

      const articleId = crypto.randomUUID();
      await db.insert(articles).values({
        id: articleId,
        primarySourceId: candidate.sourceId,
        title: data.title || candidate.title,
        canonicalUrl: data.canonicalUrl,
        normalizedUrl: data.normalizedUrl,
        author: data.author,
        publisher: data.publisher ?? srcRow?.name ?? null,
        description: data.description ?? candidate.description,
        publishedAt: data.publishedAt ?? candidate.publishedAt,
        updatedAtSource: data.updatedAtSource,
        discoveredAt: candidate.discoveredAt,
        extractedContent: data.content,
        contentHash: data.contentHash,
        wordCount: data.wordCount,
        readingTime: data.readingTime,
        featuredImageUrl: data.featuredImageUrl,
        extractionStatus: "extracted",
        isPublished: false,
        createdAt: now,
      });

      await db
        .insert(articleSources)
        .values({
          articleId,
          sourceId: candidate.sourceId,
          sourceUrl: candidate.url,
          discoveredAt: candidate.discoveredAt,
        })
        .onConflictDoNothing();

      await db
        .update(discoveryCandidates)
        .set({
          status: "extracted",
          canonicalUrl: data.canonicalUrl,
        })
        .where(eq(discoveryCandidates.id, candidate.id));

      await db
        .update(sources)
        .set({
          totalAccepted: sql`${sources.totalAccepted} + 1`,
          updatedAt: now,
        })
        .where(eq(sources.id, candidate.sourceId));

      stats.extracted += 1;
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      await db
        .update(discoveryCandidates)
        .set({
          status: "failed",
          failureReason: reason.slice(0, 500),
        })
        .where(eq(discoveryCandidates.id, candidate.id));
      stats.failed += 1;
    }
  }

  return stats;
}
