import { PlatformNav } from "@/components/intelligence/platform-nav";
import { ArticleExplorer } from "@/components/intelligence/article-explorer";

export default function LibraryPage() {
  return (
    <div className="min-h-screen bg-background">
      <PlatformNav />
      <ArticleExplorer
        title="All Blogs"
        subtitle="Search across all read and unread engineering blogs."
        endpoint="/api/articles"
        showStatusFilter
      />
    </div>
  );
}
