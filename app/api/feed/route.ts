import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/src/db/client";
import { requirePrivateAccess } from "@/src/lib/auth/guard";
import { getDailyFeed } from "@/src/lib/queries/articles";

export async function GET(req: NextRequest) {
  const denied = await requirePrivateAccess(req);
  if (denied) return denied;

  const date = req.nextUrl.searchParams.get("date") ?? undefined;
  const db = await getDb();
  const feed = await getDailyFeed(db, date);
  return NextResponse.json(feed);
}
