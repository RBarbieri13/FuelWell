"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LayoutDashboard, MessageSquare, PlusCircle, Dumbbell, Plus } from "lucide-react";
import { QuickLogSheet } from "@/components/layout/quick-log-menu";
import { isTabBarHiddenRoute } from "@/components/layout/nav-visibility";
import { cn } from "@/lib/utils/cn";

type Tab = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  coral?: boolean;
};

// Coach is the one coral icon in the navigation (README 8.15); every other
// icon follows the white-at-rest, primary-700-when-active rule. Quick log
// docks between Log and Coach (SHL-02).
const leftTabs: Tab[] = [
  { href: "/app/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/app/log", label: "Log", icon: PlusCircle },
];
const rightTabs: Tab[] = [
  { href: "/app/coach", label: "Coach", icon: MessageSquare, coral: true },
  { href: "/app/workouts", label: "Move", icon: Dumbbell },
];

// Subpages without their own tab highlight their owning tab so deep routes
// still show a location (F7).
const activeAliases: Record<string, string> = {
  "/app/fitness": "/app/workouts",
  "/app/activity": "/app/workouts",
  "/app/progress": "/app/workouts",
  "/app/recovery": "/app/workouts",
  "/app/nutrition": "/app/log",
};

function TabLink({ item, active }: { item: Tab; active: boolean }) {
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "fw-press flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-inner pb-[7px] pt-2",
        // The global primary-600 ring disappears against the weave.
        "focus-visible:outline-white!",
        active ? "bg-surface text-primary-950" : "text-white/90 hover:bg-white/8"
      )}
    >
      <item.icon
        aria-hidden="true"
        className={cn(
          "size-5 shrink-0",
          item.coral
            ? active
              ? "text-accent-600"
              : "text-accent-300"
            : active && "text-primary-700"
        )}
        strokeWidth={2}
      />
      <span className="type-tab-label whitespace-nowrap text-center">{item.label}</span>
    </Link>
  );
}

export function MobileNav() {
  const pathname = usePathname();
  const [sheetOpen, setSheetOpen] = useState(false);

  // Unmounted, not just hidden: onboarding finds the bar with :has(.fw-nav-bar).
  if (isTabBarHiddenRoute(pathname)) return null;

  const aliasTarget = Object.entries(activeAliases).find(([alias]) =>
    pathname.startsWith(alias)
  )?.[1];
  const isActive = (href: string) => pathname.startsWith(href) || aliasTarget === href;

  return (
    <nav
      className="fw-nav-bar fw-app-nav fixed bottom-0 left-0 right-0 z-50 rounded-t-nav pb-[max(env(safe-area-inset-bottom),0.875rem)] pl-[max(env(safe-area-inset-left),0.375rem)] pr-[max(env(safe-area-inset-right),0.375rem)] pt-2 shadow-nav md:hidden"
      aria-label="Mobile navigation"
    >
      <div aria-hidden="true" className="fw-nav-fade absolute inset-x-0 bottom-full" />
      <div className="relative grid grid-cols-[1fr_1fr_4.5rem_1fr_1fr] items-stretch gap-0.5">
        {leftTabs.map((item) => (
          <TabLink key={item.href} item={item} active={isActive(item.href)} />
        ))}
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={sheetOpen}
          onClick={() => setSheetOpen(true)}
          className="fw-press group/ql -mt-6.5 flex min-w-0 flex-col items-center gap-1 rounded-inner text-white focus-visible:outline-white!"
        >
          <span
            aria-hidden="true"
            className="flex size-14.5 items-center justify-center rounded-full bg-surface shadow-float ring-4 ring-primary-800"
          >
            <span className="flex size-11 items-center justify-center rounded-full bg-primary-700 text-white transition-colors group-hover/ql:bg-primary-800">
              <Plus className="size-5.5" strokeWidth={2.6} />
            </span>
          </span>
          <span className="type-tab-label whitespace-nowrap text-center">Quick log</span>
        </button>
        {rightTabs.map((item) => (
          <TabLink key={item.href} item={item} active={isActive(item.href)} />
        ))}
      </div>
      <QuickLogSheet open={sheetOpen} onOpenChange={setSheetOpen} />
    </nav>
  );
}
