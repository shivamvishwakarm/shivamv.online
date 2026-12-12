"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Sparkles } from "lucide-react";
import { PlatformNav } from "@/components/intelligence/platform-nav";
import { ArticleCard } from "@/components/intelligence/article-card";
import type { ArticleSummaryDto } from "@/src/lib/queries/articles";

export default function DailyFeedPage() {
  const [date, setDate] = useState<string>("");
  const [items, setItems] = useState<ArticleSummaryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/feed");
      if (res.ok) {
        const data = (await res.json()) as {
          date: string;
          items: ArticleSummaryDto[];
        };
        setDate(data.date);
        setItems(data.items);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed]);

  async function regenerate() {
    setGenerating(true);
    try {
      await fetch("/api/recommendations/generate?force=true", {
        method: "POST",
      });
      await loadFeed();
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <PlatformNav />
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-teal-600 dark:text-teal-400" />
              Daily Engineering Brief
            </h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
              Curated 5–10 high-signal technical articles for{" "}
              {date || "today"}, blending recent discoveries and evergreen
              classics.
            </p>
          </div>
          <button
            type="button"
            onClick={regenerate}
            disabled={generating}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${generating ? "animate-spin" : ""}`}
            />
            {generating ? "Generating..." : "Refresh Today's Brief"}
          </button>
        </div>

        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-40 rounded-xl border border-zinc-200 dark:border-zinc-800 animate-pulse bg-zinc-100/60 dark:bg-zinc-900/40"
              />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 text-sm text-zinc-500 space-y-3">
            <p>
              No recommendations generated yet. Sync your sources, run
              extraction &amp; evaluation on the Sources page, then click
              &ldquo;Refresh Today&apos;s Brief&rdquo;.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {items.map((item) => (
              <ArticleCard
                key={item.id}
                article={item}
                showFeedback
                onUpdated={loadFeed}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
