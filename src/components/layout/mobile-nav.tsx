"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  MessageSquare,
  PlusCircle,
  ShoppingBasket,
  ClipboardList,
  Dumbbell,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";

// Coach is the one coral icon in the navigation (README 8.15); every other
// icon follows the white-at-rest, primary-700-when-active rule.
const mobileNavItems = [
  { href: "/app/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/app/log", label: "Log", icon: PlusCircle },
  { href: "/app/coach", label: "Coach", icon: MessageSquare, coral: true },
  { href: "/app/workouts", label: "Move", icon: Dumbbell },
  { href: "/app/grocery-list", label: "Groceries", icon: ShoppingBasket },
  { href: "/app/daily-review", label: "Review", icon: ClipboardList },
];

// Movement-cluster subpages without their own tab highlight the Workouts tab
// so deep routes still show a location (F7).
const activeAliases: Record<string, string> = {
  "/app/fitness": "/app/workouts",
  "/app/activity": "/app/workouts",
  "/app/progress": "/app/workouts",
  "/app/nutrition": "/app/log",
};

export function MobileNav() {
  const pathname = usePathname();

  const aliasTarget = Object.entries(activeAliases).find(([alias]) =>
    pathname.startsWith(alias)
  )?.[1];

  return (
    <nav
      className="fw-nav-bar fixed bottom-0 left-0 right-0 z-50 rounded-t-nav px-1 pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-2 shadow-nav md:hidden"
      role="navigation"
      aria-label="Mobile navigation"
    >
      <div aria-hidden="true" className="fw-nav-fade absolute inset-x-0 bottom-full" />
      <div className="flex items-stretch gap-0.5">
        {mobileNavItems.map((item) => {
          const isActive = pathname.startsWith(item.href) || aliasTarget === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                // 44px minimum target; six equal tabs fit a 320px viewport.
                "fw-press flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-inner pb-[7px] pt-2",
                // The global primary-600 ring disappears against the weave.
                "focus-visible:outline-white!",
                isActive ? "bg-surface text-primary-950" : "text-white/90 hover:bg-white/8"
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
              {/* At 320px "Groceries" fills its 51px tab edge to edge, which is
                  why the bar padding is 4px rather than the design's 8px. */}
              <span className="type-tab-label whitespace-nowrap text-center">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
