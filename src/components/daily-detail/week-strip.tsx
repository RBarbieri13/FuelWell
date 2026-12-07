import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { dayHref, type WeekView } from "@/lib/nutrition-week";
import { formatDateRange, formatLongDate } from "@/lib/calendar-day";

/**
 * Seven days with a dot for complete or partly logged days. Each day is a
 * link to the same page for that date, so the browser's back button and a
 * shared URL both land on the day you were looking at.
 */
export function WeekStrip({ view, path, className }: { view: WeekView; path: string; className?: string }) {
  const arrow =
    "fw-press relative inline-flex size-11 items-center justify-center rounded-full text-primary-700 transition-colors hover:bg-primary-50";
  return (
    <nav
      aria-label="Choose a day"
      className={cn("min-w-0 rounded-card border border-hairline bg-surface px-3 pt-3 pb-3.5 shadow-e2 md:px-4", className)}
    >
      <div className="flex items-center justify-between gap-2">
        {view.previous ? (
          <Link href={dayHref(path, view.previous, view.today)} aria-label="Previous week" className={arrow}>
            <ChevronLeft aria-hidden="true" className="size-5" strokeWidth={2.2} />
          </Link>
        ) : (
          <span className="size-11" aria-hidden="true" />
        )}
        <p className="min-w-0 truncate text-[15px] font-semibold text-ink">{formatDateRange(view.days[0].date, view.days[view.days.length - 1].date)}</p>
        {view.next ? (
          <Link href={dayHref(path, view.next, view.today)} aria-label="Next week" className={arrow}>
            <ChevronRight aria-hidden="true" className="size-5" strokeWidth={2.2} />
          </Link>
        ) : (
          <span className="size-11" aria-hidden="true" />
        )}
      </div>

      <ol className="mt-1 grid grid-cols-7 gap-0.5">
        {view.days.map((day) => {
          const selected = day.date === view.selected;
          const statusText =
            day.status === "complete" ? "complete day" : day.status === "partial" ? "partly logged" : "nothing logged";
          const body = (
            <>
              <span
                className={cn(
                  "text-[11px] font-semibold leading-none min-[360px]:text-[12px]",
                  selected ? "text-white" : day.isToday ? "text-primary-700" : "text-ink-muted"
                )}
              >
                {day.isToday ? "Today" : day.weekday}
              </span>
              <span
                className={cn(
                  "mt-1.5 font-sans text-[17px] font-bold leading-none tabular-nums",
                  selected ? "text-white" : day.isFuture ? "text-ink-muted" : day.isToday ? "text-primary-700" : "text-ink"
                )}
              >
                {day.dayOfMonth}
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  "mt-1.5 size-[7px] rounded-full",
                  day.status === "complete" && (selected ? "bg-white" : "bg-primary-500"),
                  day.status === "partial" && (selected ? "ring-[1.5px] ring-white ring-inset" : "ring-[1.5px] ring-primary-500 ring-inset"),
                  day.status === "none" && "bg-transparent"
                )}
              />
            </>
          );
          const shape = cn(
            "flex min-h-[60px] w-full min-w-0 flex-col items-center justify-start rounded-full pt-2.5 pb-2",
            selected && "bg-primary-700"
          );
          return (
            <li key={day.date} className="flex min-w-0 justify-center">
              {day.isFuture ? (
                <span className={cn(shape, "opacity-70")} aria-label={`${formatLongDate(day.date)}, not yet`}>
                  {body}
                </span>
              ) : (
                <Link
                  href={dayHref(path, day.date, view.today)}
                  aria-current={selected ? "date" : undefined}
                  aria-label={`${day.isToday ? "Today, " : ""}${formatLongDate(day.date)}, ${statusText}`}
                  className={cn(shape, "fw-press transition-colors", !selected && "hover:bg-primary-50")}
                >
                  {body}
                </Link>
              )}
            </li>
          );
        })}
      </ol>

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 px-2 text-xs text-ink-muted">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-[7px] rounded-full bg-primary-500" />
          Complete day
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-[7px] rounded-full ring-[1.5px] ring-inset ring-primary-500" />
          Partly logged
        </span>
      </div>
    </nav>
  );
}
