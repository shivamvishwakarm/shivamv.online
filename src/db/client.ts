import { drizzle as drizzleD1, type DrizzleD1Database } from "drizzle-orm/d1";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import * as schema from "./schema";

export type AppDatabase = DrizzleD1Database<typeof schema>;

/**
 * Returns a Drizzle ORM database instance bound to Cloudflare D1.
 * Accepts an explicit D1Database binding (e.g. from Worker scheduled handler),
 * or resolves it from OpenNext's Cloudflare context in Next.js Route Handlers / RSCs.
 */
export async function getDb(d1?: D1Database): Promise<AppDatabase> {
  if (d1) {
    return drizzleD1(d1, { schema });
  }
  const ctx = await getCloudflareContext({ async: true });
  const env = ctx.env as { DB?: D1Database };
  if (!env?.DB) {
    throw new Error(
      "Cloudflare D1 binding `DB` is not available in the current context."
    );
  }
  return drizzleD1(env.DB, { schema });
}
