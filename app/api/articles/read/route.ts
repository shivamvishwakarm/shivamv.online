import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/src/db/client";
import { articles, readingStates } from "@/src/db/schema";
import { verifyCloudflareAccess } from "@/src/lib/cloudflare/access";
import { queryArticles } from "@/src/lib/queries/articles";

const toggleReadSchema = z.object({
  articleId: z.string().min(1),
  read: z.boolean(),
});

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const db = await getDb();
  const items = await queryArticles(db, {
    q: sp.get("q") ?? undefined,
    status: "completed",
    sort: "recent",
    limit: sp.get("limit") ? Number(sp.get("limit")) : 100,
  });

  return NextResponse.json({ items });
}

export async function POST(req: NextRequest) {
  const auth = await verifyCloudflareAccess(req);
  if (!auth.authenticated) {
    return NextResponse.json(
      { error: "Unauthorized. Sign in via Cloudflare Access to update read state." },
      { status: 401 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = toggleReadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request payload.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { articleId, read } = parsed.data;
  const db = await getDb();

  const existingArticle = await db
    .select({ id: articles.id })
    .from(articles)
    .where(eq(articles.id, articleId))
    .limit(1);

  if (existingArticle.length === 0) {
    return NextResponse.json({ error: "Article not found." }, { status: 404 });
  }

  const now = new Date().toISOString();
  const nextStatus = read ? "completed" : "unread";

  await db
    .insert(readingStates)
    .values({
      articleId,
      status: nextStatus,
      completedAt: read ? now : null,
      lastReadAt: read ? now : null,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: readingStates.articleId,
      set: {
        status: nextStatus,
        completedAt: read ? now : null,
        ...(read ? { lastReadAt: now } : {}),
        updatedAt: now,
      },
    });

  return NextResponse.json({
    articleId,
    readingStatus: nextStatus,
  });
}
