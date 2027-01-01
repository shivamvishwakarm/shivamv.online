// Custom Cloudflare Worker entrypoint wrapping OpenNext and handling Cron Triggers.
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore - Generated at build time by @opennextjs/cloudflare
import openNextHandler from "./.open-next/worker.js";
import type { CloudflareEnv } from "./src/lib/cloudflare/env";
import { getDb } from "./src/db/client";
import { seedDefaultSources } from "./src/lib/sources/registry";
import {
  backfillSourceBatch,
  runRecentDiscoveryBatch,
} from "./src/lib/discovery/runner";
import { runExtractionBatch } from "./src/lib/extraction/runner";
import { runEvaluationBatch } from "./src/lib/evaluation/runner";
import { generateDailyRecommendations } from "./src/lib/recommendations/generator";
import { and, eq, ne } from "drizzle-orm";
import { sources } from "./src/db/schema";

export default {
  async fetch(
    request: Request,
    env: CloudflareEnv,
    ctx: ExecutionContext
  ): Promise<Response> {
    return openNextHandler.fetch(request, env, ctx);
  },

  async scheduled(
    controller: ScheduledController,
    env: CloudflareEnv,
    ctx: ExecutionContext
  ): Promise<void> {
    const cron = controller.cron;
    ctx.waitUntil(
      (async () => {
        const db = await getDb(env.DB);
        console.log(
          JSON.stringify({
            level: "info",
            event: "cron_started",
            cron,
            scheduledTime: new Date(controller.scheduledTime).toISOString(),
          })
        );

        try {
          // runs every 6 hours means 4 time a day.
          if (cron === "0 */6 * * *") { 
            await seedDefaultSources(db);
            const discovery = await runRecentDiscoveryBatch(db, 5);
            console.log(
              JSON.stringify({
                level: "info",
                event: "recent_discovery_complete",
                sourcesProcessed: discovery.length,
              })
            );
            // runs every 2 hours means 12 times a day
          } else if (cron === "0 */2 * * *") {
            const extraction = await runExtractionBatch(db, 5);
            const evaluation = await runEvaluationBatch(db, env.AI, 5);
            console.log(
              JSON.stringify({
                level: "info",
                event: "processing_complete",
                extraction,
                evaluation,
              })
            );
            // runs every day at 2:00 AM
          } else if (cron === "0 2 * * *") {
            const histSources = await db
              .select()
              .from(sources)
              .where(
                and(
                  eq(sources.isActive, true),
                  eq(sources.historicalEnabled, true),
                  ne(sources.backfillStatus, "completed"),
                  ne(sources.backfillStatus, "paused")
                )
              )
              .limit(2);
            for (const src of histSources) {
              await backfillSourceBatch(db, src, 20);
            }

            // runs every day 6:00 AM
          } else if (cron === "0 6 * * *") {
            const rec = await generateDailyRecommendations(db);
            console.log(
              JSON.stringify({
                level: "info",
                event: "recommendations_generated",
                ...rec,
              })
            );
          }
        } catch (err) {
          console.error(
            JSON.stringify({
              level: "error",
              event: "cron_failed",
              cron,
              error: err instanceof Error ? err.message : String(err),
            })
          );
        }
      })()
    );
  },
};
