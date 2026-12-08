"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, BarChart3 } from "lucide-react";
import { buttonBaseStyles, buttonSizeStyles, buttonVariantStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { ListCard } from "@/components/ui/list-card";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/utils/cn";
import { BASE_BURN_KCAL } from "@/lib/daily-story";
import { sumMeals, type MacroTargets, type MealRecord } from "@/lib/fuelwell-data";
import {
  buildChartDays,
  macroSegmentsForTotals,
  type BalanceDay,
  type Segment,
  type SegmentTone,
} from "./sample-history";
import type { ActivityLogState } from "./activity-source";

type RangeOption = "1" | "3" | "7" | "14" | "30";

export type ActivityOutputSignal = {
  label: string;
  calories: number;
  tone: Extract<SegmentTone, "steps" | "training" | "mobility">;
  detail: string;
  /** Not done yet: drawn as an outline and left out of the balance. */
  planned?: boolean;
};

const PLOT_HEIGHT = 168;

const TONE_FILL: Record<SegmentTone, string> = {
  protein: "bg-sky-500",
  carbs: "bg-lemon-500",
  fat: "bg-accent-400",
  bmr: "bg-neutral-400",
  steps: "bg-teal-500",
  training: "bg-teal-500",
  mobility: "bg-teal-500",
};

const RANGE_OPTIONS: { label: string; value: RangeOption }[] = [
  { label: "Today", value: "1" },
  { label: "3d", value: "3" },
  { label: "7d", value: "7" },
  { label: "14d", value: "14" },
  { label: "30d", value: "30" },
];

const fmt = (value: number) => Math.round(value).toLocaleString("en-US");
/** Signed figure with a real minus sign, e.g. "−978" or "+43". */
export const signed = (value: number) =>
  `${value > 0 ? "+" : value < 0 ? "−" : ""}${fmt(Math.abs(value))}`;

function total(segments: Segment[]) {
  return segments.reduce((sum, segment) => sum + segment.calories, 0);
}

/** Output that has happened. Planned activity never counts. */
export function countedOutput(day: BalanceDay) {
  return total(day.output.filter((segment) => !segment.planned));
}

export function plannedOutput(day: BalanceDay) {
  return total(day.output.filter((segment) => segment.planned));
}

/** Day balance: food in minus everything burned so far. Planned activity is left out. */
export function balanceOf(day: BalanceDay) {
  return total(day.intake) - countedOutput(day);
}

/**
 * Window averages. A day with no food logged would drag every average down
 * with a zero nobody ate, so unlogged days are skipped.
 */
export function ledgerAverages(days: BalanceDay[]) {
  const logged = days.filter((day) => total(day.intake) > 0);
  if (logged.length === 0) return null;
  const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
  return {
    intake: Math.round(mean(logged.map((day) => total(day.intake)))),
    burn: Math.round(mean(logged.map(countedOutput))),
    balance: Math.round(mean(logged.map(balanceOf))),
  };
}

/**
 * Scale macro-derived segment calories so the intake bar total equals the
 * item-level calorie total the figures above show.
 */
function scaleSegmentsToTotal(segments: Segment[], targetTotal: number): Segment[] {
  const macroTotal = total(segments);
  if (macroTotal <= 0 || targetTotal <= 0) return segments;
  let allocated = 0;
  return segments.map((segment, index) => {
    if (index === segments.length - 1) return { ...segment, calories: Math.max(0, targetTotal - allocated) };
    const scaled = Math.round((segment.calories / macroTotal) * targetTotal);
    allocated += scaled;
    return { ...segment, calories: scaled };
  });
}

/** Today from what is logged. With nothing eaten the intake is empty, never estimated. */
export function buildToday(meals: MealRecord[], activityOutputSignals: ActivityOutputSignal[], todayDate?: string): BalanceDay {
  const totals = sumMeals(meals);
  const done = activityOutputSignals.filter((signal) => !signal.planned).length;
  return {
    id: "today",
    label: "Today",
    dateLabel: "Today",
    ...(todayDate ? { date: todayDate } : {}),
    intake: meals.length > 0 ? scaleSegmentsToTotal(macroSegmentsForTotals(totals), totals.calories) : [],
    output: [
      { label: "Base burn", calories: BASE_BURN_KCAL, tone: "bmr", detail: "Resting metabolic estimate" },
      ...activityOutputSignals,
    ],
    note:
      meals.length > 0
        ? `${meals.length} meal${meals.length === 1 ? "" : "s"} logged and ${done} activity signal${done === 1 ? "" : "s"} counted.`
        : "No food logged yet today.",
  };
}

export function CalorieBalanceChart({
  meals,
  activityOutputSignals = [],
  includeSamples = true,
  activityLogState = "ready",
  todayDate,
}: {
  meals: MealRecord[];
  /** Accepted for older callers; the ledger draws what was eaten, not the target. */
  targets?: MacroTargets;
  activityOutputSignals?: ActivityOutputSignal[];
  includeSamples?: boolean;
  activityLogState?: ActivityLogState;
  todayDate?: string;
}) {
  const [range, setRange] = useState<RangeOption>("7");
  const [showIntake, setShowIntake] = useState(true);
  const [showOutput, setShowOutput] = useState(true);
  const [showBmr, setShowBmr] = useState(true);
  const [showSessions, setShowSessions] = useState(true);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const days = useMemo(
    () => buildChartDays(buildToday(meals, activityOutputSignals, todayDate), includeSamples, todayDate),
    [activityOutputSignals, includeSamples, meals, todayDate]
  );
  const visible = days.slice(-Number(range));
  const hasRealData = meals.length > 0 || activityOutputSignals.length > 0;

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
                : "Calories burned are unknown until your saved workouts load. Try again from the Activity log."
            }
          />
        </div>
      </Card>
    );
  }

  if (!hasRealData) {
    return (
      <Card>
        <LedgerHeading />
        <div className="mt-4">
          {/* White, not mint: the page's one mint block is its next move. */}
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

  const shown = (segment: Segment) =>
    segment.tone === "bmr" ? showBmr : showSessions;
  const barTotal = (day: BalanceDay) =>
    Math.max(
      showIntake ? total(day.intake) : 0,
      showOutput ? total(day.output.filter(shown)) : 0
    );
  const maxTotal = Math.max(1, ...visible.map(barTotal));
  const today = days[days.length - 1];
  const readout = visible.find((day) => day.id === focusId) ?? today;
  const averages = ledgerAverages(visible);
  const open = days.find((day) => day.id === openId) ?? null;
  const fits = visible.length <= 7;

  return (
    <Card>
      <LedgerHeading />

      <SegmentedControl
        label="Ledger window"
        options={RANGE_OPTIONS}
        value={range}
        onValueChange={setRange}
        className="mt-4"
      />

      <div role="group" aria-label="Show on the chart" data-testid="energy-ledger-controls" className="mt-3 flex gap-1.5 sm:gap-2">
        <Chip kind="filter" selected={showIntake} onClick={() => setShowIntake((v) => !v)} data-testid="energy-ledger-intake-toggle" className={LEDGER_CHIP}>
          Intake
        </Chip>
        <Chip kind="filter" selected={showOutput} onClick={() => setShowOutput((v) => !v)} data-testid="energy-ledger-output-toggle" className={LEDGER_CHIP}>
          Output
        </Chip>
        <Chip kind="filter" selected={showBmr} disabled={!showOutput} onClick={() => setShowBmr((v) => !v)} className={LEDGER_CHIP}>
          Base burn
        </Chip>
        <Chip kind="filter" selected={showSessions} disabled={!showOutput} onClick={() => setShowSessions((v) => !v)} className={LEDGER_CHIP}>
          Sessions
        </Chip>
      </div>

      <div data-testid="energy-ledger-content">
        <Readout day={readout} isDefault={focusId === null} />

        <div className={cn("mt-3 min-w-0", !fits && "overflow-x-auto pb-1")}>
          <p aria-hidden="true" className="mb-1 text-[11px] font-semibold text-ink-muted">
            {fmt(maxTotal)} kcal
          </p>
          <div
            className="relative grid items-end gap-1"
            style={{
              gridTemplateColumns: `repeat(${visible.length}, minmax(${fits ? 0 : 30}px, 1fr))`,
            }}
          >
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0" style={{ height: PLOT_HEIGHT }}>
              <span className="absolute inset-x-0 top-0 border-t border-dashed border-hairline-strong" />
              <span className="absolute inset-x-0 top-1/2 border-t border-dashed border-hairline-strong" />
              <span className="absolute inset-x-0 bottom-0 border-t border-hairline-strong" />
            </div>
            {visible.map((day) => (
              <DayColumn
                key={day.id}
                day={day}
                isToday={day.id === "today"}
                selected={day.id === readout.id}
                maxTotal={maxTotal}
                showIntake={showIntake}
                showOutput={showOutput}
                shown={shown}
                compact={!fits}
                onFocus={() => setFocusId(day.id)}
                onOpen={() => setOpenId(day.id)}
              />
            ))}
          </div>
        </div>

        {range === "30" && (
          <AggregateThirtyDayCharts
            days={visible}
            showIntake={showIntake}
            showOutput={showOutput}
            shown={shown}
          />
        )}

        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs font-semibold text-ink-muted">
          {showIntake && <LegendItem tone="protein" label="Protein" />}
          {showIntake && <LegendItem tone="carbs" label="Carbs" />}
          {showIntake && <LegendItem tone="fat" label="Fat" />}
          {showOutput && showBmr && <LegendItem tone="bmr" label="Base burn" />}
          {showOutput && showSessions && <LegendItem tone="training" label="Activity" />}
          {showOutput && showSessions && (
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2.5 rounded-full ring-[1.5px] ring-inset ring-teal-500" />
              Planned
            </span>
          )}
        </div>

        {averages && (
          <dl className="mt-4 grid grid-cols-3 divide-x divide-hairline border-t border-hairline-soft pt-4">
            <Average label="Avg intake" value={fmt(averages.intake)} />
            <Average label="Avg burn" value={fmt(averages.burn)} />
            <Average label="Avg balance" value={signed(averages.balance)} />
          </dl>
        )}
      </div>

      <DayBreakdownSheet day={open} onClose={() => setOpenId(null)} />
    </Card>
  );
}

function LedgerHeading() {
  return (
    <div className="min-w-0">
      <p className="type-eyebrow text-primary-700">Energy ledger</p>
      <h2 className="mt-1.5 type-card-title text-ink md:text-[24px]">Intake and burn by day</h2>
    </div>
  );
}

function Readout({ day, isDefault }: { day: BalanceDay; isDefault: boolean }) {
  const eaten = total(day.intake);
  const burned = countedOutput(day);
  const planned = plannedOutput(day);
  return (
    <div className="mt-3 rounded-inner bg-page px-3.5 py-3" aria-live="polite">
      <p className="text-xs text-ink-muted">
        {day.dateLabel}
        {isDefault && " · tap a day for its breakdown"}
      </p>
      {eaten > 0 ? (
        <p className="mt-0.5">
          <span className="type-figure text-[26px] leading-tight text-ink">{signed(balanceOf(day))}</span>
          <span className="text-sm text-ink-muted"> kcal balance</span>
        </p>
      ) : (
        <p className="mt-0.5 type-figure text-[22px] leading-tight text-ink">No food logged yet</p>
      )}
      <p className="mt-1 text-xs leading-normal text-ink-muted">
        {fmt(eaten)} eaten · {fmt(burned)} burned
        {planned > 0 && ` · ${fmt(planned)} planned not counted`}
      </p>
    </div>
  );
}

function DayColumn({
  day,
  isToday,
  selected,
  maxTotal,
  showIntake,
  showOutput,
  shown,
  compact,
  onFocus,
  onOpen,
}: {
  day: BalanceDay;
  isToday: boolean;
  selected: boolean;
  maxTotal: number;
  showIntake: boolean;
  showOutput: boolean;
  shown: (segment: Segment) => boolean;
  compact: boolean;
  onFocus: () => void;
  onOpen: () => void;
}) {
  const eaten = total(day.intake);
  const output = day.output.filter(shown);
  const logged = eaten > 0;
  const label = logged
    ? `${day.dateLabel}: ${fmt(eaten)} kcal eaten, ${fmt(countedOutput(day))} burned, day balance ${signed(balanceOf(day))} kcal. Open breakdown`
    : `${day.dateLabel}: no food logged, ${fmt(countedOutput(day))} kcal burned. Open breakdown`;
  return (
    <button
      type="button"
      onClick={onOpen}
      onMouseEnter={onFocus}
      onFocus={onFocus}
      aria-label={label}
      className={cn(
        "fw-press relative flex min-w-0 flex-col items-center rounded-[14px] pb-1.5 outline-offset-2 ring-inset",
        selected && isToday && "ring-2 ring-ink",
        selected && !isToday && "ring-1 ring-hairline-strong"
      )}
    >
      <span aria-hidden="true" className={cn("flex w-full items-end justify-center gap-[3px]", !isToday && "opacity-60")} style={{ height: PLOT_HEIGHT }}>
        {/* Reversed so protein sits on top of the intake stack, as the legend reads. */}
        {showIntake &&
          (!logged && isToday ? (
            // Not logged yet: an outline the height of the plot, not an empty gap (NUT-08 mock).
            <span className="h-full w-[38%] max-w-4 rounded-[3px] border-[1.5px] border-dashed border-primary-300 bg-primary-50" />
          ) : (
            <Bar segments={[...day.intake].reverse()} maxTotal={maxTotal} />
          ))}
        {showOutput && <Bar segments={output} maxTotal={maxTotal} />}
      </span>
      <span className={cn("mt-1.5 text-[12px] leading-none", isToday ? "font-bold text-ink" : "text-ink-muted")}>
        {compact ? day.label.slice(0, 1) : day.label}
      </span>
      {!compact && (
        <span className="mt-1 text-[11px] font-bold leading-none tabular-nums text-ink">
          {logged ? signed(balanceOf(day)) : "—"}
        </span>
      )}
    </button>
  );
}

function Bar({ segments, maxTotal }: { segments: Segment[]; maxTotal: number }) {
  const height = (total(segments) / maxTotal) * PLOT_HEIGHT;
  if (height <= 0) return <span className="w-[38%] max-w-4" />;
  return (
    <span className="flex w-[38%] max-w-4 flex-col-reverse gap-[2px]" style={{ height }}>
      {segments.map((segment, index) => (
        <span
          key={index}
          className={cn(
            "w-full rounded-[3px]",
            segment.planned ? "bg-surface ring-[1.5px] ring-inset ring-teal-500" : TONE_FILL[segment.tone]
          )}
          style={{ height: `${(segment.calories / total(segments)) * 100}%`, minHeight: 3 }}
        />
      ))}
    </span>
  );
}

function DayBreakdownSheet({ day, onClose }: { day: BalanceDay | null; onClose: () => void }) {
  const isToday = day?.id === "today";
  const eaten = day ? total(day.intake) : 0;
  const secondary = cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.lg, "flex-1");
  const primary = cn(buttonBaseStyles, buttonVariantStyles.primary, buttonSizeStyles.lg, "flex-1");
  return (
    <Sheet
      open={day !== null}
      onOpenChange={(next) => !next && onClose()}
      eyebrow={day ? `${day.dateLabel} · Day balance` : "Day balance"}
      title={day ? (eaten > 0 ? `${signed(balanceOf(day))} kcal balance` : "No food logged") : ""}
      description={day?.note}
      closeLabel="Close day breakdown"
    >
      {day && (
        <div className="space-y-4">
          <BreakdownList title={`Intake · ${fmt(eaten)} kcal`} segments={day.intake} empty="Nothing eaten yet." />
          <BreakdownList title={`Output · ${fmt(countedOutput(day))} kcal`} segments={day.output} empty="No output counted." />
          <div className="flex flex-wrap gap-2">
            {isToday ? (
              <>
                <Link href="/app/fitness" className={secondary} onClick={onClose}>
                  Today&apos;s output
                </Link>
                <Link href="/app/nutrition" className={primary} onClick={onClose}>
                  Today&apos;s meals
                  <ArrowRight className="size-4" strokeWidth={2.2} />
                </Link>
              </>
            ) : day.date ? (
              <Link href={`/app/nutrition?date=${day.date}`} className={primary} onClick={onClose}>
                Open {day.dateLabel} in Nutrition
                <ArrowRight className="size-4" strokeWidth={2.2} />
              </Link>
            ) : null}
          </div>
        </div>
      )}
    </Sheet>
  );
}

function BreakdownList({ title, segments, empty }: { title: string; segments: Segment[]; empty: string }) {
  return (
    <section>
      <h3 className="type-eyebrow text-primary-700">{title}</h3>
      {segments.length === 0 ? (
        <p className="mt-2 text-sm text-ink-muted">{empty}</p>
      ) : (
        <ListCard as="ul" className="mt-2">
          {segments.map((segment, index) => (
            <li key={index} className="flex min-w-0 items-center gap-3 px-4 py-3">
              <span
                aria-hidden="true"
                className={cn(
                  "size-2.5 shrink-0 rounded-full",
                  segment.planned ? "ring-[1.5px] ring-inset ring-teal-500" : TONE_FILL[segment.tone]
                )}
              />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold text-ink">{segment.label}</span>
                <span className="block text-xs text-ink-muted">
                  {segment.planned ? "Planned, not counted" : segment.detail}
                </span>
              </span>
              <span className="shrink-0 whitespace-nowrap">
                <span className="type-figure text-[19px] text-ink">{fmt(segment.calories)}</span>
                <span className="text-xs text-ink-muted"> kcal</span>
              </span>
            </li>
          ))}
        </ListCard>
      )}
    </section>
  );
}

function LegendItem({ tone, label }: { tone: SegmentTone; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden="true" className={cn("size-2.5 rounded-full", TONE_FILL[tone])} />
      {label}
    </span>
  );
}

function Average({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 px-3 first:pl-0">
      <dt className="text-xs font-semibold text-ink-muted">{label}</dt>
      <dd className="mt-1 type-figure text-[22px] text-ink">{value}</dd>
    </div>
  );
}

// One row of four at 320: the chips share the width on a phone and take
// their natural size from sm up.
const LEDGER_CHIP = "min-w-0 flex-1 shrink px-1.5 text-[12px] sm:flex-none sm:px-3.5 sm:text-[13px]";

function AggregateThirtyDayCharts({
  days,
  showIntake,
  showOutput,
  shown,
}: {
  days: BalanceDay[];
  showIntake: boolean;
  showOutput: boolean;
  shown: (segment: Segment) => boolean;
}) {
  const intake = aggregateSegments(days.flatMap((day) => day.intake));
  const output = aggregateSegments(days.flatMap((day) => day.output.filter((segment) => !segment.planned && shown(segment))));

  return (
    <div className={cn("mt-4 grid gap-3", showIntake && showOutput && "lg:grid-cols-2")}>
      {showIntake && (
        <AggregateChart title="30-day intake aggregate" detail="Protein, carbs, and fat across the full window." segments={intake} />
      )}
      {showOutput && (
        <AggregateChart title="30-day output aggregate" detail="Base burn and completed movement across the full window." segments={output} />
      )}
    </div>
  );
}

function aggregateSegments(segments: Segment[]): Segment[] {
  const totals = new Map<string, Segment>();
  segments.forEach((segment) => {
    const current = totals.get(segment.label);
    totals.set(segment.label, { ...segment, calories: (current?.calories ?? 0) + segment.calories });
  });
  return Array.from(totals.values());
}

function AggregateChart({ title, detail, segments }: { title: string; detail: string; segments: Segment[] }) {
  const max = Math.max(1, ...segments.map((segment) => segment.calories));
  return (
    <div className="min-w-0 rounded-inner bg-page p-4">
      <h3 className="font-sans text-[15px] font-bold text-ink">{title}</h3>
      <p className="mt-1 text-xs leading-normal text-ink-muted">{detail}</p>
      {segments.length === 0 ? (
        <p className="mt-3 rounded-inner bg-surface px-4 py-5 text-center text-xs leading-normal text-ink-muted">
          Nothing in this series over the visible window.
        </p>
      ) : (
        <>
          <p className="mt-2 text-xs text-ink-muted">Bars scaled 0 to {fmt(max)} kcal</p>
          <div className="mt-3 grid gap-3">
            {segments.map((segment) => (
              <div key={`${title}-${segment.label}`} className="grid min-w-0 gap-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <span className="inline-flex items-center gap-2 text-[13px] font-bold text-ink">
                    <span aria-hidden="true" className={cn("size-2.5 rounded-full", TONE_FILL[segment.tone])} />
                    {segment.label}
                  </span>
                  <span className="text-[13px] text-ink-muted">{fmt(segment.calories)} kcal</span>
                </div>
                <div
                  className="h-[9px] overflow-hidden rounded-full bg-track"
                  role="img"
                  aria-label={`${segment.label}: ${fmt(segment.calories)} kcal of a ${fmt(max)} kcal maximum`}
                >
                  <div
                    className={cn("h-full rounded-full", TONE_FILL[segment.tone])}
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
