"use client";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { RecoveryView } from "./recovery-view";
import { TimelineView } from "./timeline-view";
import { TotalsView } from "./totals-view";

export type MovementView = "timeline" | "totals" | "recovery";

/** DECISIONS call 8: one page, three routes kept so old links and the Move tab still land. */
const VIEWS: { value: MovementView; label: string; href: string }[] = [
  { value: "timeline", label: "Timeline", href: "/app/activity" },
  { value: "totals", label: "Totals", href: "/app/fitness" },
  { value: "recovery", label: "Recovery", href: "/app/recovery" },
];

export function MovementPage({ view }: { view: MovementView }) {
  return (
    <div className="flex min-w-0 flex-col gap-4 px-4 pt-2 md:gap-5 md:px-9 md:py-8">
      <header className="flex min-w-0 flex-col gap-3 md:flex-row md:items-end md:justify-between md:gap-6">
        <div className="min-w-0">
          <Link href="/app/workouts" className="fw-press -ml-1 inline-flex min-h-11 items-center gap-1 rounded-full px-1 text-[14px] font-bold text-primary-700 md:min-h-8">
            <ChevronLeft aria-hidden="true" className="size-4" strokeWidth={2.4} />
            Workouts
          </Link>
          <h1 className="type-display text-ink">Today&apos;s movement</h1>
        </div>
        <nav aria-label="Movement views" className="grid grid-cols-3 gap-1 rounded-full bg-track p-1 md:w-[420px]">
          {VIEWS.map((item) => {
            const current = item.value === view;
            return (
              <Link
                key={item.value}
                href={item.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "fw-press relative inline-flex h-11 min-w-0 items-center justify-center rounded-full px-2 text-[15px] font-bold leading-none transition-colors",
                  current ? "bg-surface text-primary-950 shadow-segment" : "text-ink-muted hover:text-ink",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>
      {view === "timeline" ? <TimelineView /> : view === "totals" ? <TotalsView /> : <RecoveryView />}
    </div>
  );
}
