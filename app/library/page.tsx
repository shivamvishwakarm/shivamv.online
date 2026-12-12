import { PlatformNav } from "@/components/intelligence/platform-nav";
import { ArticleExplorer } from "@/components/intelligence/article-explorer";

export default function LibraryPage() {
  return (
    <div className="min-h-screen bg-background">
      <PlatformNav />
      <ArticleExplorer
        title="Library"
        subtitle="All accepted articles in your personal engineering knowledge base."
        defaultSort="recent"
      />
    </div>
  );
}
