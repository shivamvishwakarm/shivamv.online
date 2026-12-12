export interface CloudflareEnv {
  DB: D1Database;
  AI?: Ai;
  ASSETS: Fetcher;
  ADMIN_SECRET?: string;
}
