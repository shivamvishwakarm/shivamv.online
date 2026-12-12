import { PlatformNav } from "@/components/intelligence/platform-nav";
import { ArticleExplorer } from "@/components/intelligence/article-explorer";

export default function ReadingListPage() {
  return (
    <div className="min-h-screen bg-background">
      <PlatformNav />
      <ArticleExplorer
        title="Reading List"
        subtitle="Bookmarked and saved articles queued for deep reading."
        defaultSort="recent"
        bookmarkedOnly
      />
    </div>
  );
}
