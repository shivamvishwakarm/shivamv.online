import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { sources } from "@/src/db/schema";
import type { AppDatabase } from "@/src/db/client";
import { assertSafePublicUrl } from "../net/safe-fetch";

export const createSourceSchema = z.object({
  name: z.string().min(2).max(120),
  websiteUrl: z.string().url(),
  description: z.string().max(500).optional().nullable(),
  sourceType: z
    .enum(["engineering_blog", "research", "newsletter", "docs", "aggregator"])
    .default("engineering_blog"),
  category: z.string().min(2).max(80),
  feedUrl: z.string().url().optional().nullable(),
  sitemapUrl: z.string().url().optional().nullable(),
  archiveUrl: z.string().url().optional().nullable(),
  discoveryMethod: z
    .enum(["rss", "atom", "sitemap", "sitemap_index", "api", "archive"])
    .default("rss"),
  isActive: z.boolean().default(true),
  historicalEnabled: z.boolean().default(true),
  requestFrequencyHours: z.number().int().min(1).max(168).default(6),
  credibilityScore: z.number().int().min(1).max(5).default(4),
});

export const updateSourceSchema = createSourceSchema.partial();

export type CreateSourceInput = z.infer<typeof createSourceSchema>;
export type UpdateSourceInput = z.infer<typeof updateSourceSchema>;

export const DEFAULT_SOURCES: CreateSourceInput[] = [
  {
    name: "Cloudflare Engineering",
    websiteUrl: "https://blog.cloudflare.com",
    description: "Systems, networking, edge computing, and Workers internals.",
    sourceType: "engineering_blog",
    category: "Infrastructure",
    feedUrl: "https://blog.cloudflare.com/rss/",
    sitemapUrl: "https://blog.cloudflare.com/sitemap-posts.xml",
    archiveUrl: "https://blog.cloudflare.com/",
    discoveryMethod: "rss",
    isActive: true,
    historicalEnabled: true,
    requestFrequencyHours: 6,
    credibilityScore: 5,
  },
  {
    name: "Netflix TechBlog",
    websiteUrl: "https://netflixtechblog.com",
    description: "Distributed systems, streaming, observability, and scale.",
    sourceType: "engineering_blog",
    category: "Engineering",
    feedUrl: "https://netflixtechblog.com/feed",
    sitemapUrl: null,
    archiveUrl: "https://netflixtechblog.com/",
    discoveryMethod: "rss",
    isActive: true,
    historicalEnabled: true,
    requestFrequencyHours: 6,
    credibilityScore: 5,
  },
  {
    name: "Uber Engineering",
    websiteUrl: "https://www.uber.com/blog/engineering/",
    description: "Large-scale backend architecture, storage, and real-time systems.",
    sourceType: "engineering_blog",
    category: "Engineering",
    feedUrl: "https://www.uber.com/blog/engineering/rss/",
    sitemapUrl: null,
    archiveUrl: "https://www.uber.com/blog/engineering/",
    discoveryMethod: "rss",
    isActive: true,
    historicalEnabled: true,
    requestFrequencyHours: 6,
    credibilityScore: 5,
  },
  {
    name: "Stripe Engineering",
    websiteUrl: "https://stripe.com/blog/engineering",
    description: "Payments infrastructure, reliability, API design, and Ruby/Sorbet.",
    sourceType: "engineering_blog",
    category: "Payments",
    feedUrl: "https://stripe.com/blog/feed.rss",
    sitemapUrl: null,
    archiveUrl: "https://stripe.com/blog/engineering",
    discoveryMethod: "rss",
    isActive: true,
    historicalEnabled: true,
    requestFrequencyHours: 6,
    credibilityScore: 5,
  },
  {
    name: "Discord Engineering",
    websiteUrl: "https://discord.com/category/engineering",
    description: "Real-time messaging, Rust/Elixir systems, and database scaling.",
    sourceType: "engineering_blog",
    category: "Backend",
    feedUrl: "https://discord.com/blog/rss.xml",
    sitemapUrl: null,
    archiveUrl: "https://discord.com/category/engineering",
    discoveryMethod: "rss",
    isActive: true,
    historicalEnabled: true,
    requestFrequencyHours: 6,
    credibilityScore: 5,
  },
  {
    name: "Dropbox Engineering",
    websiteUrl: "https://dropbox.tech",
    description: "Storage systems, sync engines, and infrastructure engineering.",
    sourceType: "engineering_blog",
    category: "Infrastructure",
    feedUrl: "https://dropbox.tech/feed",
    sitemapUrl: null,
    archiveUrl: "https://dropbox.tech/",
    discoveryMethod: "rss",
    isActive: true,
    historicalEnabled: true,
    requestFrequencyHours: 6,
    credibilityScore: 5,
  },
  {
    name: "AWS Architecture Blog",
    websiteUrl: "https://aws.amazon.com/blogs/architecture/",
    description: "Cloud architecture patterns, resilience, and distributed systems.",
    sourceType: "engineering_blog",
    category: "Cloud",
    feedUrl: "https://aws.amazon.com/blogs/architecture/feed/",
    sitemapUrl: null,
    archiveUrl: "https://aws.amazon.com/blogs/architecture/",
    discoveryMethod: "rss",
    isActive: true,
    historicalEnabled: true,
    requestFrequencyHours: 6,
    credibilityScore: 4,
  },
  {
    name: "Confluent Blog",
    websiteUrl: "https://www.confluent.io/blog/",
    description: "Event-driven architecture, Apache Kafka, and stream processing.",
    sourceType: "engineering_blog",
    category: "Distributed Systems",
    feedUrl: "https://www.confluent.io/blog/feed/",
    sitemapUrl: null,
    archiveUrl: "https://www.confluent.io/blog/",
    discoveryMethod: "rss",
    isActive: true,
    historicalEnabled: true,
    requestFrequencyHours: 6,
    credibilityScore: 4,
  },
  {
    name: "Spotify Engineering",
    websiteUrl: "https://engineering.atspotify.com",
    description: "Platform engineering, data pipelines, and developer productivity.",
    sourceType: "engineering_blog",
    category: "Engineering",
    feedUrl: "https://engineering.atspotify.com/feed/",
    sitemapUrl: null,
    archiveUrl: "https://engineering.atspotify.com/",
    discoveryMethod: "rss",
    isActive: true,
    historicalEnabled: true,
    requestFrequencyHours: 6,
    credibilityScore: 4,
  },
  {
    name: "Google Research",
    websiteUrl: "https://research.google/blog/",
    description: "Systems, ML, and computer science research publications.",
    sourceType: "research",
    category: "Research",
    feedUrl: "https://research.google/blog/rss/",
    sitemapUrl: null,
    archiveUrl: "https://research.google/blog/",
    discoveryMethod: "rss",
    isActive: true,
    historicalEnabled: true,
    requestFrequencyHours: 12,
    credibilityScore: 5,
  },
  {
    name: "Microsoft Research",
    websiteUrl: "https://www.microsoft.com/en-us/research/blog/",
    description: "AI, systems, security, and foundational computing research.",
    sourceType: "research",
    category: "Research",
    feedUrl: "https://www.microsoft.com/en-us/research/feed/",
    sitemapUrl: null,
    archiveUrl: "https://www.microsoft.com/en-us/research/blog/",
    discoveryMethod: "rss",
    isActive: true,
    historicalEnabled: true,
    requestFrequencyHours: 12,
    credibilityScore: 5,
  },
  {
    name: "Hugging Face Blog",
    websiteUrl: "https://huggingface.co/blog",
    description: "Open-source AI, inference optimization, and ML engineering.",
    sourceType: "engineering_blog",
    category: "AI",
    feedUrl: "https://huggingface.co/blog/feed.xml",
    sitemapUrl: null,
    archiveUrl: "https://huggingface.co/blog",
    discoveryMethod: "atom",
    isActive: true,
    historicalEnabled: true,
    requestFrequencyHours: 6,
    credibilityScore: 5,
  },
  {
    name: "Martin Fowler",
    websiteUrl: "https://martinfowler.com",
    description: "Software architecture, refactoring, and distributed systems patterns.",
    sourceType: "engineering_blog",
    category: "Software Architecture",
    feedUrl: "https://martinfowler.com/feed.atom",
    sitemapUrl: null,
    archiveUrl: "https://martinfowler.com/articles/",
    discoveryMethod: "atom",
    isActive: true,
    historicalEnabled: true,
    requestFrequencyHours: 12,
    credibilityScore: 5,
  },
  {
    name: "InfoQ",
    websiteUrl: "https://www.infoq.com",
    description: "Software architecture, engineering case studies, and cloud trends.",
    sourceType: "engineering_blog",
    category: "Engineering",
    feedUrl: "https://feed.infoq.com/",
    sitemapUrl: null,
    archiveUrl: "https://www.infoq.com/articles/",
    discoveryMethod: "rss",
    isActive: true,
    historicalEnabled: false,
    requestFrequencyHours: 12,
    credibilityScore: 4,
  },
  {
    name: "CNCF Blog",
    websiteUrl: "https://www.cncf.io/blog/",
    description: "Cloud-native infrastructure, Kubernetes, and observability.",
    sourceType: "engineering_blog",
    category: "Cloud Native",
    feedUrl: "https://www.cncf.io/blog/feed/",
    sitemapUrl: null,
    archiveUrl: "https://www.cncf.io/blog/",
    discoveryMethod: "rss",
    isActive: true,
    historicalEnabled: true,
    requestFrequencyHours: 12,
    credibilityScore: 4,
  },
];

function validateSourceUrls(input: {
  websiteUrl?: string;
  feedUrl?: string | null;
  sitemapUrl?: string | null;
  archiveUrl?: string | null;
}) {
  if (input.websiteUrl) assertSafePublicUrl(input.websiteUrl);
  if (input.feedUrl) assertSafePublicUrl(input.feedUrl);
  if (input.sitemapUrl) assertSafePublicUrl(input.sitemapUrl);
  if (input.archiveUrl) assertSafePublicUrl(input.archiveUrl);
}

export async function createSource(
  db: AppDatabase,
  rawInput: CreateSourceInput
) {
  const input = createSourceSchema.parse(rawInput);
  validateSourceUrls(input);

  const now = new Date().toISOString();
  const id = crypto.randomUUID();

  await db.insert(sources).values({
    id,
    name: input.name,
    websiteUrl: input.websiteUrl,
    description: input.description ?? null,
    sourceType: input.sourceType,
    category: input.category,
    feedUrl: input.feedUrl ?? null,
    sitemapUrl: input.sitemapUrl ?? null,
    archiveUrl: input.archiveUrl ?? null,
    discoveryMethod: input.discoveryMethod,
    isActive: input.isActive,
    historicalEnabled: input.historicalEnabled,
    requestFrequencyHours: input.requestFrequencyHours,
    credibilityScore: input.credibilityScore,
    createdAt: now,
    updatedAt: now,
  });

  const rows = await db.select().from(sources).where(eq(sources.id, id));
  return rows[0];
}

export async function updateSource(
  db: AppDatabase,
  id: string,
  rawInput: UpdateSourceInput
) {
  const input = updateSourceSchema.parse(rawInput);
  validateSourceUrls(input);

  const now = new Date().toISOString();
  await db
    .update(sources)
    .set({
      ...input,
      updatedAt: now,
    })
    .where(eq(sources.id, id));

  const rows = await db.select().from(sources).where(eq(sources.id, id));
  return rows[0] ?? null;
}

/**
 * Seeds default engineering sources if the sources table is currently empty.
 * Idempotent: does nothing if at least one source already exists.
 */
export async function seedDefaultSources(db: AppDatabase): Promise<number> {
  const existing = await db.select({ id: sources.id }).from(sources).limit(1);
  if (existing.length > 0) return 0;

  let inserted = 0;
  for (const src of DEFAULT_SOURCES) {
    await createSource(db, src);
    inserted += 1;
  }
  return inserted;
}
