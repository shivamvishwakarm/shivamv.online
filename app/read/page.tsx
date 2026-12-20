import { PlatformNav } from "@/components/intelligence/platform-nav";
import { ArticleExplorer } from "@/components/intelligence/article-explorer";

export default function ReadBlogsPage() {
  return (
    <div className="min-h-screen bg-background">
      <PlatformNav />
      <ArticleExplorer
        title="Read Blogs"
        subtitle="All engineering blogs you have completed reading."
        endpoint="/api/articles/read"
      />
    </div>
  );
}
