// Custom Cloudflare Worker entrypoint wrapping OpenNext and handling Cron Triggers.
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore - Generated at build time by @opennextjs/cloudflare
import openNextHandler from "./.open-next/worker.js";
import type { CloudflareEnv } from "./src/lib/cloudflare/env";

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
        console.log(
          JSON.stringify({
            level: "info",
            event: "cron_triggered",
            cron,
            scheduledTime: new Date(controller.scheduledTime).toISOString(),
          })
        );
        // Pipeline stages will be wired here in Milestones 1–4.
        void env;
      })()
    );
  },
};
