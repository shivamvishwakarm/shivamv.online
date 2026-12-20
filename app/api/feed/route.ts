import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/src/db/client";
import { getDailyFeed } from "@/src/lib/queries/articles";
import { seedDefaultSources } from "@/src/lib/sources/registry";
import { runRecentDiscoveryBatch } from "@/src/lib/discovery/runner";
import { runExtractionBatch } from "@/src/lib/extraction/runner";
import { runEvaluationBatch } from "@/src/lib/evaluation/runner";
import { generateDailyRecommendations } from "@/src/lib/recommendations/generator";

export async function GET(req: NextRequest) {
  const date = req.nextUrl.searchParams.get("date") ?? undefined;
  const db = await getDb();
  let feed = await getDailyFeed(db, date);

  // Auto-bootstrap when D1 has no recommendations yet (e.g. right after first deploy)
  if (feed.items.length === 0) {
    let ai: Ai | undefined;
    try {
      const ctx = await getCloudflareContext({ async: true });
      ai = (ctx.env as { AI?: Ai })?.AI;
    } catch {
      ai = undefined;
    }

    await seedDefaultSources(db);
    await runRecentDiscoveryBatch(db, 2);
    await runExtractionBatch(db, 3);
    await runEvaluationBatch(db, ai, 3);
    await generateDailyRecommendations(db, { dateStr: date, force: true });
    feed = await getDailyFeed(db, date);
  }

  return NextResponse.json({
    date: feed.date,
    items: feed.items.slice(0, 2),
  });
}
