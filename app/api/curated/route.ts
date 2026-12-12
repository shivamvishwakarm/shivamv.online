import { NextResponse } from "next/server";
import { getDb } from "@/src/db/client";
import { getPublicCuratedArticles } from "@/src/lib/queries/articles";

export async function GET() {
  const db = await getDb();
  const items = await getPublicCuratedArticles(db, 50);
  return NextResponse.json({ items });
}
