import { PlatformNav } from "@/components/intelligence/platform-nav";
import { ArticleExplorer } from "@/components/intelligence/article-explorer";

export default function LatestPage() {
  return (
    <div className="min-h-screen bg-background">
      <PlatformNav />
      <ArticleExplorer
        title="Latest Discoveries"
        subtitle="Chronological stream of recently discovered and extracted engineering articles."
        defaultSort="recent"
        showFilters={false}
      />
    </div>
  );
}
