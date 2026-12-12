import type { Metadata } from "next";
import { Globe, ExternalLink } from "lucide-react";

export const metadata: Metadata = {
  title: "Curated Engineering Feed | Shivam",
  description:
    "A curated collection of high-signal engineering architecture, distributed systems, and AI research articles.",
};

interface CuratedItem {
  id: string;
  title: string;
  canonicalUrl: string;
  author: string | null;
  publisher: string | null;
  sourceName: string;
  publishedAt: string | null;
  readingTime: number;
  contentType: string | null;
  difficulty: string | null;
  qualityScore: number | null;
  summary: string | null;
  topics: string[];
  technologies: string[];
}

export const dynamic = "force-dynamic";

async function loadCurated(): Promise<CuratedItem[]> {
  try {
    const { getDb } = await import("@/src/db/client");
    const { getPublicCuratedArticles } = await import(
      "@/src/lib/queries/articles"
    );
    const db = await getDb();
    return await getPublicCuratedArticles(db, 50);
  } catch {
    return [];
  }
}

export default async function PublicCuratedFeedPage() {
  const items = await loadCurated();

  return (
    <div className="min-h-screen bg-background">
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-8">
        <header className="space-y-2 border-b border-zinc-200 dark:border-zinc-800 pb-6">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-400">
            <Globe className="w-3.5 h-3.5" />
            Public Curated Reading Feed
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">
            Curated Engineering Reading
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Hand-picked technical articles, architecture deep dives, and
            research publications. Links lead directly to original publishers.
          </p>
        </header>

        {items.length === 0 ? (
          <div className="p-8 text-center rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 text-sm text-zinc-500">
            No articles have been published to the public curated feed yet.
          </div>
        ) : (
          <div className="space-y-5">
            {items.map((item) => (
              <article
                key={item.id}
                className="p-5 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
                  <span>
                    <strong className="text-foreground">
                      {item.publisher || item.sourceName}
                    </strong>
                    {item.author ? ` · ${item.author}` : ""}
                    {item.publishedAt
                      ? ` · ${new Date(item.publishedAt).toLocaleDateString(
                          "en-US",
                          { year: "numeric", month: "short", day: "numeric" }
                        )}`
                      : ""}
                  </span>
                  <span>{item.readingTime} min read</span>
                </div>

                <h2 className="text-lg font-semibold text-foreground">
                  <a
                    href={item.canonicalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 hover:underline underline-offset-4"
                  >
                    {item.title}
                    <ExternalLink className="w-3.5 h-3.5 text-zinc-400" />
                  </a>
                </h2>

                {item.summary && (
                  <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    {item.summary}
                  </p>
                )}

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {item.topics.map((t) => (
                    <span
                      key={t}
                      className="px-2 py-0.5 rounded text-[11px] bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                    >
                      {t}
                    </span>
                  ))}
                  {item.technologies.map((t) => (
                    <span
                      key={t}
                      className="px-2 py-0.5 rounded text-[11px] font-mono border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
