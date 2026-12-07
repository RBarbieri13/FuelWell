"use client";

import Link from "next/link";
import { useState } from "react";
import { Activity, ChevronRight, Flag, LayoutGrid, Scale, Target, UtensilsCrossed, type LucideIcon } from "lucide-react";
import { MintBlock } from "@/components/ui/mint-block";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Button } from "@/components/ui/button";
import { Tag } from "@/components/ui/badge";
import { WeightCard } from "@/components/progress/weight-card";
import { LoggingCalendar } from "@/components/progress/logging-calendar";
import { BodyTiles } from "@/components/progress/body-tiles";
import { CaloriesChart } from "@/components/progress/calories-chart";
import { LogWeightSheet } from "@/components/progress/log-weight-sheet";
import { cn } from "@/lib/utils/cn";
import type { MacroTargets, MealRecord } from "@/lib/fuelwell-data";
import { useTodayScore } from "@/lib/today-score";
import { useDayBudget } from "@/lib/use-day-log";
import { useGoalContextStore } from "@/lib/use-goal-context";
import { useDeviceClock } from "@/lib/use-device-clock";
import { useDeviceDays } from "@/lib/use-device-days";
import { useIsNewPreviewUser } from "@/lib/preview-user-kind";
import { useLatestWeight, weighInPoints } from "@/lib/latest-weight";
import { useUnits } from "@/components/settings/use-units";
import { useBodyLog } from "@/lib/use-body-log";
import { useWaistLog } from "@/lib/waist-log";
import { addDays } from "@/lib/nutrition-week";
import { formatMonthDay } from "@/lib/calendar-day";
import {
  LB_PER_KG,
  buildRangeDays,
  daysLogged,
  formatWeight,
  milestones,
  previewHistorySource,
  sampleBody,
  sampleWeights,
  weightSummary,
  weightUnitFor,
  weightVerdict,
  withSampleWeights,
  type BodyPoint,
  type HistorySource,
  type RangeDays,
  type WeightPoint,
} from "@/lib/progress-view";

const RANGES: Array<{ value: `${RangeDays}`; label: string }> = [
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
];

const SAMPLE_GOAL_LB = 175;
// Stable, so the day log is not re-hydrated on every render.
const NO_MEALS: MealRecord[] = [];

function inRange(points: BodyPoint[], today: string, days: number) {
  const start = addDays(today, -(days - 1));
  return points.filter((point) => point.date >= start && point.date <= today);
}

export function ProgressClient({
  scope,
  serverToday,
  history,
  meals: serverMeals,
  targets,
}: {
  scope: string;
  serverToday: string;
  history: HistorySource;
  meals: MealRecord[];
  targets: MacroTargets;
  goal?: string;
}) {
  const { today } = useDeviceClock(serverToday);
  const isPreview = scope === "preview";
  // Lead decision A: only the default sample user gets sample history.
  const newUser = useIsNewPreviewUser() && isPreview;
  const sampleUser = isPreview && !newUser;
  const [range, setRange] = useState<RangeDays>(30);
  const [weightOpen, setWeightOpen] = useState(false);
  const { units } = useUnits();
  const unit = weightUnitFor(units);

  const { meals, totals } = useTodayScore({ serverMeals: newUser ? NO_MEALS : serverMeals, targets });
  // Lead decision B: targets come from the one day budget (Settings included).
  const budget = useDayBudget();
  const { goalPlan, goalPlanLoaded } = useGoalContextStore();
  const dayTargets = budget.loaded ? budget.context.targets : targets;

  const deviceDays = useDeviceDays(newUser, 90, today);
  const source = isPreview ? previewHistorySource(newUser, deviceDays) : history;
  const days = buildRangeDays({ today, days: range, todayTotals: totals, todayMealCount: meals.length, history: source });

  const { entries } = useBodyLog();
  const realWeights: WeightPoint[] = weighInPoints(entries);
  // Lead decision G: the sample user's own weigh-ins join the sample history.
  const weights = sampleUser ? withSampleWeights(sampleWeights(today, 90), realWeights) : realWeights;
  const summary = weightSummary(weights, today, range);
  // Lead decision B: the sheet opens on the same latest weight Today, Profile and Settings show.
  const { weight: latest } = useLatestWeight();
  const lastWeight: WeightPoint | null = latest?.date ? { date: latest.date, lb: latest.lb } : null;
  const lastIsSample = latest?.origin === "sample";
  const goalLb = goalPlanLoaded && goalPlan?.targetWeightKg
    ? Math.round(goalPlan.targetWeightKg * LB_PER_KG)
    : sampleUser
      ? SAMPLE_GOAL_LB
      : null;

  const realWater = entries.filter((entry) => typeof entry.waterMl === "number").map((entry) => ({ date: entry.date, value: (entry.waterMl as number) / 1000 }));
  const realMood = entries.filter((entry) => typeof entry.mood === "number").map((entry) => ({ date: entry.date, value: entry.mood as number }));
  const sampleBodyData = sampleUser ? sampleBody(today) : null;
  const water = inRange(realWater.length || !sampleBodyData ? realWater : sampleBodyData.water, today, range);
  const mood = inRange(realMood.length || !sampleBodyData ? realMood : sampleBodyData.mood, today, range);
  const { entries: waist, save: saveWaist, restore: restoreWaist } = useWaistLog(newUser ? "preview-new" : scope);

  const reached = milestones({ days, weights: summary.points, proteinTarget: dayTargets.protein });
  const logged = daysLogged(days);
  const mealSlots = new Set(meals.map((meal) => meal.mealType)).size;
  const sampleTag = sampleUser ? <Tag variant="warning">Sample</Tag> : null;

  return (
    <div
      className={cn(
        "mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pt-2 pb-6 md:px-8 md:pt-6",
        "lg:grid lg:max-w-none lg:grid-cols-2 lg:items-start lg:gap-[18px] lg:px-9 lg:pt-8",
        "lg:[grid-template-areas:'head_head'_'mint_weight'_'cal_miles'_'body_body'_'chart_chart'_'links_links']",
        "xl:grid-cols-3 xl:[grid-template-areas:'head_head_head'_'mint_weight_weight'_'cal_miles_body'_'chart_chart_links']"
      )}
    >
      <header className="flex min-w-0 flex-col gap-3 md:flex-row md:items-end md:justify-between lg:[grid-area:head]">
        <h1 className="type-display text-ink">Progress</h1>
        <SegmentedControl
          label="Range"
          size="lg"
          value={`${range}` as `${RangeDays}`}
          onValueChange={(value) => setRange(Number(value) as RangeDays)}
          options={RANGES}
          className="w-full md:w-[340px]"
        />
      </header>

      <MintBlock
        as="section"
        aria-label="Weight verdict"
        eyebrow={`Last ${range} days`}
        statement={
          summary.points.length === 0 && logged === 0
            ? "Your progress starts with today."
            : weightVerdict(summary, unit)
        }
        statementClassName="text-[22px]"
        className="lg:self-stretch lg:[grid-area:mint]"
      >
        {sampleTag && <div className="mt-2">{sampleTag}</div>}
        <p className="mt-2.5 text-[13px] text-ink-muted">
          {summary.points.length === 0 && logged === 0
            ? "Log a weigh-in and your meals, and the trend and calendar fill in from your own numbers."
            : `${summary.points.length} weigh-in${summary.points.length === 1 ? "" : "s"}${
                summary.first ? ` since ${formatMonthDay(summary.first.date)}` : ""
              } · ${logged} of ${range} days logged`}
        </p>
        {history.kind === "unavailable" && (
          <p role="status" className="mt-1 text-[13px] text-rose-700">
            Earlier days could not be loaded just now, so only today is counted.
          </p>
        )}
        <Button size="lg" className="mt-4" onClick={() => setWeightOpen(true)} aria-haspopup="dialog">
          <Scale aria-hidden="true" className="size-4" strokeWidth={2.2} />
          Log today&apos;s weight
        </Button>
      </MintBlock>

      <WeightCard summary={summary} goalLb={goalLb} sample={sampleUser} unit={unit} className="lg:self-stretch lg:[grid-area:weight]" />

      <LoggingCalendar days={days} today={today} targetCalories={dayTargets.calories} className="lg:[grid-area:cal]" />

      <section aria-labelledby="progress-milestones-heading" className="min-w-0 lg:[grid-area:miles]">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="progress-milestones-heading" className="type-eyebrow text-primary-700">
            Milestones
          </h2>
          {sampleTag}
        </div>
        <ul className="divide-y divide-hairline overflow-hidden rounded-card border border-hairline bg-surface shadow-e2">
          {reached.firstWeight && (
            <MilestoneRow icon={Flag} title="First weigh-in" detail={`${formatMonthDay(reached.firstWeight.date)} · ${formatWeight(reached.firstWeight.lb, unit)}`} />
          )}
          {reached.meals ? (
            <MilestoneRow icon={UtensilsCrossed} title={`${reached.meals.count} meals logged`} detail={`Reached ${formatMonthDay(reached.meals.date)}`} />
          ) : (
            <MilestoneRow icon={UtensilsCrossed} title="10 meals logged" detail="Not reached in this range yet" />
          )}
          <MilestoneRow icon={Target} title="Protein target met" detail={`${reached.protein.met} of ${reached.protein.of} days`} />
        </ul>
      </section>

      <BodyTiles
        className="lg:[grid-area:body]"
        rangeLabel={`Last ${range} days`}
        weights={summary.points.map((point) => ({ date: point.date, value: point.lb }))}
        water={water}
        mood={mood}
        waist={waist}
        today={today}
        unit={unit}
        units={units}
        onSaveWaist={saveWaist}
        onRestoreWaist={restoreWaist}
      />

      <CaloriesChart days={days} today={today} targets={dayTargets} className="lg:[grid-area:chart]" />

      <ul className="min-w-0 divide-y divide-hairline overflow-hidden rounded-card border border-hairline bg-surface shadow-e2 lg:[grid-area:links]">
        <LinkRow
          href="/app/dashboard"
          icon={LayoutGrid}
          title="Today"
          detail={`${totals.calories.toLocaleString("en-US")} of ${dayTargets.calories.toLocaleString("en-US")} kcal · ${mealSlots} of 4 meals`}
        />
        <LinkRow
          href="/app/fitness"
          icon={Activity}
          title="Fitness and activity"
          detail="Workouts, steps and readiness"
          label="Open Fitness and Activity"
        />
      </ul>

      <LogWeightSheet
        open={weightOpen}
        onOpenChange={setWeightOpen}
        today={today}
        last={lastWeight}
        fallbackLb={latest?.origin === "setup" ? latest.lb : null}
        sample={lastIsSample}
      />
    </div>
  );
}

function Disc({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full text-primary-700 ring-1 ring-inset ring-hairline">
      <Icon className="size-[18px]" strokeWidth={2} />
    </span>
  );
}

function MilestoneRow({ icon, title, detail }: { icon: LucideIcon; title: string; detail: string }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <Disc icon={icon} />
      <div className="min-w-0">
        <p className="text-[15px] font-semibold leading-snug text-ink">{title}</p>
        <p className="text-[13px] leading-snug text-ink-muted">{detail}</p>
      </div>
    </li>
  );
}

function LinkRow({ href, icon, title, detail, label }: { href: string; icon: LucideIcon; title: string; detail: string; label?: string }) {
  return (
    <li>
      <Link href={href} aria-label={label} className="fw-press flex min-h-16 items-center gap-3 px-4 py-3 transition-colors hover:bg-page">
        <Disc icon={icon} />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold leading-snug text-ink">{title}</p>
          <p className="text-[13px] leading-snug text-ink-muted">{detail}</p>
        </div>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-ink" strokeWidth={2.25} />
      </Link>
    </li>
  );
}
