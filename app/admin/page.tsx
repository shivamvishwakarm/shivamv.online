import Link from "next/link";
import { ArrowRight, CheckCircle2, ShieldCheck } from "lucide-react";
import { PlatformNav } from "@/components/intelligence/platform-nav";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Owner Access | Curated Engineering Reads",
  description: "Sign in via Cloudflare Access to manage reading state.",
};

export default function AdminAccessPage() {
  return (
    <div className="min-h-screen bg-background">
      <PlatformNav />
      <main className="max-w-xl mx-auto px-4 sm:px-6 py-12">
        <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 bg-background">
          <div className="flex items-center gap-2 text-teal-600 dark:text-teal-400 mb-3">
            <ShieldCheck className="w-5 h-5" />
            <span className="text-xs font-semibold uppercase tracking-wider">
              Cloudflare Access
            </span>
          </div>

          <h1 className="text-xl font-semibold text-foreground">
            Owner Mode Unlocked
          </h1>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
            This page is protected by Cloudflare Access (Email OTP / Google /
            GitHub). When signed in, you&apos;ll see the{" "}
            <span className="inline-flex items-center gap-1 font-medium text-foreground">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Mark read
            </span>{" "}
            toggle on every blog across Daily Feed, Read Blogs, and All Blogs.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/feed"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-900 text-sm font-medium hover:opacity-90 transition-opacity"
            >
              Go to Daily Feed
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/library"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-sm font-medium text-foreground hover:bg-zinc-100 dark:hover:bg-zinc-800/60 transition-colors"
            >
              Browse All Blogs
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
