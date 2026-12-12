import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/src/db/client";
import { requirePrivateAccess } from "@/src/lib/auth/guard";
import { articles, readingStates } from "@/src/db/schema";

const readingStateSchema = z.object({
  status: z.enum(["unread", "reading", "completed", "archived"]).optional(),
  bookmarked: z.boolean().optional(),
  personalNotes: z.string().max(10_000).nullable().optional(),
  userRating: z.number().int().min(1).max(5).nullable().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requirePrivateAccess(req);
  if (denied) return denied;

  const { id } = await context.params;
  const body = await req.json();
  const parsed = readingStateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request body", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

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

  const nextStatus = parsed.data.status ?? current?.status ?? "unread";
  const completedAt =
    nextStatus === "completed"
      ? current?.completedAt ?? now
      : parsed.data.status
        ? null
        : current?.completedAt ?? null;
  const lastReadAt =
    nextStatus === "reading" || nextStatus === "completed"
      ? now
      : current?.lastReadAt ?? null;

  await db
    .insert(readingStates)
    .values({
      articleId: id,
      status: nextStatus,
      bookmarked: parsed.data.bookmarked ?? current?.bookmarked ?? false,
      personalNotes:
        parsed.data.personalNotes !== undefined
          ? parsed.data.personalNotes
          : current?.personalNotes ?? null,
      userRating:
        parsed.data.userRating !== undefined
          ? parsed.data.userRating
          : current?.userRating ?? null,
      completedAt,
      lastReadAt,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: readingStates.articleId,
      set: {
        status: nextStatus,
        bookmarked: parsed.data.bookmarked ?? current?.bookmarked ?? false,
        personalNotes:
          parsed.data.personalNotes !== undefined
            ? parsed.data.personalNotes
            : current?.personalNotes ?? null,
        userRating:
          parsed.data.userRating !== undefined
            ? parsed.data.userRating
            : current?.userRating ?? null,
        completedAt,
        lastReadAt,
        updatedAt: now,
      },
    });

  const [updated] = await db
    .select()
    .from(readingStates)
    .where(eq(readingStates.articleId, id))
    .limit(1);

  return NextResponse.json({ readingState: updated });
}
