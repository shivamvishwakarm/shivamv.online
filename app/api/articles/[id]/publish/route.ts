import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/src/db/client";
import { requirePrivateAccess } from "@/src/lib/auth/guard";
import { articles } from "@/src/db/schema";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requirePrivateAccess(req);
  if (denied) return denied;

  const { id } = await context.params;
  const db = await getDb();
  const now = new Date().toISOString();

  const updated = await db
    .update(articles)
    .set({ isPublished: true, publishedToFeedAt: now })
    .where(eq(articles.id, id))
    .returning({ id: articles.id, isPublished: articles.isPublished });

  if (updated.length === 0) {
    return NextResponse.json({ error: "Article not found" }, { status: 404 });
  }

  return NextResponse.json(updated[0]);
}
