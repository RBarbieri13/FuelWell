"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Chip } from "@/components/ui/chip";
import { SMALL_LINK } from "@/components/dashboard/next-step-mint";
import { cn } from "@/lib/utils/cn";
import type { MacroTargets } from "@/lib/fuelwell-data";
import { dayHref, weekdayLong } from "@/lib/nutrition-week";
import { metricReadout, type ChartMetric, type DaySummary } from "@/lib/progress-view";

const METRICS: Array<{ key: ChartMetric; label: string; solid: string }> = [
  { key: "calories", label: "Calories", solid: "bg-macro-calories" },
  { key: "protein", label: "Protein", solid: "bg-macro-protein" },
  { key: "carbs", label: "Carbs", solid: "bg-macro-carbs" },
  { key: "fat", label: "Fat", solid: "bg-macro-fat" },
];

// The hatch marks a sample day; it is a pattern, not a decorative gradient.
const SAMPLE_BAR =
  "bg-primary-100 bg-[repeating-linear-gradient(135deg,var(--color-primary-200)_0_2px,transparent_2px_7px)]";

const PLOT_H = 168;

/**
 * TDY-11: one bar per day of the page's range, sample days hatched, today
 * solid and outlined. "Macros" opens the per-metric view: chips, a readout of
 * the chosen day against that metric's target, and a link into the day.
 */
export function CaloriesChart({
  days,
  today,
  targets,
  className,
}: {
  days: DaySummary[];
  today: string;
  targets: MacroTargets;
  className?: string;
}) {
  const [detail, setDetail] = useState(false);
  const [metric, setMetric] = useState<ChartMetric>("calories");
  const [selected, setSelected] = useState(today);
  const meta = METRICS.find((item) => item.key === metric)!;
  const target = targets[metric];
  const unit = metric === "calories" ? "kcal" : "g";
  const max = Math.max(target * 1.15, ...days.map((day) => day[metric]), 1);
  const short = days.length <= 7;
  const anySample = days.some((day) => day.source === "sample");
  const chosen = days.find((day) => day.date === selected) ?? days[days.length - 1];
  const readout = chosen ? metricReadout(chosen[metric], target, metric) : null;
  const labelEvery = short ? 1 : Math.ceil(days.length / 4);

  return (
    <section
      aria-labelledby="progress-chart-heading"
      className={cn("min-w-0 rounded-card border border-hairline bg-surface p-4 shadow-e2 md:p-5", className)}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="progress-chart-heading" className="type-card-title text-ink">
          {detail ? `${meta.label} per day` : "Calories per day"}
        </h2>
        <button
          type="button"
          aria-expanded={detail}
          aria-controls="progress-chart-metrics"
          onClick={() => {
            setDetail((open) => !open);
            setMetric("calories");
          }}
          className="fw-press -mr-2 inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full px-2 text-sm font-bold text-primary-700 hover:bg-primary-50"
        >
          {detail ? "Calories only" : "Macros"}
          <ChevronRight aria-hidden="true" className={cn("size-4 transition-transform", detail && "rotate-90")} strokeWidth={2.4} />
        </button>
      </div>

      {detail && (
        <div id="progress-chart-metrics">
          <div role="group" aria-label="Metric" className="mt-2 flex flex-wrap gap-2">
            {METRICS.map((item) => (
              <Chip key={item.key} kind="filter" selected={metric === item.key} onClick={() => setMetric(item.key)}>
                {item.label}
              </Chip>
            ))}
          </div>
          {chosen && readout && (
            <div aria-live="polite" className="mt-4 flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
              <div className="min-w-0">
                <p className="text-[13px] text-ink-muted">
                  {chosen.date === today ? "Today · " : ""}
                  {weekdayLong(chosen.date)} {Number(chosen.date.slice(8))}
                  {chosen.source === "sample" ? " · sample" : ""}
                </p>
                <p className="mt-0.5 flex items-baseline gap-1">
                  <span className="type-hero-figure text-[32px] text-ink">{chosen[metric].toLocaleString("en-US")}</span>
                  <span className="text-[13px] text-ink-muted">{unit}</span>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <p className={cn("text-[13px] font-bold", readout.gap < 0 ? "text-accent-700" : "text-primary-700")}>{readout.text}</p>
                {chosen.date !== today && (
                  <Link href={dayHref("/app/daily-review", chosen.date, today)} className={SMALL_LINK}>
                    Open day
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="relative mt-5" style={{ height: PLOT_H }}>
        <div
          aria-hidden="true"
          className="absolute inset-x-0 border-t-2 border-dashed border-primary-300"
          style={{ bottom: `${(target / max) * 100}%` }}
        />
        <ol
          aria-label={`${meta.label} per day, ${days.length} days`}
          className={cn("absolute inset-0 flex items-end border-b border-hairline-strong", short ? "gap-1.5 md:gap-3" : "gap-px md:gap-0.5")}
        >
          {days.map((day) => {
            const value = day[metric];
            const isToday = day.date === today;
            const height = value > 0 ? Math.max((value / max) * 100, 2) : 0;
            const text = `${isToday ? "Today, " : ""}${weekdayLong(day.date)} ${Number(day.date.slice(8))}: ${
              value > 0 ? `${value.toLocaleString("en-US")} ${unit}` : "nothing logged"
            }${day.source === "sample" ? ", sample day" : ""}`;
            const bar = (
              <span
                className={cn(
                  "relative block w-full",
                  short ? "rounded-t-[8px]" : "rounded-t-[3px]",
                  day.source === "sample" ? SAMPLE_BAR : meta.solid,
                  isToday && value > 0 && "ring-2 ring-inset ring-primary-950",
                  detail && day.date === selected && !isToday && "ring-2 ring-inset ring-primary-950/60",
                )}
                style={{ height: `${height}%` }}
              >
                {short && value > 0 && (
                  <span
                    className={cn(
                      "absolute inset-x-0 text-center text-[11px] font-bold tabular-nums text-ink",
                      height > 30 ? "top-1.5" : "-top-4.5",
                    )}
                  >
                    {value.toLocaleString("en-US")}
                  </span>
                )}
              </span>
            );
            return (
              <li key={day.date} className="flex h-full min-w-0 flex-1 items-end">
                {detail ? (
                  <button
                    type="button"
                    aria-label={text}
                    aria-pressed={day.date === selected}
                    onClick={() => setSelected(day.date)}
                    className="flex h-full w-full items-end"
                  >
                    {bar}
                  </button>
                ) : (
                  <span role="img" aria-label={text} className="flex h-full w-full items-end">
                    {bar}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </div>
      <div className={cn("mt-1.5 flex", short ? "gap-1.5 md:gap-3" : "gap-px md:gap-0.5")} aria-hidden="true">
        {days.map((day, index) => {
          const show = short || (days.length - 1 - index) % labelEvery === 0;
          const isToday = day.date === today;
          return (
            <span
              key={day.date}
              className={cn(
                "min-w-0 flex-1 text-center text-[11px] text-ink-muted",
                !short && "flex justify-center overflow-visible whitespace-nowrap",
                isToday && "font-bold text-ink",
              )}
            >
              {show ? day.label : ""}
            </span>
          );
        })}
      </div>
      {detail ? (
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[12px] text-ink-muted" aria-label="Legend">
          <li className="flex items-center gap-1.5">
            <span aria-hidden="true" className={cn("size-3 rounded-[4px]", meta.solid)} />
            Logged
          </li>
          {anySample && (
            <li className="flex items-center gap-1.5">
              <span aria-hidden="true" className={cn("size-3 rounded-[4px]", SAMPLE_BAR)} />
              Sample day
            </li>
          )}
          <li className="flex items-center gap-1.5 font-bold text-primary-700">
            <span aria-hidden="true" className="w-4 border-t-2 border-dashed border-primary-300" />
            Target {target.toLocaleString("en-US")}
            {metric === "calories" ? "" : "g"}
          </li>
        </ul>
      ) : (
        <p className="mt-3 text-[13px] leading-normal text-ink-muted">
          {anySample ? "Light bars are sample days · " : ""}
          {anySample ? "dashed" : "Dashed"} line is your {targets.calories.toLocaleString("en-US")} target
        </p>
      )}
    </section>
  );
}
