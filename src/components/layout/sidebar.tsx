"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment } from "react";
import {
  LayoutDashboard,
  ClipboardList,
  MessageSquare,
  UtensilsCrossed,
  BookOpen,
  TrendingUp,
  User,
  Dumbbell,
  HeartPulse,
  ShoppingBasket,
  Settings,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { isNavHiddenRoute } from "@/components/layout/nav-visibility";

// Eleven destinations in three groups: what you do today, what you plan and
// review, and what belongs to the account. The group names are not drawn on
// the 92px rail; they stay as the accessible name of each group.
const navGroups = [
  {
    label: "Today",
    items: [
      { href: "/app/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/app/daily-review", label: "Daily review", icon: ClipboardList },
      { href: "/app/log", label: "Log meal", icon: UtensilsCrossed },
      { href: "/app/coach", label: "Coach", icon: MessageSquare, coral: true },
    ],
  },
  {
    label: "Plan & progress",
    items: [
      { href: "/app/workouts", label: "Workouts", icon: Dumbbell },
      { href: "/app/recipes", label: "Recipes", icon: BookOpen },
      { href: "/app/grocery-list", label: "Groceries", icon: ShoppingBasket },
      { href: "/app/recovery", label: "Recovery", icon: HeartPulse },
      { href: "/app/progress", label: "Progress", icon: TrendingUp },
    ],
  },
  {
    label: "Account",
    items: [
      { href: "/app/profile", label: "Profile", icon: User },
      { href: "/app/settings", label: "Settings", icon: Settings },
    ],
  },
];

// Hidden subpages highlight their owning nav destination so deep routes
// still show a location (F7).
const activeAliases: Record<string, string> = {
  "/app/fitness": "/app/progress",
  "/app/activity": "/app/progress",
  "/app/nutrition": "/app/log",
  "/app/meal-plan": "/app/recipes",
};

function RailDivider() {
  return <span aria-hidden="true" className="my-2 block h-px w-10 shrink-0 bg-white/16" />;
}

export function Sidebar() {
  const pathname = usePathname();
  if (isNavHiddenRoute(pathname)) return null;
  const aliasTarget = Object.entries(activeAliases).find(([alias]) =>
    pathname.startsWith(alias)
  )?.[1];

  return (
    <aside className="fw-nav-rail fw-app-nav no-scrollbar hidden w-23 shrink-0 overflow-y-auto md:block">
      <nav
        className="flex min-h-full flex-col items-center py-3.5"
        role="navigation"
        aria-label="Main"
      >
        {navGroups.map((group, groupIndex) => (
          <Fragment key={group.label}>
            {groupIndex === 1 && <RailDivider />}
            {groupIndex === 2 && (
              <>
                {/* Account sits pinned to the bottom of the rail. */}
                <span aria-hidden="true" className="min-h-2 flex-1" />
                <RailDivider />
              </>
            )}
            <div role="group" aria-label={group.label} className="flex flex-col items-center gap-0.5">
              {group.items.map((item) => {
                const isActive = pathname.startsWith(item.href) || aliasTarget === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "fw-press flex w-19 flex-col items-center gap-1 rounded-inner py-2",
                      // The global primary-600 ring disappears against the weave.
                      "focus-visible:outline-white!",
                      isActive
                        ? "bg-surface text-primary-950"
                        : "text-white/90 hover:bg-white/8"
                    )}
                  >
                    <item.icon
                      aria-hidden="true"
                      className={cn(
                        "size-5 shrink-0",
                        item.coral
                          ? isActive
                            ? "text-accent-600"
                            : "text-accent-300"
                          : isActive && "text-primary-700"
                      )}
                      strokeWidth={2}
                    />
                    <span
                      className={cn(
                        "type-tab-label max-w-full truncate whitespace-nowrap",
                        !isActive && "font-semibold"
                      )}
                    >
                      {item.label}
                    </span>
                  </Link>
                );
              })}
            </div>
          </Fragment>
        ))}
      </nav>
    </aside>
  );
}
