"use client";

import { useCallback, useEffect, useState } from "react";
import { Search } from "lucide-react";
import { useOwnerStatus } from "@/hooks/use-owner-status";
import type { ArticleSummaryDto } from "@/src/lib/queries/articles";
import { ArticleCard } from "./article-card";

interface ArticleExplorerProps {
  title: string;
  subtitle: string;
  endpoint: "/api/articles" | "/api/articles/read";
  showStatusFilter?: boolean;
}

export function ArticleExplorer({
  title,
  subtitle,
  endpoint,
  showStatusFilter = false,
}: ArticleExplorerProps) {
  const [items, setItems] = useState<ArticleSummaryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const { isOwner } = useOwnerStatus();

  function handleStatusChange(
    articleId: string,
    nextStatus: "completed" | "unread"
  ) {
    setItems((prev) => {
      if (endpoint === "/api/articles/read" && nextStatus !== "completed") {
        return prev.filter((item) => item.id !== articleId);
      }
      if (showStatusFilter && status && status !== nextStatus) {
        return prev.filter((item) => item.id !== articleId);
      }
      return prev.map((item) =>
        item.id === articleId ? { ...item, readingStatus: nextStatus } : item
      );
    });
  }

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (showStatusFilter && status) params.set("status", status);

      const res = await fetch(`${endpoint}?${params.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as { items: ArticleSummaryDto[] };
        setItems(data.items);
      }
    } finally {
      setLoading(false);
    }
  }, [endpoint, q, status, showStatusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {title}
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
          {subtitle}
        </p>
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by title, publisher, topic, or technology..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-background text-sm"
          />
        </div>

        {showStatusFilter && (
          <select
            aria-label="Read status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-background text-xs"
          >
            <option value="">All (Read &amp; Unread)</option>
            <option value="unread">Unread</option>
            <option value="completed">Read</option>
          </select>
        )}
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-36 rounded-xl border border-zinc-200 dark:border-zinc-800 animate-pulse bg-zinc-100/60 dark:bg-zinc-900/40"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="p-8 text-center rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 text-sm text-zinc-500">
          No blogs found.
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
    </div>
  );
}
