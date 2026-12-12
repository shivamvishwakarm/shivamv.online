export type DiscoveryMethod =
  | "rss"
  | "atom"
  | "sitemap"
  | "sitemap_index"
  | "api"
  | "archive";

export interface DiscoveredCandidate {
  title: string;
  url: string;
  normalizedUrl: string;
  publishedAt: string | null;
  description: string | null;
}

export interface DiscoveryBatchResult {
  candidates: DiscoveredCandidate[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface SourceConfig {
  id: string;
  name: string;
  websiteUrl: string;
  category: string;
  feedUrl: string | null;
  sitemapUrl: string | null;
  archiveUrl: string | null;
  discoveryMethod: string;
}

export interface SourceAdapter {
  readonly method: DiscoveryMethod;
  discoverRecent(source: SourceConfig): Promise<DiscoveredCandidate[]>;
  discoverHistorical(
    source: SourceConfig,
    cursor: string | null,
    batchLimit: number
  ): Promise<DiscoveryBatchResult>;
}
