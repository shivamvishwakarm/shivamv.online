import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/src/db/client";
import { requirePrivateAccess } from "@/src/lib/auth/guard";
import { articles, readingStates } from "@/src/db/schema";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requirePrivateAccess(req);
  if (denied) return denied;

  const { id } = await context.params;
  const db = await getDb();

  const [exists] = await db
    .select({ id: articles.id })
    .from(articles)
    .where(eq(articles.id, id))
    .limit(1);
  if (!exists) {
    return NextResponse.json({ error: "Article not found" }, { status: 404 });
  }

  const now = new Date().toISOString();
  const [current] = await db
    .select()
    .from(readingStates)
    .where(eq(readingStates.articleId, id))
    .limit(1);

  const nextBookmarked = current ? !current.bookmarked : true;

  await db
    .insert(readingStates)
    .values({
      articleId: id,
      status: current?.status ?? "unread",
      bookmarked: nextBookmarked,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: readingStates.articleId,
      set: {
        bookmarked: nextBookmarked,
        updatedAt: now,
      },
    });

  return NextResponse.json({ bookmarked: nextBookmarked });
}
