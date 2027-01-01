export interface CloudflareEnv {
  DB: D1Database;
  AI?: Ai;
  ASSETS: Fetcher;
  CF_ACCESS_TEAM_DOMAIN?: string;
  CF_ACCESS_AUD?: string;
  OWNER_EMAIL?: string;
}
