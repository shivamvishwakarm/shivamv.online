import { PlatformNav } from "@/components/intelligence/platform-nav";
import { ArticleExplorer } from "@/components/intelligence/article-explorer";

export default function DiscoverPage() {
  return (
    <div className="min-h-screen bg-background">
      <PlatformNav />
      <ArticleExplorer
        title="Discover"
        subtitle="Explore historical classics and newly evaluated articles across topics, technologies, and difficulty levels."
        defaultSort="quality"
      />
    </div>
  );
}
