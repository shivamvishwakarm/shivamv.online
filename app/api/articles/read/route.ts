import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/src/db/client";
import { queryArticles } from "@/src/lib/queries/articles";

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
