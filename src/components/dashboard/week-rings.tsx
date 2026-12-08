"use client";

import { useState } from "react";
import Link from "next/link";
import { SMALL_LINK } from "@/components/dashboard/next-step-mint";
import { cn } from "@/lib/utils/cn";
import { dayHref } from "@/lib/nutrition-week";
import { formatLongDate, formatShortDate } from "@/lib/calendar-day";
import { type WeekRingDay } from "@/lib/today-view";
import { SampleTag } from "@/components/patterns/sample-tag";

const R = 9;
const C = 2 * Math.PI * R;

function DayRing({ day }: { day: WeekRingDay }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={cn("size-6", day.isToday && "rounded-full bg-surface")}>
      <circle
        cx="12"
        cy="12"
        r={R}
        fill="none"
        strokeWidth={day.isToday ? 3 : 3.5}
        className={day.isFuture ? "stroke-hairline-strong" : day.isToday ? "stroke-track" : "stroke-primary-100"}
        strokeDasharray={day.isFuture ? "2 2.6" : undefined}
      />
      {!day.isFuture && day.progress > 0 && (
        <circle
          cx="12"
          cy="12"
          r={R}
          fill="none"
          strokeWidth={day.isToday ? 3 : 3.5}
          strokeLinecap="round"
          className={day.isToday ? "stroke-primary-500" : "stroke-primary-300"}
          strokeDasharray={C}
          strokeDashoffset={C * (1 - day.progress)}
          transform="rotate(-90 12 12)"
        />
      )}
    </svg>
  );
}

/**
 * TDY-07: this week with a calorie ring per day. Choosing a past day shows its
 * total and opens it in Daily review; today is the page itself.
 */
export function WeekRings({ days, today, unavailable = false, className }: { days: WeekRingDay[]; today: string; unavailable?: boolean; className?: string }) {
  const [selected, setSelected] = useState(today);
  const chosen = days.find((day) => day.date === selected && !day.isToday && !day.isFuture) ?? null;

  return (
    <div className={cn("min-w-0 space-y-2.5", className)}>
      <nav aria-label="This week" className="rounded-card border border-hairline bg-surface px-2 py-2.5 shadow-e2 md:px-3">
        <ol className="grid grid-cols-7 gap-0.5">
          {days.map((day) => {
            const isSelected = day.date === selected;
            const status = day.isFuture
              ? "not yet"
              : `${day.calories.toLocaleString("en-US")} calories${day.sample ? ", sample" : ""}`;
            return (
              <li key={day.date} className="flex justify-center">
                <button
                  type="button"
                  disabled={day.isFuture}
                  aria-pressed={isSelected}
                  aria-current={day.isToday ? "date" : undefined}
                  aria-label={`${day.isToday ? "Today, " : ""}${formatLongDate(day.date)}, ${status}`}
                  onClick={() => setSelected(day.date)}
                  className={cn(
                    "fw-press flex w-full max-w-12 flex-col items-center gap-1 rounded-full py-2 transition-colors disabled:cursor-default",
                    day.isToday ? "bg-primary-950 text-white" : "text-ink hover:bg-page",
                    isSelected && !day.isToday && "ring-2 ring-inset ring-primary-950",
                  )}
                >
                  <span className={cn("text-[11px] font-semibold leading-none", day.isToday ? "text-white/80" : "text-ink-muted")}>
                    {day.weekday}
                  </span>
                  <span className={cn("text-[15px] font-bold leading-none", day.isFuture && "text-ink-muted")}>
                    {day.dayOfMonth}
                  </span>
                  <DayRing day={day} />
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
      {unavailable && (
        <p role="status" className="px-1 text-[13px] text-rose-700">
          Earlier days this week could not be loaded just now.
        </p>
      )}
      {chosen && (
        <div
          aria-live="polite"
          className="flex items-center justify-between gap-3 rounded-card border border-hairline bg-surface px-4 py-3 shadow-e2"
        >
          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-ink">{formatShortDate(chosen.date)}</p>
            <p className="text-[13px] text-ink-muted">
              {chosen.calories > 0 ? (
                <>
                  <span className="font-bold text-ink">{chosen.calories.toLocaleString("en-US")}</span> kcal
                  {chosen.mealCount !== null && ` · ${chosen.mealCount} ${chosen.mealCount === 1 ? "meal" : "meals"}`}
                </>
              ) : (
                "Nothing logged"
              )}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {chosen.sample && <SampleTag />}
            <Link href={dayHref("/app/daily-review", chosen.date, today)} className={SMALL_LINK}>
              Open day
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
