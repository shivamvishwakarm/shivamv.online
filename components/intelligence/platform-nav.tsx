"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  Bookmark,
  Compass,
  FolderKanban,
  Globe,
  Library,
  Rss,
  Settings,
  Sparkles,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/feed", label: "Daily Feed", icon: Sparkles },
  { href: "/latest", label: "Latest", icon: BookOpen },
  { href: "/discover", label: "Discover", icon: Compass },
  { href: "/reading-list", label: "Reading List", icon: Bookmark },
  { href: "/library", label: "Library", icon: Library },
  { href: "/collections", label: "Collections", icon: FolderKanban },
  { href: "/sources", label: "Sources", icon: Rss },
  { href: "/settings", label: "Settings", icon: Settings },
  { href: "/curated", label: "Public Curated", icon: Globe },
];

export function PlatformNav() {
  const pathname = usePathname();

  return (
    <header className="border-b border-zinc-200 dark:border-zinc-800 bg-background/95 backdrop-blur sticky top-0 z-30">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/feed"
            className="font-semibold tracking-tight text-base sm:text-lg text-foreground flex items-center gap-2"
          >
            <span className="inline-block w-2 h-2 rounded-full bg-teal-600 dark:bg-teal-400" />
            Engineering Intelligence
          </Link>
          <Link
            href="/"
            className="text-xs text-zinc-500 hover:text-foreground transition-colors"
          >
            Portfolio Home →
          </Link>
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
