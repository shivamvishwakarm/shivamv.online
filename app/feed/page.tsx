"use client";

import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { useOwnerStatus } from "@/hooks/use-owner-status";
import { PlatformNav } from "@/components/intelligence/platform-nav";
import { ArticleCard } from "@/components/intelligence/article-card";
import type { ArticleSummaryDto } from "@/src/lib/queries/articles";

export default function DailyFeedPage() {
  const [date, setDate] = useState<string>("");
  const [items, setItems] = useState<ArticleSummaryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const { isOwner } = useOwnerStatus();

  function handleStatusChange(
    articleId: string,
    nextStatus: "completed" | "unread"
  ) {
    setItems((prev) =>
      prev.map((item) =>
        item.id === articleId ? { ...item, readingStatus: nextStatus } : item
      )
    );
  }

  useEffect(() => {
    async function load() {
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
    }
    void load();
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <PlatformNav />
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-teal-600 dark:text-teal-400" />
            Today&apos;s 2 Curated Blogs
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            Two high-quality engineering blogs curated for {date || "today"}.
          </p>
        </div>

        {loading ? (
          <div className="space-y-4">
            {[1, 2].map((n) => (
              <div
                key={n}
                className="h-40 rounded-xl border border-zinc-200 dark:border-zinc-800 animate-pulse bg-zinc-100/60 dark:bg-zinc-900/40"
              />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 text-sm text-zinc-500">
            No curated blogs generated for today yet. The scheduled Cloudflare
            Cron pipeline will populate today&apos;s 2 reads automatically.
          </div>
        ) : (
          <div className="space-y-4">
            {items.map((item) => (
              <ArticleCard
                key={item.id}
                article={item}
                canToggleRead={isOwner}
                onStatusChange={handleStatusChange}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
