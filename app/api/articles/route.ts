import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/src/db/client";
import { requirePrivateAccess } from "@/src/lib/auth/guard";
import { queryArticles } from "@/src/lib/queries/articles";

export async function GET(req: NextRequest) {
  const denied = await requirePrivateAccess(req);
  if (denied) return denied;

  const sp = req.nextUrl.searchParams;
  const sortRaw = sp.get("sort");
  const sort =
    sortRaw === "quality" || sortRaw === "published" || sortRaw === "recent"
      ? sortRaw
      : "recent";

  const db = await getDb();
  const items = await queryArticles(db, {
    q: sp.get("q") ?? undefined,
    topic: sp.get("topic") ?? undefined,
    technology: sp.get("technology") ?? undefined,
    contentType: sp.get("contentType") ?? undefined,
    difficulty: sp.get("difficulty") ?? undefined,
    lifespan: sp.get("lifespan") ?? undefined,
    status: sp.get("status") ?? undefined,
    bookmarked: sp.get("bookmarked") === "true",
    sort,
    limit: sp.get("limit") ? Number(sp.get("limit")) : 40,
  });

  return NextResponse.json({ items });
}
