"use client";

import { useId, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Beef,
  ChevronDown,
  Droplet,
  Flame,
  Wheat,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ProgressMeter } from "@/components/ui/progress-meter";
import { SectionHeader } from "@/components/ui/section-header";
import { toneFor, toneStyles } from "@/lib/design/tones";
import { cn } from "@/lib/utils/cn";
import {
  percentOf,
  remaining,
  sumMealItems,
  type MacroTargets,
  type MacroTotals,
  type MealRecord,
} from "@/lib/fuelwell-data";

const MACROS: {
  key: keyof MacroTotals;
  label: string;
  unit: string;
  color: string;
  icon: typeof Flame;
}[] = [
  {
    key: "calories",
    label: "Calories",
    unit: " kcal",
    color: "var(--color-macro-calories)",
    icon: Flame,
  },
  {
    key: "protein",
    label: "Protein",
    unit: "g",
    color: "var(--color-macro-protein)",
    icon: Beef,
  },
  {
    key: "carbs",
    label: "Carbs",
    unit: "g",
    color: "var(--color-macro-carbs)",
    icon: Wheat,
  },
  {
    key: "fat",
    label: "Fat",
    unit: "g",
    color: "var(--color-macro-fat)",
    icon: Droplet,
  },
];

/**
 * Five evenly spaced ticks give the meter an actual 0 → target scale. The
 * midpoint is drawn taller so the eye has one fixed reference to read halves
 * against instead of five identical marks.
 */
const TICKS = [0, 1, 2, 3, 4];

/**
 * Live totals against targets. Reads from the shared day log via props so it
 * updates the instant a meal is added, edited, or removed. Framing stays
 * neutral and forward-looking ("left" / "over"), never "missed" or "failed".
 * Each macro row expands to show which of today's meals contributed to it.
 */
export function TotalsSummary({
  totals,
  targets,
  meals = [],
  targetsLoaded = true,
  targetsNotice = null,
}: {
  totals: MacroTotals;
  targets: MacroTargets;
  meals?: MealRecord[];
  /** False while the member's own targets are not known: totals show without any target. */
  targetsLoaded?: boolean;
  targetsNotice?: string | null;
}) {
  const panelId = useId();
  const [expanded, setExpanded] = useState<keyof MacroTotals | null>(null);
  const nothingLogged = MACROS.every((macro) => totals[macro.key] <= 0);
  const overCount = MACROS.filter(
    (macro) => totals[macro.key] > targets[macro.key]
  ).length;

  if (!targetsLoaded) {
    return (
      <Card className="space-y-4">
        <SectionHeader
          title="Today's totals"
          description="What is logged for the selected day."
          action={<Badge variant="neutral" dot>Targets not loaded</Badge>}
        />
        <p
          role="status"
          className="rounded-inner bg-page px-4 py-3 text-sm leading-normal text-ink-muted"
        >
          {targetsNotice
            ? "Your targets did not load, so totals are shown without them. Refresh to retry."
            : "Loading your targets…"}
        </p>
        <dl className="grid grid-cols-2 gap-2">
          {MACROS.map((macro) => (
            <div key={macro.key} className="min-w-0 rounded-inner border border-hairline bg-surface px-3 py-3">
              <dt className="text-xs font-semibold text-ink-muted">{macro.label}</dt>
              <dd className="mt-1 type-figure text-[21px] text-ink">
                {Math.round(totals[macro.key]).toLocaleString()}
                <span className="ml-0.5 font-sans text-xs text-ink-muted">{macro.unit}</span>
              </dd>
            </div>
          ))}
        </dl>
      </Card>
    );
  }

  return (
    <Card className="space-y-4">
      <SectionHeader
        title="Today's totals"
        description="Live macro math for the selected day. Tap a macro for the meal breakdown."
        action={
          nothingLogged ? (
            <Badge variant="neutral" dot>
              Nothing logged
            </Badge>
          ) : overCount > 0 ? (
            <Badge variant="warning" dot>
              {overCount} over target
            </Badge>
          ) : (
            <Badge variant="success" dot>
              All under target
            </Badge>
          )
        }
      />

      {/* Four-tile status rail: the whole day's over/under read in one glance,
          before the eye has to parse any individual number. */}
      <div
        className="grid grid-cols-2 gap-1.5 min-[420px]:grid-cols-4 lg:grid-cols-2"
        role="img"
        aria-label={MACROS.map((macro) => {
          const current = totals[macro.key];
          const target = targets[macro.key];
          return `${macro.label} ${percentOf(current, target)}% of target${
            current > target ? ", over" : ""
          }`;
        }).join("; ")}
      >
        {MACROS.map((macro) => {
          const current = totals[macro.key];
          const target = targets[macro.key];
          const isOver = current > target;
          return (
            <div
              key={macro.key}
              className={cn(
                "min-w-0 rounded-inner px-2.5 py-2",
                isOver ? "bg-accent-50" : "bg-page"
              )}
            >
              <span
                aria-hidden="true"
                className="flex items-center gap-1.5 text-xs font-semibold text-ink-muted"
              >
                <span
                  className="size-1.5 shrink-0 rounded-full"
                  style={{
                    backgroundColor: isOver
                      ? "var(--color-accent-500)"
                      : macro.color,
                  }}
                />
                <span className="min-w-0 truncate">{macro.label}</span>
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  "mt-1 block type-figure text-[19px]",
                  isOver ? "text-accent-700" : "text-ink"
                )}
              >
                {percentOf(current, target)}%
              </span>
            </div>
          );
        })}
      </div>

      {nothingLogged && (
        <p className="text-sm leading-normal text-ink-muted">
          Nothing logged yet — the bars below show today&apos;s targets for scale.
        </p>
      )}

      <div className="space-y-2">
        {MACROS.map((macro) => {
          const current = totals[macro.key];
          const target = targets[macro.key];
          const percent = percentOf(current, target);
          const left = remaining(current, target);
          const over = current > target ? current - target : 0;
          const Icon = macro.icon;
          const isExpanded = expanded === macro.key;
          // Biggest contributor first: an unsorted list makes the reader scan
          // every row to find what actually moved the number.
          const contributions = meals
            .map((meal) => ({
              id: meal.id,
              name: meal.name,
              amount: Math.round(sumMealItems(meal.items)[macro.key]),
            }))
            .filter((entry) => entry.amount > 0)
            .sort((a, b) => b.amount - a.amount);

          return (
            <div
              key={macro.key}
              className={cn(
                "overflow-hidden rounded-inner p-3 transition-colors duration-200 ease-out-soft",
                over > 0
                  ? "bg-accent-50 ring-1 ring-inset ring-accent-200"
                  : "bg-page"
              )}
            >
              <button
                type="button"
                onClick={() => setExpanded(isExpanded ? null : macro.key)}
                aria-expanded={isExpanded}
                aria-controls={`${panelId}-${macro.key}`}
                aria-label={`${macro.label} breakdown`}
                className="fw-press flex min-h-11 w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-inner text-left md:min-h-0"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Icon
                    aria-hidden="true"
                    className={cn("size-[18px] shrink-0", toneStyles[toneFor(macro.key)].text)}
                    strokeWidth={2}
                  />
                  <span className="min-w-0 truncate text-[15px] font-semibold text-ink">
                    {macro.label}
                  </span>
                  <ChevronDown
                    aria-hidden="true"
                    className={cn(
                      "size-4 shrink-0 text-ink-muted transition-transform duration-200 ease-out-soft",
                      isExpanded && "rotate-180"
                    )}
                    strokeWidth={2}
                  />
                </span>
                <span className="min-w-0 text-right">
                  <span className="block whitespace-nowrap">
                    <span className="type-figure text-[19px] text-ink">
                      {current.toLocaleString()}
                      {macro.unit}
                    </span>
                    <span className="mx-1 text-ink-muted">/</span>
                    <span className="text-sm text-ink-muted">
                      {target.toLocaleString()}
                      {macro.unit}
                    </span>
                  </span>
                  {over > 0 ? (
                    <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-surface px-2 py-0.5 text-xs font-bold text-accent-700">
                      <ArrowUp
                        aria-hidden="true"
                        className="size-3 shrink-0"
                        strokeWidth={3}
                      />
                      {over.toLocaleString()}
                      {macro.unit} over · {percent}%
                    </span>
                  ) : (
                    <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-surface px-2 py-0.5 text-xs font-bold text-ink-muted">
                      <ArrowDown
                        aria-hidden="true"
                        className="size-3 shrink-0"
                        strokeWidth={3}
                      />
                      {left.toLocaleString()}
                      {macro.unit} left · {percent}%
                    </span>
                  )}
                </span>
              </button>

              <div className="mt-2.5">
                <ProgressMeter
                  value={current}
                  target={target}
                  color={macro.color}
                  size="md"
                  label={`${macro.label}: ${current.toLocaleString()}${macro.unit} of ${target.toLocaleString()}${macro.unit} target${
                    over > 0
                      ? `, ${over.toLocaleString()}${macro.unit} over`
                      : `, ${left.toLocaleString()}${macro.unit} left`
                  }`}
                />
                <div aria-hidden="true" className="mt-1 flex justify-between px-px">
                  {TICKS.map((tick) => (
                    <span
                      key={tick}
                      className={cn(
                        "w-px bg-hairline-strong",
                        tick === 2 ? "h-2.5" : "h-1.5"
                      )}
                    />
                  ))}
                </div>
                <div
                  aria-hidden="true"
                  className="mt-0.5 flex items-baseline justify-between gap-2 text-xs text-ink-muted"
                >
                  <span>0</span>
                  <span>
                    {Math.round(target / 2).toLocaleString()}
                  </span>
                  <span className="min-w-0 truncate">
                    {target.toLocaleString()}
                    {macro.unit} target
                  </span>
                </div>
              </div>

              {isExpanded && (
                <div
                  id={`${panelId}-${macro.key}`}
                  className="mt-3 space-y-1.5 border-t border-hairline pt-3"
                >
                  {contributions.length > 0 ? (
                    <>
                      <p className="px-0.5 text-xs font-semibold text-ink-muted">
                        Share of today&apos;s {macro.label.toLowerCase()} · largest
                        first
                      </p>
                      {contributions.map((entry) => {
                        const sharePercent =
                          current > 0
                            ? Math.min(100, Math.round((entry.amount / current) * 100))
                            : 0;
                        return (
                          <div
                            key={entry.id}
                            className="rounded-inner bg-surface px-3 py-2"
                          >
                            <div className="flex items-baseline justify-between gap-3">
                              <p className="min-w-0 truncate text-sm font-semibold text-ink">
                                {entry.name}
                              </p>
                              <p className="shrink-0 text-sm font-bold text-ink">
                                {entry.amount.toLocaleString()}
                                {macro.unit}
                                <span className="ml-1.5 text-xs font-normal text-ink-muted">
                                  {sharePercent}%
                                </span>
                              </p>
                            </div>
                            <div
                              role="img"
                              aria-label={`${entry.name}: ${sharePercent}% of today's ${macro.label.toLowerCase()}`}
                              className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-track"
                            >
                              <div
                                className="h-full rounded-full transition-[width] duration-600 ease-out-soft"
                                style={{
                                  width: `${sharePercent}%`,
                                  backgroundColor: macro.color,
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </>
                  ) : (
                    <p className="px-1 text-sm text-ink-muted">
                      Nothing logged toward {macro.label.toLowerCase()} yet.
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
