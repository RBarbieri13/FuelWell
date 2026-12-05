"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowRight, BarChart3, ChevronDown, X } from "lucide-react";
import {
  buttonBaseStyles,
  buttonSizeStyles,
  buttonVariantStyles,
} from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { ListCard } from "@/components/ui/list-card";
import { StatTile } from "@/components/ui/stat-tile";
import { cn } from "@/lib/utils/cn";
import { sumMeals, type MacroTargets, type MealRecord } from "@/lib/fuelwell-data";
import {
  buildChartDays,
  macroSegmentsForTotals,
  type BalanceDay,
  type Segment,
  type SegmentTone,
} from "./sample-history";
import type { ActivityLogState } from "./activity-source";

type BarKind = "intake" | "output";
type RangeOption = 1 | 3 | 7 | 14 | 30;

export type ActivityOutputSignal = {
  label: string;
  calories: number;
  tone: Extract<SegmentTone, "steps" | "training" | "mobility">;
  detail: string;
};

type SelectedBar = {
  day: BalanceDay;
  kind: BarKind;
};

/** Fixed plot band height in px. Bars and gridlines share this scale. */
const PLOT_HEIGHT = 168;

/**
 * Headroom above the plot band, in Tailwind steps (`pt-5` = 20px), shared by
 * the y-axis, the gridline layer, and every day column. The per-bar value label
 * rides just above its bar, and the day strip is a horizontal scroller —
 * `overflow-x: auto` forces `overflow-y` to compute to `auto` as well, so
 * without this reserved band a full-height bar's label is clipped away.
 */
const PLOT_TOP_PAD = "pt-5";
/** Same 20px offset, expressed for the absolutely-positioned gridline layer. */
const PLOT_TOP_OFFSET = "top-5";

const TONE_CLASSES: Record<SegmentTone, string> = {
  protein: "bg-sky-500",
  carbs: "bg-lemon-500",
  fat: "bg-accent-400",
  bmr: "bg-primary-700",
  steps: "bg-primary-400",
  training: "bg-teal-500",
  mobility: "bg-teal-400/70",
};

const TONE_DOTS: Record<SegmentTone, string> = {
  protein: "bg-sky-500",
  carbs: "bg-lemon-500",
  fat: "bg-accent-400",
  bmr: "bg-primary-700",
  steps: "bg-primary-400",
  training: "bg-teal-500",
  mobility: "bg-teal-400/70",
};

const RANGE_OPTIONS: { label: string; value: RangeOption }[] = [
  { label: "Today", value: 1 },
  { label: "3 days", value: 3 },
  { label: "7 days", value: 7 },
  { label: "14 days", value: 14 },
  { label: "30 days", value: 30 },
];

function totalCalories(segments: Segment[]) {
  return segments.reduce((total, segment) => total + segment.calories, 0);
}

/**
 * Segment heights as percentages that always sum to exactly 100. Clamping
 * each segment to a visible minimum independently used to push the stack past
 * the bar's own height, so the largest segment was silently clipped away by
 * the bar's overflow. Flooring first and then renormalising keeps every
 * segment visible *and* inside the painted box.
 */
function segmentHeights(segments: Segment[], total: number) {
  const safeTotal = Math.max(total, 1);
  const floored = segments.map((segment) =>
    Math.max((segment.calories / safeTotal) * 100, 2.5)
  );
  const sum = floored.reduce((a, b) => a + b, 0) || 1;
  return floored.map((value) => (value / sum) * 100);
}

/**
 * Scale macro-derived segment calories so the intake bar total equals the
 * item-level calorie total shown in the overview tiles — both surfaces then
 * report the same "food in" number (grams in each segment stay as logged).
 */
function scaleSegmentsToTotal(segments: Segment[], targetTotal: number): Segment[] {
  const macroTotal = totalCalories(segments);
  if (macroTotal <= 0 || targetTotal <= 0) {
    return segments;
  }
  let allocated = 0;
  return segments.map((segment, index) => {
    if (index === segments.length - 1) {
      return { ...segment, calories: Math.max(0, targetTotal - allocated) };
    }
    const scaled = Math.round((segment.calories / macroTotal) * targetTotal);
    allocated += scaled;
    return { ...segment, calories: scaled };
  });
}

function buildToday(
  meals: MealRecord[],
  targets: MacroTargets,
  activityOutputSignals: ActivityOutputSignal[] = [],
  includeSamples = true
): BalanceDay {
  const totals = sumMeals(meals);
  const hasMeals = meals.length > 0;
  const signalCount = includeSamples && activityOutputSignals.length === 0 ? 3 : activityOutputSignals.length;
  const estimateIntake = !hasMeals && includeSamples;
  const protein = estimateIntake ? Math.round(targets.protein * 0.78) : totals.protein;
  const carbs = estimateIntake ? Math.round(targets.carbs * 0.72) : totals.carbs;
  const fat = estimateIntake ? Math.round(targets.fat * 0.68) : totals.fat;
  const macroSegments = macroSegmentsForTotals({ protein, carbs, fat });

  return {
    id: "today",
    label: "Today",
    dateLabel: "Current day",
    intake: hasMeals ? scaleSegmentsToTotal(macroSegments, totals.calories) : macroSegments,
    output: [
      {
        label: "Base burn",
        calories: 1710,
        tone: "bmr" as const,
        detail: "Resting metabolic estimate",
      },
      ...(activityOutputSignals.length > 0 || !includeSamples
        ? activityOutputSignals
        : [
            {
              label: "Morning walk",
              calories: 118,
              tone: "steps" as const,
              detail: "24 min easy neighborhood loop",
            },
            {
              label: "Zone 2 ride",
              calories: 310,
              tone: "training" as const,
              detail: "42 min conversational aerobic base",
            },
            {
              label: "Mobility reset",
              calories: 55,
              tone: "mobility" as const,
              detail: "18 min hips and upper back",
            },
          ]),
    ],
    note: hasMeals
      ? `${meals.length} meal${meals.length === 1 ? "" : "s"} logged and ${signalCount} activity signal${signalCount === 1 ? "" : "s"} counted.`
      : includeSamples
        ? "Uses starting-plan estimates until meals are logged."
        : "Meals are not logged yet.",
  };
}

export function CalorieBalanceChart({
  meals,
  targets,
  activityOutputSignals = [],
  includeSamples = true,
  activityLogState = "ready",
}: {
  meals: MealRecord[];
  targets: MacroTargets;
  activityOutputSignals?: ActivityOutputSignal[];
  includeSamples?: boolean;
  activityLogState?: ActivityLogState;
}) {
  const [range, setRange] = useState<RangeOption>(7);
  const [showBmr, setShowBmr] = useState(true);
  const [showSessions, setShowSessions] = useState(true);
  const [selectedBar, setSelectedBar] = useState<SelectedBar | null>(null);
  const [previewBar, setPreviewBar] = useState<SelectedBar | null>(null);
  const [intakeExpanded, setIntakeExpanded] = useState(true);
  const [outputExpanded, setOutputExpanded] = useState(true);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const days = useMemo(
    () => buildChartDays(buildToday(meals, targets, activityOutputSignals, includeSamples), includeSamples),
    [activityOutputSignals, includeSamples, meals, targets]
  );
  const hasRealData = meals.length > 0 || activityOutputSignals.length > 0;
  const start = Math.max(0, days.length - range);
  const visibleDays = days.slice(start, start + range);

  // Days render oldest → newest; on a page about today the strip should open
  // with Today in view (swipe left for history), not scrolled to the oldest day.
  useEffect(() => {
    const element = scrollRef.current;
    if (element) {
      element.scrollLeft = element.scrollWidth;
    }
  }, [range, intakeExpanded, outputExpanded]);
  const filteredDays = visibleDays.map((day) => ({
    ...day,
    output: day.output.filter((segment) => {
      if (!showBmr && segment.tone === "bmr") return false;
      if (!showSessions && segment.tone !== "bmr") return false;
      return true;
    }),
  }));
  const maxTotal = Math.max(
    1,
    ...filteredDays.flatMap((day) => [
      ...(intakeExpanded ? [totalCalories(day.intake)] : []),
      ...(outputExpanded ? [totalCalories(day.output)] : []),
    ])
  );
  const hasExpandedSeries = intakeExpanded || outputExpanded;
  const windowLabel = range === 1 ? "Today only" : `Latest ${range}`;

  const clearPreview = useCallback(() => setPreviewBar(null), []);

  // An output bar drawn before the activity log loads would show base burn
  // with no movement, which states a zero-activity day nobody has counted.
  if (activityLogState !== "ready") {
    const loading = activityLogState === "loading";
    return (
      <Card>
        <LedgerHeading />
        <div role="status" className="mt-4">
          <EmptyState
            size="inline"
            icon={BarChart3}
            title={loading ? "Loading your energy ledger..." : "Energy ledger unavailable"}
            description={
              loading
                ? "FuelWell is checking your saved workouts before charting calories burned."
                : "Calories burned are unknown until your saved workouts load. Try again from the Fitness log."
            }
          />
        </div>
      </Card>
    );
  }

  // Controls make no sense with nothing charted: without a single logged
  // meal or activity signal the card explains itself and points at Log.
  if (!hasRealData) {
    return (
      <Card>
        <LedgerHeading />
        <div className="mt-4">
          {/* White, not mint: the page's one mint block is its next step. */}
          <EmptyState
            size="inline"
            icon={BarChart3}
            title="No energy data yet today."
            description="Log a meal or a workout and this becomes a day-by-day comparison of calories eaten against calories burned."
            action={{ label: "Log your first meal", href: "/app/log" }}
            className="bg-surface"
          />
        </div>
      </Card>
    );
  }

  const readout = previewBar ?? selectedBar;
  const readoutSegments = readout
    ? readout.kind === "intake"
      ? readout.day.intake
      : readout.day.output
    : [];

  return (
    <>
      <Card>
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
          <div className="min-w-0">
            <LedgerHeading />
            <p className="mt-1.5 max-w-3xl text-sm leading-normal text-ink-muted">
              Compare calories eaten against calories burned. Each day has an intake bar
              for protein, carbs, and fat, plus an output bar for base burn and movement.
            </p>
          </div>

          <div
            role="group"
            aria-label="Ledger window"
            className="flex flex-wrap gap-2 xl:shrink-0 xl:flex-nowrap"
          >
            {RANGE_OPTIONS.map((option) => (
              <Chip
                key={option.value}
                kind="filter"
                selected={range === option.value}
                onClick={() => setRange(option.value)}
              >
                {option.label}
              </Chip>
            ))}
          </div>
        </div>

        <div
          className="mt-4 grid gap-2 sm:grid-cols-2"
          aria-label="Energy ledger visibility"
          data-testid="energy-ledger-controls"
        >
          <LedgerSeriesToggle
            label="Intake"
            detail="Protein, carbs, and fat"
            expanded={intakeExpanded}
            onClick={() => setIntakeExpanded((value) => !value)}
            tone="intake"
            controlsId={hasExpandedSeries ? "energy-ledger-content" : undefined}
          />
          <LedgerSeriesToggle
            label="Output"
            detail="Base burn and activity"
            expanded={outputExpanded}
            onClick={() => setOutputExpanded((value) => !value)}
            tone="output"
            controlsId={hasExpandedSeries ? "energy-ledger-content" : undefined}
          />
        </div>

        {hasExpandedSeries && (
          <div id="energy-ledger-content" data-testid="energy-ledger-content">
            <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold text-ink">{windowLabel}</p>
                <p className="text-xs text-ink-muted">
                  Tap any bar to pin its full breakdown open.
                </p>
              </div>

              {outputExpanded && (
                <div className="flex flex-wrap gap-2">
                  <FilterButton active={showBmr} onClick={() => setShowBmr((value) => !value)}>
                    Base burn
                  </FilterButton>
                  <FilterButton active={showSessions} onClick={() => setShowSessions((value) => !value)}>
                    Sessions
                  </FilterButton>
                </div>
              )}
            </div>

            {/* Hover / focus readout. It lives outside the horizontal scroller
                so a breakdown is never clipped by the strip's own overflow. */}
            <div
              className="mt-3 min-h-[4.75rem] rounded-inner bg-page px-3.5 py-3"
              aria-live="polite"
            >
              {readout ? (
                <>
                  <p className="text-xs font-semibold text-ink-muted">
                    <span>
                      {readout.day.label} · {readout.kind === "intake" ? "Intake" : "Output"}
                    </span>
                    <span className="mt-0.5 block type-figure text-[26px] text-ink">
                      {totalCalories(readoutSegments).toLocaleString()} kcal
                    </span>
                  </p>
                  <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold text-ink-muted">
                    {readoutSegments.map((segment) => (
                      <span key={segment.label} className="inline-flex items-center gap-1.5">
                        <span
                          aria-hidden="true"
                          className={cn("size-2 rounded-full", TONE_DOTS[segment.tone])}
                        />
                        {segment.label} {segment.calories.toLocaleString()}
                      </span>
                    ))}
                  </p>
                </>
              ) : (
                <p className="text-xs leading-normal text-ink-muted">
                  Hover or focus a bar for its breakdown. Scale runs 0 to{" "}
                  <span>{maxTotal.toLocaleString()}</span> kcal.
                </p>
              )}
            </div>

            {range >= 7 && (
              <p className="mt-3 type-eyebrow text-ink-muted md:hidden">
                Swipe sideways to compare days
              </p>
            )}

            <div className="mt-3 flex min-w-0 gap-2">
              {/* Shared y axis, parked outside the scroller so the scale stays
                  on screen while the day strip pans. */}
              <div aria-hidden="true" className={cn("w-9 shrink-0 sm:w-11", PLOT_TOP_PAD)}>
                <div
                  className="flex flex-col justify-between text-right text-[11px] font-semibold leading-none text-ink-muted"
                  style={{ height: PLOT_HEIGHT }}
                >
                  <span>{maxTotal.toLocaleString()}</span>
                  <span>{Math.round(maxTotal / 2).toLocaleString()}</span>
                  <span>0</span>
                </div>
              </div>

              <div ref={scrollRef} className="min-w-0 flex-1 overflow-x-auto pb-2">
                {/* Column minimums alone size the grid: narrow ranges fit the
                    viewport (no phantom scroll area), wide ranges scroll. The
                    minimum has to clear the column's own content — two 36px
                    bars, an 8px gap, and 16px of column padding — or the bars
                    spill past the track they are supposed to sit inside. */}
                <div
                  className="relative grid items-end gap-2.5"
                  style={{
                    gridTemplateColumns: `repeat(${filteredDays.length}, minmax(${
                      intakeExpanded && outputExpanded ? 100 : 72
                    }px, 1fr))`,
                  }}
                >
                  {/* Gridlines span the whole strip at the same stops as the
                      axis labels — values are being compared across days. */}
                  <div
                    aria-hidden="true"
                    className={cn("pointer-events-none absolute inset-x-0", PLOT_TOP_OFFSET)}
                    style={{ height: PLOT_HEIGHT }}
                  >
                    <span className="absolute inset-x-0 top-0 border-t border-dashed border-hairline-strong" />
                    <span className="absolute inset-x-0 top-1/2 border-t border-dashed border-hairline-strong" />
                    <span className="absolute inset-x-0 bottom-0 border-t border-hairline-strong" />
                  </div>

                  {filteredDays.map((day) => (
                    <DayColumn
                      key={day.id}
                      day={day}
                      maxTotal={maxTotal}
                      onSelect={setSelectedBar}
                      onPreview={setPreviewBar}
                      onPreviewEnd={clearPreview}
                      showIntake={intakeExpanded}
                      showOutput={outputExpanded}
                    />
                  ))}
                </div>
              </div>
            </div>

            {range === 30 && (
              <AggregateThirtyDayCharts
                days={filteredDays}
                showIntake={intakeExpanded}
                showOutput={outputExpanded}
              />
            )}

            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-hairline-soft pt-4 text-xs font-semibold text-ink-muted">
              {intakeExpanded && <LegendItem tone="protein" label="Protein" />}
              {intakeExpanded && <LegendItem tone="carbs" label="Carbs" />}
              {intakeExpanded && <LegendItem tone="fat" label="Fat" />}
              {outputExpanded && <LegendItem tone="bmr" label="Base burn" />}
              {outputExpanded && <LegendItem tone="steps" label="Steps" />}
              {outputExpanded && <LegendItem tone="training" label="Workout" />}
              {outputExpanded && <LegendItem tone="mobility" label="Mobility" />}
            </div>

            <div className={cn("mt-4 grid gap-2", intakeExpanded && outputExpanded ? "sm:grid-cols-3" : "grid-cols-1")}>
              {intakeExpanded && (
                <TrendCard
                  label="Avg intake"
                  value={`${Math.round(average(filteredDays.map((day) => totalCalories(day.intake)))).toLocaleString()} kcal`}
                  detail="Macro calories over visible window"
                />
              )}
              {outputExpanded && (
                <TrendCard
                  label="Avg output"
                  value={`${Math.round(average(filteredDays.map((day) => totalCalories(day.output)))).toLocaleString()} kcal`}
                  detail="Base burn plus visible movement filters"
                />
              )}
              {intakeExpanded && outputExpanded && (
                <TrendCard
                  label="Avg balance"
                  value={`${Math.round(
                    average(filteredDays.map((day) => totalCalories(day.intake) - totalCalories(day.output)))
                  ).toLocaleString()} kcal`}
                  detail="Negative means output exceeded intake"
                />
              )}
            </div>
          </div>
        )}
      </Card>

      {selectedBar && (
        <BarDetailModal selected={selectedBar} onClose={() => setSelectedBar(null)} />
      )}
    </>
  );
}

function LedgerHeading() {
  return (
    <>
      <p className="type-eyebrow text-primary-700">Energy ledger</p>
      <h2 className="mt-2 type-card-title text-[21px] text-ink md:text-[26px]">
        Intake and output by day
      </h2>
    </>
  );
}

function LedgerSeriesToggle({
  label,
  detail,
  expanded,
  onClick,
  tone,
  controlsId,
}: {
  label: string;
  detail: string;
  expanded: boolean;
  onClick: () => void;
  tone: BarKind;
  controlsId?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "fw-press flex min-h-12 w-full min-w-0 items-center justify-between gap-2 rounded-inner px-3.5 py-2 text-left ring-1 ring-inset transition-colors",
        expanded
          ? "bg-surface text-ink ring-hairline-strong hover:bg-primary-50"
          : "bg-page text-ink-muted ring-transparent hover:bg-primary-50"
      )}
      aria-expanded={expanded}
      aria-controls={controlsId}
      aria-label={`${expanded ? "Collapse" : "Expand"} ${label.toLowerCase()} series`}
      data-testid={`energy-ledger-${tone}-toggle`}
    >
      <span className="min-w-0">
        <span className="block text-sm font-bold">
          {expanded ? `Collapse ${label.toLowerCase()}` : `Expand ${label.toLowerCase()}`}
        </span>
        <span className="hidden text-xs text-ink-muted sm:block">{detail}</span>
      </span>
      <ChevronDown
        className={cn(
          "size-5 shrink-0 text-primary-700 transition-transform duration-200 ease-out-soft",
          expanded && "rotate-180"
        )}
        strokeWidth={2}
      />
    </button>
  );
}

function DayColumn({
  day,
  maxTotal,
  onSelect,
  onPreview,
  onPreviewEnd,
  showIntake,
  showOutput,
}: {
  day: BalanceDay;
  maxTotal: number;
  onSelect: (selected: SelectedBar) => void;
  onPreview: (selected: SelectedBar) => void;
  onPreviewEnd: () => void;
  showIntake: boolean;
  showOutput: boolean;
}) {
  const intakeTotal = totalCalories(day.intake);
  const outputTotal = totalCalories(day.output);
  const net = intakeTotal - outputTotal;
  const isToday = day.id === "today";

  return (
    <div
      className={cn(
        "flex min-w-0 flex-col rounded-inner px-2 pb-2 transition-colors duration-200 ease-out-soft hover:bg-page",
        // Reserved headroom keeps the tallest bar's value label inside the
        // scroller's painted box instead of clipped at its top edge.
        PLOT_TOP_PAD
      )}
    >
      <div className="flex items-end justify-center gap-2" style={{ height: PLOT_HEIGHT }}>
        {showIntake && (
          <StackedBar
            label="Intake"
            total={intakeTotal}
            segments={day.intake}
            maxTotal={maxTotal}
            current={isToday}
            onClick={() => onSelect({ day, kind: "intake" })}
            onPreview={() => onPreview({ day, kind: "intake" })}
            onPreviewEnd={onPreviewEnd}
          />
        )}
        {showOutput && (
          <StackedBar
            label="Output"
            total={outputTotal}
            segments={day.output}
            maxTotal={maxTotal}
            current={isToday}
            onClick={() => onSelect({ day, kind: "output" })}
            onPreview={() => onPreview({ day, kind: "output" })}
            onPreviewEnd={onPreviewEnd}
          />
        )}
      </div>
      <div aria-hidden="true" className="mt-1.5 flex justify-center gap-2">
        {showIntake && (
          <span className="w-9 text-center text-[11px] font-semibold uppercase leading-none text-ink-muted">
            In
          </span>
        )}
        {showOutput && (
          <span className="w-9 text-center text-[11px] font-semibold uppercase leading-none text-ink-muted">
            Out
          </span>
        )}
      </div>
      <div className="mt-1.5 text-center">
        <p className={cn("truncate text-xs", isToday ? "font-bold text-ink" : "font-semibold text-ink-muted")}>
          {day.label}
        </p>
        <p
          className={cn(
            "text-xs font-bold",
            net <= 0 ? "text-primary-700" : "text-accent-700"
          )}
        >
          {net <= 0 ? "" : "+"}
          {net.toLocaleString()} net
        </p>
      </div>
    </div>
  );
}

function StackedBar({
  label,
  total,
  segments,
  maxTotal,
  current,
  onClick,
  onPreview,
  onPreviewEnd,
}: {
  label: string;
  total: number;
  segments: Segment[];
  maxTotal: number;
  current: boolean;
  onClick: () => void;
  onPreview: () => void;
  onPreviewEnd: () => void;
}) {
  const heightPercent = Math.max(total > 0 ? 4 : 0, (total / Math.max(maxTotal, 1)) * 100);
  const heights = segmentHeights(segments, total);

  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={onPreview}
      onMouseLeave={onPreviewEnd}
      onFocus={onPreview}
      onBlur={onPreviewEnd}
      className="group relative flex h-full w-9 shrink-0 items-end justify-center rounded-t-check rounded-b-foot"
      aria-haspopup="dialog"
      aria-label={`Open ${label.toLowerCase()} detail with ${total.toLocaleString()} calories`}
    >
      {/* Value rides above the bar, outside its clipped box, so it is never
          swallowed the way an inside-the-bar label would be. */}
      <span
        className={cn(
          "pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-[11px] font-semibold leading-none group-hover:text-ink group-focus-visible:text-ink",
          current ? "text-ink" : "text-ink-muted"
        )}
        style={{ bottom: `calc(${heightPercent}% + 0.3rem)` }}
      >
        {total.toLocaleString()}
      </span>
      {/* Earlier days sit back at 55% so today reads first (README 8.13). */}
      <span
        className={cn(
          "flex w-8 flex-col justify-end overflow-hidden rounded-t-check rounded-b-foot bg-track transition-[height,opacity] duration-500 ease-out-soft group-hover:opacity-100 group-hover:ring-2 group-hover:ring-primary-950",
          !current && "opacity-55"
        )}
        style={{ height: `${heightPercent}%` }}
      >
        {segments.map((segment, index) => (
          <span
            key={`${label}-${segment.label}`}
            className={cn(
              "block w-full",
              TONE_CLASSES[segment.tone],
              index > 0 && "border-t border-white/40"
            )}
            style={{ height: `${heights[index]}%` }}
            title={`${segment.label}: ${segment.calories} calories`}
          />
        ))}
      </span>
    </button>
  );
}

function AggregateThirtyDayCharts({
  days,
  showIntake,
  showOutput,
}: {
  days: BalanceDay[];
  showIntake: boolean;
  showOutput: boolean;
}) {
  const intake = aggregateSegments(days.flatMap((day) => day.intake));
  const output = aggregateSegments(days.flatMap((day) => day.output));

  return (
    <div className={cn("mt-5 grid gap-3", showIntake && showOutput && "lg:grid-cols-2")}>
      {showIntake && (
        <AggregateChart title="30-day intake aggregate" detail="Protein, carbs, and fat across the full window." segments={intake} />
      )}
      {showOutput && (
        <AggregateChart title="30-day output aggregate" detail="Base burn and movement across the full window." segments={output} />
      )}
    </div>
  );
}

function aggregateSegments(segments: Segment[]): Segment[] {
  const totals = new Map<string, Segment>();
  segments.forEach((segment) => {
    const current = totals.get(segment.label);
    totals.set(segment.label, {
      ...segment,
      calories: (current?.calories ?? 0) + segment.calories,
    });
  });
  return Array.from(totals.values());
}

function AggregateChart({
  title,
  detail,
  segments,
}: {
  title: string;
  detail: string;
  segments: Segment[];
}) {
  const max = Math.max(1, ...segments.map((segment) => segment.calories));

  return (
    <div className="min-w-0 rounded-inner bg-page p-4">
      <h3 className="type-card-title text-ink">{title}</h3>
      <p className="mt-1 text-sm leading-normal text-ink-muted">{detail}</p>
      {segments.length === 0 ? (
        <p className="mt-4 rounded-inner bg-surface px-4 py-5 text-center text-xs leading-normal text-ink-muted">
          Nothing in this series over the visible window.
        </p>
      ) : (
      <>
      {/* Every bar below is measured against the same maximum — say what it is
          rather than leaving the widths unscaled. */}
      <p className="mt-3 text-xs text-ink-muted">
        Bars scaled 0 – {max.toLocaleString()} kcal
      </p>
      <div className="mt-4 grid gap-3">
        {segments.map((segment) => (
          <div key={`${title}-${segment.label}`} className="grid min-w-0 gap-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-2 text-[13px] font-bold text-ink">
                <span
                  aria-hidden="true"
                  className={cn("size-2.5 rounded-full", TONE_DOTS[segment.tone])}
                />
                {segment.label}
              </span>
              <span className="text-[13px] text-ink-muted">
                {segment.calories.toLocaleString()} kcal
              </span>
            </div>
            <div
              className="h-[9px] overflow-hidden rounded-full bg-track"
              role="img"
              aria-label={`${segment.label}: ${segment.calories.toLocaleString()} kcal of a ${max.toLocaleString()} kcal maximum`}
            >
              <div
                className={cn("h-full rounded-full transition-[width] duration-600 ease-out-soft", TONE_CLASSES[segment.tone])}
                style={{ width: `${Math.max(4, (segment.calories / max) * 100)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
      </>
      )}
    </div>
  );
}

function FilterButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Chip
      kind="filter"
      selected={active}
      onClick={onClick}
      className={cn(!active && "text-ink-muted line-through")}
    >
      {children}
    </Chip>
  );
}

function BarDetailModal({
  selected,
  onClose,
}: {
  selected: SelectedBar;
  onClose: () => void;
}) {
  const segments = selected.kind === "intake" ? selected.day.intake : selected.day.output;
  const total = totalCalories(segments);
  const isIntake = selected.kind === "intake";
  const heights = segmentHeights(segments, total);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  // Escape closes the pinned breakdown — a modal that only closes by a small
  // corner target is a trap on a phone.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Move focus into the dialog so the close control is the first stop for
  // keyboard and screen-reader users rather than whatever was behind it.
  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  return (
    <div
      className="fw-anim-scrim fixed inset-0 z-50 flex items-center justify-center bg-primary-950/38 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${selected.day.label} ${selected.kind} breakdown`}
        onClick={(event) => event.stopPropagation()}
        className="fw-anim-pop max-h-[88vh] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-popover border border-hairline bg-surface p-5 shadow-e4 [--fw-pop-origin:center] md:p-7"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="type-eyebrow text-primary-700">{selected.day.dateLabel}</p>
            <h2 className="mt-2 type-sheet-title text-ink">
              {selected.day.label} {isIntake ? "intake" : "output"} breakdown
            </h2>
            <p className="mt-1.5 text-sm leading-normal text-ink-muted">{selected.day.note}</p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.icon)}
            aria-label="Close detail"
          >
            <X className="size-[18px]" strokeWidth={2.2} />
          </button>
        </div>

        <div className="mt-5 rounded-inner bg-page p-4">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <p className="type-hero-figure text-[34px] text-ink">{total.toLocaleString()}</p>
            <p className="text-sm text-ink-muted">
              calories in this {isIntake ? "intake" : "output"} bar
            </p>
          </div>
          <div
            className="mt-3.5 flex h-2 gap-0.5 overflow-hidden rounded-full bg-track"
            role="img"
            aria-label={segments
              .map((segment) => `${segment.label} ${segment.calories.toLocaleString()} kcal`)
              .join(", ")}
          >
            {segments.map((segment, index) => (
              <span
                key={segment.label}
                className={TONE_CLASSES[segment.tone]}
                style={{ width: `${heights[index]}%` }}
              />
            ))}
          </div>
        </div>

        <ListCard className="mt-4 shadow-none">
          {segments.map((segment) => (
            <div
              key={segment.label}
              className="flex min-w-0 items-center gap-3 px-4 py-3"
            >
              <span
                aria-hidden="true"
                className={cn("size-2.5 shrink-0 rounded-full", TONE_DOTS[segment.tone])}
              />
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold leading-snug text-ink">{segment.label}</p>
                <p className="mt-0.5 text-xs text-ink-muted">{segment.detail}</p>
              </div>
              <p className="shrink-0 whitespace-nowrap type-figure text-[19px] text-ink">
                {segment.calories.toLocaleString()}
                <span className="font-sans text-xs font-normal text-ink-muted"> kcal</span>
              </p>
            </div>
          ))}
        </ListCard>

        {isIntake && selected.day.id === "today" && (
          <div className="mt-4 rounded-inner bg-page p-4">
            <p className="text-sm font-bold text-ink">Meal detail available below</p>
            <a
              href="#nutrition-log"
              onClick={onClose}
              className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.sm, "mt-2.5")}
            >
              Jump to the nutrition log
              <ArrowRight className="size-3.5" strokeWidth={2.4} />
            </a>
          </div>
        )}
      </div>
    </div>
  );
}

function LegendItem({ tone, label }: { tone: SegmentTone; label: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span
        aria-hidden="true"
        className={cn("size-2.5 shrink-0 rounded-full", TONE_DOTS[tone])}
      />
      {label}
    </span>
  );
}

function TrendCard({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <StatTile label={label} value={value}>
      <p className="mt-1 text-xs leading-normal text-ink-muted">{detail}</p>
    </StatTile>
  );
}

function average(values: number[]) {
  if (!values.length) return 0;
  return values.reduce((total, value) => total + value, 0) / values.length;
}
