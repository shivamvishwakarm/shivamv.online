import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/src/db/client";
import { getDailyFeed } from "@/src/lib/queries/articles";

export async function GET(req: NextRequest) {
  try {
    const date = req.nextUrl.searchParams.get("date") ?? undefined;
    const db = await getDb();
    const feed = await getDailyFeed(db, date);

    return NextResponse.json({
      date: feed.date,
      items: feed.items.slice(0, 2),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const cause =
      err instanceof Error && "cause" in err
        ? String((err as { cause?: unknown }).cause)
        : undefined;
    return NextResponse.json({ error: message, cause }, { status: 500 });
  }
}
