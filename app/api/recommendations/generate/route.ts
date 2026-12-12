import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/src/db/client";
import { requirePrivateAccess } from "@/src/lib/auth/guard";
import { generateDailyRecommendations } from "@/src/lib/recommendations/generator";

export async function POST(req: NextRequest) {
  const denied = await requirePrivateAccess(req);
  if (denied) return denied;

  const db = await getDb();
  const force = req.nextUrl.searchParams.get("force") === "true";
  const result = await generateDailyRecommendations(db, { force });
  return NextResponse.json(result);
}
