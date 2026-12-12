import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/src/db/client";
import { requirePrivateAccess } from "@/src/lib/auth/guard";
import {
  articleEvaluations,
  articles,
  articleSources,
  articleTechnologies,
  articleTopics,
  readingStates,
  sources,
  technologies,
  topics,
} from "@/src/db/schema";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requirePrivateAccess(req);
  if (denied) return denied;

  const { id } = await context.params;
  const db = await getDb();

  const [article] = await db
    .select()
    .from(articles)
    .where(eq(articles.id, id))
    .limit(1);

  if (!article) {
    return NextResponse.json({ error: "Article not found" }, { status: 404 });
  }

  const [evaluation] = await db
    .select()
    .from(articleEvaluations)
    .where(eq(articleEvaluations.articleId, id))
    .limit(1);

  const [readingState] = await db
    .select()
    .from(readingStates)
    .where(eq(readingStates.articleId, id))
    .limit(1);

  const topicRows = await db
    .select({ name: topics.name })
    .from(articleTopics)
    .innerJoin(topics, eq(articleTopics.topicId, topics.id))
    .where(eq(articleTopics.articleId, id));

  const techRows = await db
    .select({ name: technologies.name })
    .from(articleTechnologies)
    .innerJoin(
      technologies,
      eq(articleTechnologies.technologyId, technologies.id)
    )
    .where(eq(articleTechnologies.articleId, id));

  const sourceAttributions = await db
    .select({
      sourceId: sources.id,
      sourceName: sources.name,
      sourceUrl: articleSources.sourceUrl,
      discoveredAt: articleSources.discoveredAt,
    })
    .from(articleSources)
    .innerJoin(sources, eq(articleSources.sourceId, sources.id))
    .where(eq(articleSources.articleId, id));

  return NextResponse.json({
    article,
    evaluation: evaluation ?? null,
    readingState: readingState ?? {
      articleId: id,
      status: "unread",
      bookmarked: false,
      personalNotes: null,
      userRating: null,
      completedAt: null,
      lastReadAt: null,
    },
    topics: topicRows.map((t) => t.name),
    technologies: techRows.map((t) => t.name),
    sources: sourceAttributions,
  });
}
