import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/src/db/client";
import { getDailyFeed } from "@/src/lib/queries/articles";

export async function GET(req: NextRequest) {
  const date = req.nextUrl.searchParams.get("date") ?? undefined;
  const db = await getDb();
  const feed = await getDailyFeed(db, date);
  return NextResponse.json({
    date: feed.date,
    items: feed.items.slice(0, 2),
  });
}
