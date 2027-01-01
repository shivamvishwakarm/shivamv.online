import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import {
  articleEvaluations,
  articles,
  articleTechnologies,
  articleTopics,
  readingStates,
  recommendationItems,
  recommendationSets,
  sources,
  technologies,
  topics,
} from "@/src/db/schema";
import type { AppDatabase } from "@/src/db/client";

export interface ArticleSummaryDto {
  id: string;
  title: string;
  canonicalUrl: string;
  author: string | null;
  publisher: string | null;
  sourceName: string;
  sourceId: string;
  publishedAt: string | null;
  discoveredAt: string;
  description: string | null;
  wordCount: number;
  readingTime: number;
  contentType: string | null;
  difficulty: string | null;
  lifespan: string | null;
  isPublished: boolean;
  qualityScore: number | null;
  summary: string | null;
  evaluationType: string | null;
  topics: string[];
  technologies: string[];
  readingStatus: string;
  bookmarked: boolean;
  recommendationReason?: string;
  recommendationRank?: number;
  finalScore?: number;
}

const D1_MAX_IN_PARAMS = 90;

async function hydrateTags(db: AppDatabase, articleIds: string[]) {
  const topicsMap = new Map<string, string[]>();
  const techsMap = new Map<string, string[]>();

  if (articleIds.length === 0) {
    return { topicsMap, techsMap };
  }

  for (let i = 0; i < articleIds.length; i += D1_MAX_IN_PARAMS) {
    const chunk = articleIds.slice(i, i + D1_MAX_IN_PARAMS);

    const [topicRows, techRows] = await Promise.all([
      db
        .select({ articleId: articleTopics.articleId, name: topics.name })
        .from(articleTopics)
        .innerJoin(topics, eq(articleTopics.topicId, topics.id))
        .where(inArray(articleTopics.articleId, chunk)),
      db
        .select({
          articleId: articleTechnologies.articleId,
          name: technologies.name,
        })
        .from(articleTechnologies)
        .innerJoin(
          technologies,
          eq(articleTechnologies.technologyId, technologies.id)
        )
        .where(inArray(articleTechnologies.articleId, chunk)),
    ]);

    for (const r of topicRows) {
      const arr = topicsMap.get(r.articleId) ?? [];
      arr.push(r.name);
      topicsMap.set(r.articleId, arr);
    }

    for (const r of techRows) {
      const arr = techsMap.get(r.articleId) ?? [];
      arr.push(r.name);
      techsMap.set(r.articleId, arr);
    }
  }

  return { topicsMap, techsMap };
}

export async function getDailyFeed(
  db: AppDatabase,
  dateStr?: string
): Promise<{ date: string; items: ArticleSummaryDto[] }> {
  const targetDate = dateStr ?? new Date().toISOString().slice(0, 10);

  let setRow = (
    await db
      .select()
      .from(recommendationSets)
      .where(eq(recommendationSets.recommendationDate, targetDate))
      .limit(1)
  )[0];

  if (!setRow) {
    setRow = (
      await db
        .select()
        .from(recommendationSets)
        .orderBy(desc(recommendationSets.recommendationDate))
        .limit(1)
    )[0];
  }

  if (!setRow) {
    return { date: targetDate, items: [] };
  }

  const rows = await db
    .select({
      rec: recommendationItems,
      article: articles,
      sourceName: sources.name,
      evalSummary: articleEvaluations.summary,
      evalType: articleEvaluations.evaluationType,
      readingStatus: readingStates.status,
      bookmarked: readingStates.bookmarked,
    })
    .from(recommendationItems)
    .innerJoin(articles, eq(recommendationItems.articleId, articles.id))
    .innerJoin(sources, eq(articles.primarySourceId, sources.id))
    .leftJoin(
      articleEvaluations,
      eq(articleEvaluations.articleId, articles.id)
    )
    .leftJoin(readingStates, eq(readingStates.articleId, articles.id))
    .where(eq(recommendationItems.recommendationSetId, setRow.id))
    .orderBy(recommendationItems.rank)
    .limit(2);

  const ids = rows.map((r) => r.article.id);
  const { topicsMap, techsMap } = await hydrateTags(db, ids);

  return {
    date: setRow.recommendationDate,
    items: rows.map((r) => ({
      id: r.article.id,
      title: r.article.title,
      canonicalUrl: r.article.canonicalUrl,
      author: r.article.author,
      publisher: r.article.publisher,
      sourceName: r.sourceName,
      sourceId: r.article.primarySourceId,
      publishedAt: r.article.publishedAt,
      discoveredAt: r.article.discoveredAt,
      description: r.article.description,
      wordCount: r.article.wordCount,
      readingTime: r.article.readingTime,
      contentType: r.article.contentType,
      difficulty: r.article.difficulty,
      lifespan: r.article.lifespan,
      isPublished: r.article.isPublished,
      qualityScore: r.rec.qualityScore,
      summary: r.evalSummary ?? r.article.description,
      evaluationType: r.evalType ?? null,
      topics: topicsMap.get(r.article.id) ?? [],
      technologies: techsMap.get(r.article.id) ?? [],
      readingStatus: r.readingStatus ?? "unread",
      bookmarked: Boolean(r.bookmarked),
      recommendationReason: r.rec.recommendationReason,
      recommendationRank: r.rec.rank,
      finalScore: r.rec.finalScore,
    })),
  };
}

export interface ArticleFilterParams {
  q?: string;
  topic?: string;
  technology?: string;
  contentType?: string;
  difficulty?: string;
  lifespan?: string;
  status?: string;
  bookmarked?: boolean;
  sort?: "recent" | "quality" | "published";
  limit?: number;
}

export async function queryArticles(
  db: AppDatabase,
  params: ArticleFilterParams = {}
): Promise<ArticleSummaryDto[]> {
  const limit = Math.min(100, Math.max(1, params.limit ?? 40));

  const rows = await db
    .select({
      article: articles,
      sourceName: sources.name,
      qualityScore: articleEvaluations.qualityScore,
      evalSummary: articleEvaluations.summary,
      evalType: articleEvaluations.evaluationType,
      readingStatus: readingStates.status,
      bookmarked: readingStates.bookmarked,
    })
    .from(articles)
    .innerJoin(sources, eq(articles.primarySourceId, sources.id))
    .leftJoin(
      articleEvaluations,
      eq(articleEvaluations.articleId, articles.id)
    )
    .leftJoin(readingStates, eq(readingStates.articleId, articles.id))
    .where(
      and(
        eq(articles.extractionStatus, "extracted"),
        params.status === "unread"
          ? or(
              isNull(readingStates.status),
              eq(readingStates.status, "unread")
            )
          : params.status
            ? eq(readingStates.status, params.status)
            : undefined
        // params.contentType
        //   ? eq(articles.contentType, params.contentType)
        //   : undefined,
        // params.difficulty
        //   ? eq(articles.difficulty, params.difficulty)
        //   : undefined,
        // params.lifespan ? eq(articles.lifespan, params.lifespan) : undefined,
        // params.bookmarked ? eq(readingStates.bookmarked, true) : undefined
      )
    )
    .orderBy(
      params.sort === "quality"
        ? desc(articleEvaluations.qualityScore)
        : params.sort === "published"
          ? desc(articles.publishedAt)
          : desc(articles.discoveredAt)
    )
    .limit(limit * 2);

  const ids = rows.map((r) => r.article.id);
  const { topicsMap, techsMap } = await hydrateTags(db, ids);

  let results: ArticleSummaryDto[] = rows.map((r) => ({
    id: r.article.id,
    title: r.article.title,
    canonicalUrl: r.article.canonicalUrl,
    author: r.article.author,
    publisher: r.article.publisher,
    sourceName: r.sourceName,
    sourceId: r.article.primarySourceId,
    publishedAt: r.article.publishedAt,
    discoveredAt: r.article.discoveredAt,
    description: r.article.description,
    wordCount: r.article.wordCount,
    readingTime: r.article.readingTime,
    contentType: r.article.contentType,
    difficulty: r.article.difficulty,
    lifespan: r.article.lifespan,
    isPublished: r.article.isPublished,
    qualityScore: r.qualityScore ?? null,
    summary: r.evalSummary ?? r.article.description,
    evaluationType: r.evalType ?? null,
    topics: topicsMap.get(r.article.id) ?? [],
    technologies: techsMap.get(r.article.id) ?? [],
    readingStatus: r.readingStatus ?? "unread",
    bookmarked: Boolean(r.bookmarked),
  }));

  if (params.q) {
    const qLower = params.q.toLowerCase();
    results = results.filter(
      (a) =>
        a.title.toLowerCase().includes(qLower) ||
        (a.publisher ?? "").toLowerCase().includes(qLower) ||
        a.sourceName.toLowerCase().includes(qLower) ||
        (a.summary ?? "").toLowerCase().includes(qLower) ||
        a.topics.some((t) => t.toLowerCase().includes(qLower)) ||
        a.technologies.some((t) => t.toLowerCase().includes(qLower))
    );
  }

  if (params.topic) {
    const tLower = params.topic.toLowerCase();
    results = results.filter((a) =>
      a.topics.some((t) => t.toLowerCase() === tLower)
    );
  }

  if (params.technology) {
    const techLower = params.technology.toLowerCase();
    results = results.filter((a) =>
      a.technologies.some((t) => t.toLowerCase() === techLower)
    );
  }

  return results.slice(0, limit);
}

/**
 * Public-only query for the Curated Feed.
 * Strictly returns ONLY `isPublished = true` articles and NEVER accesses
 * reading_states, personal_notes, or recommendation_feedback.
 */
export async function getPublicCuratedArticles(
  db: AppDatabase,
  limit: number = 50
) {
  const rows = await db
    .select({
      id: articles.id,
      title: articles.title,
      canonicalUrl: articles.canonicalUrl,
      author: articles.author,
      publisher: articles.publisher,
      sourceName: sources.name,
      publishedAt: articles.publishedAt,
      publishedToFeedAt: articles.publishedToFeedAt,
      readingTime: articles.readingTime,
      contentType: articles.contentType,
      difficulty: articles.difficulty,
      lifespan: articles.lifespan,
      qualityScore: articleEvaluations.qualityScore,
      summary: articleEvaluations.summary,
    })
    .from(articles)
    .innerJoin(sources, eq(articles.primarySourceId, sources.id))
    .leftJoin(
      articleEvaluations,
      eq(articleEvaluations.articleId, articles.id)
    )
    .where(eq(articles.isPublished, true))
    .orderBy(desc(sql`COALESCE(${articles.publishedToFeedAt}, ${articles.publishedAt})`))
    .limit(limit);

  const ids = rows.map((r) => r.id);
  const { topicsMap, techsMap } = await hydrateTags(db, ids);

  return rows.map((r) => ({
    ...r,
    topics: topicsMap.get(r.id) ?? [],
    technologies: techsMap.get(r.id) ?? [],
  }));
}
