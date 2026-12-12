import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/src/db/client";
import { requirePrivateAccess } from "@/src/lib/auth/guard";
import { articles } from "@/src/db/schema";
import {
  feedbackSchema,
  recordFeedback,
} from "@/src/lib/recommendations/feedback";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requirePrivateAccess(req);
  if (denied) return denied;

  const { id } = await context.params;
  const body = await req.json();
  const parsed = feedbackSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid feedbackType", details: parsed.error.flatten() },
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

  const result = await recordFeedback(db, id, parsed.data.feedbackType);
  return NextResponse.json(result);
}
