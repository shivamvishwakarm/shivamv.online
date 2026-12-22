import crypto from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import {
  articleEvaluations,
  articles,
  articleTechnologies,
  articleTopics,
  sources,
  technologies,
  topics,
} from "@/src/db/schema";
import type { AppDatabase } from "@/src/db/client";
import { evaluateHeuristic } from "./heuristic";
import { slugifyTag, type EvaluationOutput } from "./schema";
import {
  DAILY_NEURON_BUDGET,
  EVALUATION_PROMPT_VERSION,
  evaluateWithWorkersAi,
  getTodayAiUsage,
  recordAiUsage,
  WORKERS_AI_MODEL,
} from "./workers-ai";

export interface EvaluationBatchResult {
  processed: number;
  aiEvaluated: number;
  heuristicEvaluated: number;
  cached: number;
  failed: number;
}

async function linkTopicsAndTechnologies(
  db: AppDatabase,
  articleId: string,
  output: EvaluationOutput
) {
  for (const topicName of output.topics) {
    const slug = slugifyTag(topicName);
    if (!slug) continue;
    const existing = await db
      .select({ id: topics.id })
      .from(topics)
      .where(eq(topics.slug, slug))
      .limit(1);

    let topicId: string;
    if (existing.length > 0) {
      topicId = existing[0].id;
    } else {
      topicId = crypto.randomUUID();
      await db
        .insert(topics)
        .values({ id: topicId, name: topicName.trim(), slug })
        .onConflictDoNothing();
      const [row] = await db
        .select({ id: topics.id })
        .from(topics)
        .where(eq(topics.slug, slug))
        .limit(1);
      topicId = row.id;
    }

    await db
      .insert(articleTopics)
      .values({ articleId, topicId, confidence: 1.0 })
      .onConflictDoNothing();
  }

  for (const techName of output.technologies) {
    const slug = slugifyTag(techName);
    if (!slug) continue;
    const existing = await db
      .select({ id: technologies.id })
      .from(technologies)
      .where(eq(technologies.slug, slug))
      .limit(1);

    let techId: string;
    if (existing.length > 0) {
      techId = existing[0].id;
    } else {
      techId = crypto.randomUUID();
      await db
        .insert(technologies)
        .values({ id: techId, name: techName.trim(), slug })
        .onConflictDoNothing();
      const [row] = await db
        .select({ id: technologies.id })
        .from(technologies)
        .where(eq(technologies.slug, slug))
        .limit(1);
      techId = row.id;
    }

    await db
      .insert(articleTechnologies)
      .values({ articleId, technologyId: techId, confidence: 1.0 })
      .onConflictDoNothing();
  }
}

/**
 * Evaluates a bounded batch of extracted articles that do not yet have
 * an evaluation for their current `(contentHash, promptVersion)`.
 */
export async function runEvaluationBatch(
  db: AppDatabase,
  ai?: Ai,
  batchLimit: number = 5
): Promise<EvaluationBatchResult> {
  const candidates = await db
    .select({
      article: articles,
      sourceCredibility: sources.credibilityScore,
      sourceCategory: sources.category,
    })
    .from(articles)
    .innerJoin(sources, eq(articles.primarySourceId, sources.id))
    .leftJoin(
      articleEvaluations,
      and(
        eq(articleEvaluations.articleId, articles.id),
        eq(articleEvaluations.promptVersion, EVALUATION_PROMPT_VERSION)
      )
    )
    .where(
      and(
        eq(articles.extractionStatus, "extracted"),
        isNull(articleEvaluations.id)
      )
    )
    .limit(batchLimit);

  const stats: EvaluationBatchResult = {
    processed: 0,
    aiEvaluated: 0,
    heuristicEvaluated: 0,
    cached: 0,
    failed: 0,
  };

  for (const row of candidates) {
    stats.processed += 1;
    const { article, sourceCredibility, sourceCategory } = row;
    const contentHash = article.contentHash ?? article.id;

    // Double-check cache by (articleId, contentHash, promptVersion)
    const cached = await db
      .select({ id: articleEvaluations.id })
      .from(articleEvaluations)
      .where(
        and(
          eq(articleEvaluations.articleId, article.id),
          eq(articleEvaluations.contentHash, contentHash),
          eq(articleEvaluations.promptVersion, EVALUATION_PROMPT_VERSION)
        )
      )
      .limit(1);

    if (cached.length > 0) {
      stats.cached += 1;
      continue;
    }

    let output: EvaluationOutput;
    let qualityScore: number;
    let evaluationType: "ai" | "heuristic" = "heuristic";
    let evaluationModel = "deterministic-heuristic-v1";

    const usage = await getTodayAiUsage(db);
    const canUseAi = Boolean(ai) && usage.neuronsUsed < DAILY_NEURON_BUDGET;

    if (canUseAi && ai) {
      try {
        const aiResult = await evaluateWithWorkersAi(ai, {
          title: article.title,
          publisher: article.publisher,
          publishedAt: article.publishedAt,
          content: article.extractedContent ?? article.description ?? "",
        });
        output = aiResult.output;
        qualityScore = aiResult.qualityScore;
        evaluationType = "ai";
        evaluationModel = WORKERS_AI_MODEL;
        await recordAiUsage(db, {
          neurons: aiResult.neuronsEstimated,
          isFallback: false,
        });
        stats.aiEvaluated += 1;
      } catch {
        const fallback = evaluateHeuristic({
          title: article.title,
          description: article.description,
          content: article.extractedContent ?? "",
          wordCount: article.wordCount,
          publishedAt: article.publishedAt,
          sourceCredibility,
          sourceCategory,
        });
        output = fallback.output;
        qualityScore = fallback.qualityScore;
        await recordAiUsage(db, { neurons: 0, isFallback: true });
        stats.heuristicEvaluated += 1;
      }
    } else {
      const fallback = evaluateHeuristic({
        title: article.title,
        description: article.description,
        content: article.extractedContent ?? "",
        wordCount: article.wordCount,
        publishedAt: article.publishedAt,
        sourceCredibility,
        sourceCategory,
      });
      output = fallback.output;
      qualityScore = fallback.qualityScore;
      await recordAiUsage(db, { neurons: 0, isFallback: true });
      stats.heuristicEvaluated += 1;
    }

    const now = new Date().toISOString();
    await db
      .insert(articleEvaluations)
      .values({
        id: crypto.randomUUID(),
        articleId: article.id,
        contentHash,
        technicalDepth: output.technicalDepth,
        educationalValue: output.educationalValue,
        practicalApplicability: output.practicalApplicability,
        originality: output.originality,
        sourceCredibility: output.sourceCredibility,
        qualityScore,
        summary: output.summary,
        learningOutcomes: JSON.stringify(output.learningOutcomes),
        problemStatement: output.problemStatement,
        technicalApproach: output.technicalApproach,
        architectureOverview: output.architectureOverview || null,
        tradeOffs: output.tradeOffs || null,
        keyConcepts: JSON.stringify(output.keyConcepts),
        whyItMatters: output.whyItMatters || null,
        potentialOutdatedness: output.potentialOutdatedness || null,
        evaluationExplanation: output.evaluationExplanation,
        evaluationModel,
        promptVersion: EVALUATION_PROMPT_VERSION,
        evaluationType,
        evaluatedAt: now,
      })
      .onConflictDoNothing();

    await db
      .update(articles)
      .set({
        contentType: output.contentType,
        difficulty: output.difficulty,
        lifespan: output.lifespan,
      })
      .where(eq(articles.id, article.id));

    await linkTopicsAndTechnologies(db, article.id, output);
  }

  return stats;
}
