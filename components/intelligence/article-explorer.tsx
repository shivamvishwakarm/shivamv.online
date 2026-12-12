"use client";

import { useCallback, useEffect, useState } from "react";
import { Search } from "lucide-react";
import type { ArticleSummaryDto } from "@/src/lib/queries/articles";
import { ArticleCard } from "./article-card";

interface ArticleExplorerProps {
  title: string;
  subtitle: string;
  defaultSort?: "recent" | "quality" | "published";
  bookmarkedOnly?: boolean;
  showFilters?: boolean;
}

export function ArticleExplorer({
  title,
  subtitle,
  defaultSort = "recent",
  bookmarkedOnly = false,
  showFilters = true,
}: ArticleExplorerProps) {
  const [items, setItems] = useState<ArticleSummaryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [contentType, setContentType] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [lifespan, setLifespan] = useState("");
  const [sort, setSort] = useState(defaultSort);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (contentType) params.set("contentType", contentType);
      if (difficulty) params.set("difficulty", difficulty);
      if (lifespan) params.set("lifespan", lifespan);
      if (bookmarkedOnly) params.set("bookmarked", "true");
      params.set("sort", sort);
      params.set("limit", "40");

      const res = await fetch(`/api/articles?${params.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as { items: ArticleSummaryDto[] };
        setItems(data.items);
      }
    } finally {
      setLoading(false);
    }
  }, [q, contentType, difficulty, lifespan, bookmarkedOnly, sort]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          {title}
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
          {subtitle}
        </p>
      </div>

      {showFilters && (
        <div className="mb-6 flex flex-col gap-3 p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/30">
          <div className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search title, publisher, topic, or technology..."
                className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-background text-sm"
              />
            </div>

            <select
              aria-label="Content type"
              value={contentType}
              onChange={(e) => setContentType(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-background text-xs"
            >
              <option value="">All types</option>
              <option value="architecture_deep_dive">Architecture deep dive</option>
              <option value="engineering_case_study">Engineering case study</option>
              <option value="research_paper">Research paper</option>
              <option value="technical_tutorial">Technical tutorial</option>
              <option value="benchmark_experiment">Benchmark</option>
              <option value="product_announcement">Announcement</option>
            </select>

            <select
              aria-label="Difficulty"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-background text-xs"
            >
              <option value="">All levels</option>
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
              <option value="research_level">Research-level</option>
            </select>

            <select
              aria-label="Lifespan"
              value={lifespan}
              onChange={(e) => setLifespan(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-background text-xs"
            >
              <option value="">Any lifespan</option>
              <option value="evergreen">Evergreen</option>
              <option value="time_sensitive">Time-sensitive</option>
              <option value="version_dependent">Version-dependent</option>
            </select>

            <select
              aria-label="Sort order"
              value={sort}
              onChange={(e) =>
                setSort(e.target.value as "recent" | "quality" | "published")
              }
              className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-background text-xs"
            >
              <option value="recent">Recently discovered</option>
              <option value="quality">Highest quality</option>
              <option value="published">Publication date</option>
            </select>
          </div>
        </div>
      )}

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
          No articles match your current filters. Sync sources or run the
          pipeline from the Sources page to ingest articles.
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <ArticleCard key={item.id} article={item} />
          ))}
        </div>
      )}
    </div>
  );
}
