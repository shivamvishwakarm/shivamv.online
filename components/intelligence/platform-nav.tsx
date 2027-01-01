"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CheckCircle2, Library, ShieldCheck, Sparkles } from "lucide-react";
import { useOwnerStatus } from "@/hooks/use-owner-status";

const NAV_ITEMS = [
  { href: "/feed", label: "Daily Feed", icon: Sparkles },
  { href: "/read", label: "Read Blogs", icon: CheckCircle2 },
  { href: "/library", label: "All Blogs", icon: Library },
];

export function PlatformNav() {
  const pathname = usePathname();
  const { isOwner } = useOwnerStatus();

  return (
    <header className="border-b border-zinc-200 dark:border-zinc-800 bg-background/95 backdrop-blur sticky top-0 z-30">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3 flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/feed"
            className="font-semibold tracking-tight text-base sm:text-lg text-foreground flex items-center gap-2"
          >
            <span className="inline-block w-2 h-2 rounded-full bg-teal-600 dark:bg-teal-400" />
            Curated Engineering Reads
          </Link>
          <div className="flex items-center gap-3">
            {isOwner ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-teal-50 text-teal-700 border border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800">
                <ShieldCheck className="w-3 h-3" />
                Owner
              </span>
            ) : (
              <Link
                href="/admin"
                className="text-xs text-zinc-500 hover:text-foreground transition-colors"
              >
                Owner login
              </Link>
            )}
            <Link
              href="/"
              className="text-xs text-zinc-500 hover:text-foreground transition-colors"
            >
              Portfolio Home →
            </Link>
          </div>
        </div>
        <nav
          aria-label="Platform Navigation"
          className="flex items-center gap-1 overflow-x-auto pb-0.5 no-scrollbar"
        >
          {NAV_ITEMS.map((item) => {
            const active =
              pathname === item.href ||
              (item.href !== "/" && pathname?.startsWith(`${item.href}/`));
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-900"
                    : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/60 hover:text-foreground"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
