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
  let stage = "init";
  try {
    const date = req.nextUrl.searchParams.get("date") ?? undefined;
    stage = "getDb";
    const db = await getDb();

    stage = "getDailyFeed";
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

      stage = "seedDefaultSources";
      await seedDefaultSources(db);

      stage = "runRecentDiscoveryBatch";
      await runRecentDiscoveryBatch(db, 1);

      stage = "runExtractionBatch";
      await runExtractionBatch(db, 2);

      stage = "runEvaluationBatch";
      await runEvaluationBatch(db, ai, 2);

      stage = "generateDailyRecommendations";
      await generateDailyRecommendations(db, { dateStr: date, force: true });

      stage = "getDailyFeedAfterBootstrap";
      feed = await getDailyFeed(db, date);
    }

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
    console.error(
      JSON.stringify({
        level: "error",
        event: "api_feed_failed",
        stage,
        error: message,
        cause,
      })
    );
    return NextResponse.json(
      { error: message, stage, cause },
      { status: 500 }
    );
  }
}
