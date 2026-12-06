import Link from "next/link";
import { cn } from "@/lib/utils/cn";
import { addDays, dayHref, weekdayLong } from "@/lib/nutrition-week";
import { Tag } from "@/components/ui/badge";
import { calendarLevel, daysLogged, leadingBlanks, type DaySummary } from "@/lib/progress-view";
import { monthDayLabel } from "@/lib/today-view";

const LEVEL = {
  full: "bg-primary-700 text-white",
  some: "bg-primary-200 text-primary-950",
  none: "bg-track text-ink-muted",
};

const LEVEL_TEXT = { full: "3 or more meals", some: "1 or 2 meals", none: "nothing logged" };

/**
 * TDY-05: one square per day of the range, Monday first, shaded by how many
 * meals were logged (the legend's rule). The rest of this week shows as
 * dashed days still to come.
 */
export function LoggingCalendar({
  days,
  today,
  targetCalories,
  className,
}: {
  days: DaySummary[];
  today: string;
  targetCalories: number;
  className?: string;
}) {
  const blanks = days.length ? leadingBlanks(days[0].date) : 0;
  const trailing = (7 - ((blanks + days.length) % 7)) % 7;
  const sample = days.some((day) => day.source === "sample");
  return (
    <section
      aria-labelledby="progress-logging-heading"
      className={cn("min-w-0 rounded-card border border-hairline bg-surface p-3 shadow-e2 min-[400px]:p-4 md:p-5", className)}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="progress-logging-heading" className="type-card-title text-ink">
          Logging
        </h2>
        <div className="flex items-center gap-2">
          {sample && <Tag variant="warning">Sample</Tag>}
          <p className="text-[13px] text-ink-muted">
            <span className="font-bold text-ink">{daysLogged(days)}</span> of {days.length} days
          </p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-7 gap-1 md:gap-1.5" aria-hidden="true">
        {["M", "T", "W", "T", "F", "S", "S"].map((letter, index) => (
          <span key={index} className="text-center text-[11px] font-semibold text-ink-muted">
            {letter}
          </span>
        ))}
      </div>
      <ol className="mt-1.5 grid grid-cols-7 gap-1 md:gap-1.5">
        {Array.from({ length: blanks }, (_, index) => (
          <li key={`blank-${index}`} aria-hidden="true" />
        ))}
        {days.map((day) => {
          const level = calendarLevel(day, targetCalories);
          const isToday = day.date === today;
          const dayNumber = Number(day.date.slice(8));
          return (
            <li key={day.date} className="min-w-0">
              <Link
                href={dayHref("/app/daily-review", day.date, today)}
                aria-label={`${isToday ? "Today, " : ""}${weekdayLong(day.date)} ${monthDayLabel(day.date)}: ${LEVEL_TEXT[level]}${
                  day.source === "sample" ? ", sample" : ""
                }. Open in Daily review.`}
                className={cn(
                  "fw-press relative flex aspect-square min-h-11 items-center justify-center rounded-[9px] text-[12px] font-bold tabular-nums transition-opacity hover:opacity-85",
                  LEVEL[level],
                  isToday && "ring-2 ring-primary-950 ring-offset-1 ring-offset-surface",
                )}
              >
                {dayNumber}
              </Link>
            </li>
          );
        })}
        {Array.from({ length: trailing }, (_, index) => {
          const date = addDays(today, index + 1);
          return (
            <li key={`after-${index}`} aria-hidden="true" className="min-w-0">
              <span className="flex aspect-square min-h-11 items-center justify-center rounded-[9px] border border-dashed border-hairline-strong text-[12px] font-bold tabular-nums text-ink-faint">
                {Number(date.slice(8))}
              </span>
            </li>
          );
        })}
      </ol>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[12px] text-ink-muted" aria-label="Legend">
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-3 rounded-[4px] bg-primary-700" />3 or more meals
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-3 rounded-[4px] bg-primary-200" />1 or 2
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-3 rounded-[4px] bg-track" />None
        </li>
      </ul>
    </section>
  );
}
