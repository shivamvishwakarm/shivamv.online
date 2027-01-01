import crypto from "node:crypto";
import { desc, eq } from "drizzle-orm";
import {
  articleEvaluations,
  articles,
  articleTechnologies,
  articleTopics,
  readingStates,
  recommendationFeedback,
  recommendationItems,
  recommendationSets,
  sources,
  technologies,
  technologyPreferences,
  topicPreferences,
  topics,
} from "@/src/db/schema";
import type { AppDatabase } from "@/src/db/client";
import { ensureInterestProfile } from "./profile";
import {
  selectDiverseRecommendations,
  type CandidateForScoring,
  type ScoringContext,
} from "./scoring";

export const RECOMMENDATION_VERSION = "v1.0.0";

export async function generateDailyRecommendations(
  db: AppDatabase,
  options: { dateStr?: string; force?: boolean } = {}
) {
  const dateStr = options.dateStr ?? new Date().toISOString().slice(0, 10);

  if (!options.force) {
    const existing = await db
      .select()
      .from(recommendationSets)
      .where(eq(recommendationSets.recommendationDate, dateStr))
      .limit(1);
    if (existing.length > 0) {
      const items = await db
        .select()
        .from(recommendationItems)
        .where(eq(recommendationItems.recommendationSetId, existing[0].id));
      return { setId: existing[0].id, count: items.length, cached: true };
    }
  } else {
    await db
      .delete(recommendationSets)
      .where(eq(recommendationSets.recommendationDate, dateStr));
  }

  const profile = await ensureInterestProfile(db);

  // My topic preference like: distributed system
  const topicPrefRows = await db
    .select({
      name: topics.name,
      score: topicPreferences.preferenceScore,
    })
    .from(topicPreferences)
    .innerJoin(topics, eq(topicPreferences.topicId, topics.id));

    // My tech preference like: React,Rust
  const techPrefRows = await db
    .select({
      name: technologies.name,
      score: technologyPreferences.preferenceScore,
    })
    .from(technologyPreferences)
    .innerJoin(
      technologies,
      eq(technologyPreferences.technologyId, technologies.id)
    );

  const ctx: ScoringContext = {
    topicScores: new Map(
      topicPrefRows.map((r) => [r.name.toLowerCase(), r.score])
    ),
    techScores: new Map(
      techPrefRows.map((r) => [r.name.toLowerCase(), r.score])
    ),
    learningGoals: JSON.parse(profile.currentLearningGoals) as string[],
    preferredDifficulty: profile.preferredDifficulty,
    nowMs: Date.now(),
  };

  // Fetch evaluated articles (bounded to top 150 by qualityScore to respect D1 free tier)
  const evalRows = await db
    .select({
      article: articles,
      sourceName: sources.name,
      evaluation: articleEvaluations,
      readingStatus: readingStates.status,
      bookmarked: readingStates.bookmarked,
    })
    .from(articles)
    .innerJoin(sources, eq(articles.primarySourceId, sources.id))
    .innerJoin(
      articleEvaluations,
      eq(articleEvaluations.articleId, articles.id)
    )
    .leftJoin(readingStates, eq(readingStates.articleId, articles.id))
    .orderBy(desc(articleEvaluations.qualityScore))
    .limit(150);

  const allTopicLinks = await db
    .select({ articleId: articleTopics.articleId, name: topics.name })
    .from(articleTopics)
    .innerJoin(topics, eq(articleTopics.topicId, topics.id));

  const allTechLinks = await db
    .select({
      articleId: articleTechnologies.articleId,
      name: technologies.name,
    })
    .from(articleTechnologies)
    .innerJoin(
      technologies,
      eq(articleTechnologies.technologyId, technologies.id)
    );

  const allFeedback = await db.select().from(recommendationFeedback);

  const topicsByArticle = new Map<string, string[]>();
  for (const row of allTopicLinks) {
    const arr = topicsByArticle.get(row.articleId) ?? [];
    arr.push(row.name);
    topicsByArticle.set(row.articleId, arr);
  }

  const techsByArticle = new Map<string, string[]>();
  for (const row of allTechLinks) {
    const arr = techsByArticle.get(row.articleId) ?? [];
    arr.push(row.name);
    techsByArticle.set(row.articleId, arr);
  }

  const feedbackByArticle = new Map<string, string[]>();
  for (const row of allFeedback) {
    const arr = feedbackByArticle.get(row.articleId) ?? [];
    arr.push(row.feedbackType);
    feedbackByArticle.set(row.articleId, arr);
  }

  const candidates: CandidateForScoring[] = evalRows.map((row) => ({
    articleId: row.article.id,
    sourceId: row.article.primarySourceId,
    sourceName: row.sourceName,
    title: row.article.title,
    publishedAt: row.article.publishedAt,
    discoveredAt: row.article.discoveredAt,
    contentType: row.article.contentType,
    difficulty: row.article.difficulty,
    lifespan: row.article.lifespan,
    qualityScore: row.evaluation.qualityScore,
    summary: row.evaluation.summary,
    topics: topicsByArticle.get(row.article.id) ?? [],
    technologies: techsByArticle.get(row.article.id) ?? [],
    feedbackTypes: feedbackByArticle.get(row.article.id) ?? [],
    readingStatus: row.readingStatus ?? null,
    bookmarked: Boolean(row.bookmarked),
  }));

  const selected = selectDiverseRecommendations(candidates, ctx, {
    targetCount: 2,
    maxPerSource: 2,
    minQualityScore: 45,
  });

  const now = new Date().toISOString();
  const setId = crypto.randomUUID();

  await db.insert(recommendationSets).values({
    id: setId,
    recommendationDate: dateStr,
    generatedAt: now,
    generationVersion: RECOMMENDATION_VERSION,
  });

  for (let i = 0; i < selected.length; i += 1) {
    const item = selected[i];
    await db.insert(recommendationItems).values({
      id: crypto.randomUUID(),
      recommendationSetId: setId,
      articleId: item.candidate.articleId,
      rank: i + 1,
      qualityScore: item.qualityScore,
      relevanceScore: item.relevanceScore,
      freshnessScore: item.freshnessScore,
      diversityScore: item.diversityScore,
      finalScore: item.finalScore,
      recommendationReason: item.reason,
    });
  }

  return { setId, count: selected.length, cached: false };
}
