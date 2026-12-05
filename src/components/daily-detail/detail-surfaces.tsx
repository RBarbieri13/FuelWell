"use client";

import {
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import Link from "next/link";
import { cn } from "@/lib/utils/cn";
import {
  Activity,
  ArrowRight,
  Bike,
  Check,
  ChevronDown,
  Copy,
  Dumbbell,
  Footprints,
  HeartPulse,
  Info,
  Pencil,
  Moon,
  Plus,
  Salad,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Button,
  buttonBaseStyles,
  buttonSizeStyles,
  buttonVariantStyles,
} from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ListCard, listRowClassName } from "@/components/ui/list-card";
import { MintBlock } from "@/components/ui/mint-block";
import { PageHeader } from "@/components/ui/page-header";
import { ProgressMeter } from "@/components/ui/progress-meter";
import { SectionHeader } from "@/components/ui/section-header";
import { Skeleton } from "@/components/ui/skeleton";
import { toneFor, toneStyles, type Tone } from "@/lib/design/tones";
import {
  CalorieBalanceChart,
  type ActivityOutputSignal,
} from "@/components/daily-detail/calorie-balance-chart";
import { DailyReviewSection } from "./daily-review-section";
import {
  activitySignalsDetail,
  pendingActivityValue,
  resolveActivityLogState,
  resolveActivitySource,
  type ActivityLogState,
  type ActivitySource,
} from "./activity-source";
import { usePreviewIdentity, useSessionOwner } from "@/components/auth/preview-identity";
import { FitnessWorkoutManager } from "@/components/daily-detail/fitness-workout-manager";
import { NutritionEditPanel } from "@/components/daily-detail/nutrition-edit-panel";
import { useDayLog } from "@/lib/use-day-log";
import {
  initializeWorkoutLog,
  useWorkoutLog,
  type WorkoutLogPersistence,
} from "@/lib/use-workout-log";
import {
  formatMealType,
  percentOf,
  remaining,
  sumMealItems,
  sumMeals,
  type MacroTargets,
  type MealRecord,
  type MealType,
} from "@/lib/fuelwell-data";
import type { WorkoutEntry } from "@/lib/coach/types";


type ActivityRecord = {
  id: string;
  type: "walk" | "workout" | "mobility" | "recovery";
  title: string;
  subtitle: string;
  time: string;
  duration: string;
  calories: number;
  intensity: string;
  source: "Logged" | "Estimated" | "Planned";
  items: { label: string; value: string; tone: Tone }[];
  icon: LucideIcon;
  workoutHref?: string;
};

const baseActivityLog: ActivityRecord[] = [
  {
    id: "morning-walk",
    type: "walk",
    title: "Morning walk",
    subtitle: "Easy neighborhood loop",
    time: "8:10 AM",
    duration: "24 min",
    calories: 118,
    intensity: "Easy",
    source: "Estimated",
    icon: Footprints,
    items: [
      { label: "Steps", value: "2,850", tone: "neutral" },
      { label: "Pace", value: "Easy", tone: "neutral" },
      { label: "Zone", value: "1", tone: "neutral" },
      { label: "Load", value: "Low", tone: "neutral" },
    ],
  },
  {
    id: "zone-2-ride",
    type: "workout",
    title: "Zone 2 ride",
    subtitle: "Conversational aerobic base",
    time: "5:30 PM",
    duration: "42 min",
    calories: 310,
    intensity: "Easy",
    source: "Planned",
    icon: Bike,
    workoutHref: "/app/workouts/zone-2-ride",
    items: [
      { label: "Time", value: "42 min", tone: "neutral" },
      { label: "Burn", value: "310 kcal", tone: "neutral" },
      { label: "Effort", value: "4/10", tone: "neutral" },
      { label: "Fuel", value: "Due", tone: "lemon" },
    ],
  },
  {
    id: "mobility-reset",
    type: "mobility",
    title: "Mobility reset",
    subtitle: "Hips and upper back",
    time: "Tonight",
    duration: "18 min",
    calories: 55,
    intensity: "Light",
    source: "Planned",
    icon: HeartPulse,
    workoutHref: "/app/workouts/mobility-reset",
    items: [
      { label: "Range", value: "Hips", tone: "neutral" },
      { label: "Cost", value: "Low", tone: "neutral" },
      { label: "Sets", value: "3", tone: "neutral" },
      { label: "Ready", value: "Yes", tone: "neutral" },
    ],
  },
];

const fitnessTargets = {
  activeCalories: 500,
  minutes: 90,
  steps: 8500,
  recovery: 100,
};

function activityFromWorkout(workout: WorkoutEntry): ActivityRecord {
  const category = workout.category.toLowerCase();
  const isCardio = /cardio|run|walk|ride|bike|swim|row|hike|elliptical/.test(category);
  const isMobility = /mobility|yoga|pilates|stretch/.test(category);
  const isStrength = /strength|lift|resistance|weight/.test(category);
  const Icon = isMobility ? HeartPulse : isCardio ? Bike : isStrength ? Dumbbell : Activity;
  const time = new Date(workout.loggedAt).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
  // Sessions logged from a library workout carry ids like
  // "live-<workout-id>-<timestamp>"; recover the detail-page link from them.
  const libraryId = workout.id.match(/^(?:live|workout)-(.+)-\d+$/)?.[1];

  return {
    id: workout.id,
    type: isMobility ? "mobility" : "workout",
    title: workout.name,
    subtitle: workout.notes || workout.category,
    time,
    duration: `${workout.durationMin} min`,
    calories: Math.round(workout.calories ?? 0),
    intensity: workout.met && workout.met >= 7 ? "Hard" : workout.met && workout.met >= 5 ? "Moderate" : "Easy",
    source: workout.source === "coach" ? "Logged" : workout.source === "database" ? "Logged" : "Estimated",
    icon: Icon,
    workoutHref: libraryId ? `/app/workouts/${libraryId}` : undefined,
    items: [
      { label: "Time", value: `${workout.durationMin} min`, tone: "neutral" },
      {
        label: "Burn",
        value: Math.round(workout.calories ?? 0) > 0 ? `${Math.round(workout.calories ?? 0)} kcal` : "—",
        tone: "neutral",
      },
      { label: workout.distanceMiles ? "Miles" : "Type", value: workout.distanceMiles ? workout.distanceMiles.toFixed(1) : workout.category, tone: "neutral" },
      { label: "Source", value: workout.source === "coach" ? "Coach" : workout.source === "database" ? "Plan" : "Manual", tone: "neutral" },
    ],
  };
}

function buildActivityLog({ workouts, includeSamples }: ActivitySource) {
  const logged = workouts.map(activityFromWorkout);
  return includeSamples ? [...logged, ...baseActivityLog] : logged;
}

function useActivitySource(): ActivitySource & {
  persistence: WorkoutLogPersistence;
  logState: ActivityLogState;
} {
  const { workouts, persistence } = useWorkoutLog();
  const preview = usePreviewIdentity();
  const owner = useSessionOwner();
  const source = useMemo(
    () => resolveActivitySource({ preview, owner, persistence, workouts }),
    [preview, owner, persistence, workouts]
  );
  const logState = resolveActivityLogState({ preview, owner, persistence });
  return { ...source, persistence, logState };
}

/**
 * Planned activities have not happened yet, so they are tallied separately —
 * "Active burn" and net calories only count completed (logged/estimated)
 * movement, with planned burn surfaced as an expected-later figure.
 */
function calculateFitnessTotals(activities: ActivityRecord[]) {
  return activities.reduce(
    (total, activity) => {
      const minutes = Number.parseInt(activity.duration, 10) || 0;
      if (activity.source === "Planned") {
        return {
          ...total,
          plannedCalories: total.plannedCalories + activity.calories,
          plannedMinutes: total.plannedMinutes + minutes,
        };
      }
      return {
        ...total,
        calories: total.calories + activity.calories,
        minutes: total.minutes + minutes,
      };
    },
    { calories: 0, minutes: 0, plannedCalories: 0, plannedMinutes: 0 }
  );
}

function activityOutputSignal(activity: ActivityRecord): ActivityOutputSignal {
  return {
    label: activity.title,
    calories: activity.calories,
    tone:
      activity.type === "walk"
        ? "steps"
        : activity.type === "mobility" || activity.type === "recovery"
          ? "mobility"
          : "training",
    detail: `${activity.duration} · ${activity.subtitle} · ${activity.source.toLowerCase()}`,
  };
}

const estimatedSteps = 6420;
const recoveryReadiness = 72;

/**
 * Tints come from the shared tone registry; tags and tiles are ringless
 * (README 7, Badge row), so the registry's inset ring is switched off here.
 */
function toneTint(tone: Tone) {
  return cn(toneStyles[tone].pill, "ring-0");
}

const secondaryButtonSm = cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.sm);
const dangerButtonSm = cn(
  buttonBaseStyles,
  buttonVariantStyles.danger,
  buttonSizeStyles.sm,
  "ring-1 ring-inset ring-hairline-strong"
);
const primaryButtonMd = cn(buttonBaseStyles, buttonVariantStyles.primary, buttonSizeStyles.md);

const PAGE_CLASS = "min-w-0 space-y-4 px-4 pt-2 md:space-y-5 md:px-9 md:py-8";
/** Phone: one column in reading order. lg+: main column plus the 352px summary rail (README 10). */
const SPLIT_CLASS =
  "flex min-w-0 flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_352px] lg:items-start lg:gap-10";
const SPLIT_COLUMN_CLASS = "contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4";

const phoneDailyReviewQuery = "(max-width: 767px)";

function subscribeToPhoneDailyReview(callback: () => void) {
  const query = window.matchMedia(phoneDailyReviewQuery);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

function getPhoneDailyReviewSnapshot() {
  return window.matchMedia(phoneDailyReviewQuery).matches;
}

function getServerPhoneDailyReviewSnapshot() {
  return false;
}

export function FitnessDetailSurface() {
  const activitySource = useActivitySource();
  const { workouts, logState, persistence } = activitySource;
  const activityLog = useMemo(() => buildActivityLog(activitySource), [activitySource]);
  const fitnessTotals = useMemo(() => calculateFitnessTotals(activityLog), [activityLog]);
  const [retrying, setRetrying] = useState(false);
  const retry = () => {
    setRetrying(true);
    void initializeWorkoutLog(true).finally(() => setRetrying(false));
  };

  return (
    <div className={PAGE_CLASS}>
      <PageHeader
        title="Activity detail"
        description="Today's movement · what's counting toward your activity"
      />

      <div className={SPLIT_CLASS}>
        <div className={SPLIT_COLUMN_CLASS}>
          <DetailHero
            className="order-1"
            label="Today's movement"
            title="What makes up today's fitness picture"
            copy="Every logged, planned, or estimated activity signal is shown here so the daily recommendation stays readable and honest."
            href="/app/workouts"
            action="Add workout"
          />

          <section className="order-3 space-y-4">
            {logState === "loading" ? (
              <ActivityLogLoading detail="FuelWell is checking your saved workouts before showing today's activity." />
            ) : logState === "unavailable" ? (
              <ActivityLogUnavailable error={persistence.error} retrying={retrying} onRetry={retry} />
            ) : activityLog.length === 0 ? (
              <EmptyState
                size="inline"
                icon={Activity}
                title="No activity logged today."
                description="Workouts and activities you log will show up here."
                action={{ label: "Add workout", href: "/app/workouts" }}
                className="bg-surface"
              />
            ) : (
              activityLog.map((activity) => <ActivityLogCard key={activity.id} activity={activity} />)
            )}
          </section>

          <div id="edit-activity" className="order-3 scroll-mt-24">
            {logState === "ready" && <FitnessWorkoutManager />}
          </div>
        </div>

        <div className={SPLIT_COLUMN_CLASS}>
          {logState === "ready" && (
            <div className="order-2">
              <FitnessSummaryCards totals={fitnessTotals} />
            </div>
          )}

          <Card padding="sm" className="order-4 space-y-4">
            <SectionHeader
              as="h2"
              title="Activity source check"
              description={
                workouts.length > 0
                  ? `${workouts.length} logged workout${workouts.length === 1 ? "" : "s"} count first. Planned movement stays visible so you can compare what happened with what the coach expected.`
                  : "Logged workouts count first. Planned movement stays visible so you can compare what happened with what the coach expected."
              }
              className="min-w-0"
            />
            <div className="flex flex-wrap gap-2">
              <Link href="/app/daily-review" className={secondaryButtonSm}>
                View full day
                <ArrowRight className="size-3.5" strokeWidth={2.4} />
              </Link>
              <Link href="/app/activity" className={secondaryButtonSm}>
                Fuel timing verdict
                <ArrowRight className="size-3.5" strokeWidth={2.4} />
              </Link>
            </div>
          </Card>

          <section className="order-4 flex gap-3 rounded-card border border-lemon-100 bg-lemon-50 p-4">
            <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-lemon-700" strokeWidth={2} />
            <div className="min-w-0">
              <h2 className="font-sans text-[15px] font-bold leading-snug text-lemon-700">Data honesty</h2>
              <p className="mt-1 text-sm leading-normal text-lemon-700">
                Workout plans and recovery are user-entered examples. Steps and active calories are deterministic estimates until a wearable connection is added.
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export function NutritionDetailSurface({
  meals: initialMeals,
  targets,
}: {
  meals: MealRecord[];
  targets: MacroTargets;
}) {
  const { meals, totals, duplicateMeal, hydrateDayLog, removeMeal } = useDayLog();

  useEffect(() => {
    hydrateDayLog(initialMeals);
  }, [hydrateDayLog, initialMeals]);

  return (
    <div className={PAGE_CLASS}>
      <PageHeader
        title="Nutrition detail"
        description="Today's plate · what's counting toward your score"
      />

      <div className={SPLIT_CLASS}>
        <div className={SPLIT_COLUMN_CLASS}>
          <DetailHero
            className="order-1"
            label="Today's plate"
            title="What makes up today's score"
            copy="If a meal isn't logged here, it isn't counted on the dashboard. Keep it honest and the daily decision stays accurate."
            href="/app/log"
            action="Add food"
          />

          {meals.length === 0 ? (
            <div className="order-3">
              <EmptyLedgerCard
                title="No nutrition inputs yet"
                detail="The dashboard score is blank because there are no meals to inspect. Log one meal and this page becomes the source of truth."
                href="/app/log"
                action="Log first meal"
              />
            </div>
          ) : (
            <section className="order-3 space-y-4">
              {meals.map((meal) => (
                <MealLogCard
                  key={meal.id}
                  meal={meal}
                  onDelete={() => removeMeal(meal.id)}
                  onDuplicate={() => duplicateMeal(meal.id)}
                />
              ))}
              {!meals.some((meal) => meal.mealType === "dinner") && (
                <div className="flex flex-col gap-3 rounded-card border-[1.5px] border-dashed border-primary-200 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <MealIcon mealType="dinner" muted />
                    <div className="min-w-0">
                      <h2 className="font-sans text-[15px] font-semibold leading-snug text-ink">Dinner</h2>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        Not logged yet · {remaining(totals.calories, targets.calories).toLocaleString()} kcal of room left
                      </p>
                    </div>
                  </div>
                  <Link href="/app/log" className={cn(secondaryButtonSm, "shrink-0")}>
                    <Plus className="size-3.5" strokeWidth={2.4} />
                    Add dinner
                  </Link>
                </div>
              )}
            </section>
          )}

          <div className="order-3 min-w-0">
            <NutritionEditPanel />
          </div>
        </div>

        <div className={SPLIT_COLUMN_CLASS}>
          <section className="order-2 grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-2">
            <TargetTile label="Calories" current={totals.calories} target={targets.calories} unit="kcal" tone={toneFor("calories")} />
            <TargetTile label="Protein" current={totals.protein} target={targets.protein} unit="g" tone={toneFor("protein")} />
            <TargetTile label="Carbs" current={totals.carbs} target={targets.carbs} unit="g" tone={toneFor("carbs")} />
            <TargetTile label="Fat" current={totals.fat} target={targets.fat} unit="g" tone={toneFor("fat")} />
          </section>

          <ListCard as="section" className="order-4">
            <DetailLinkRow
              icon={Sparkles}
              title="Full-day ledger"
              detail="See nutrition beside fitness before asking the coach what to do next."
              href="/app/daily-review"
              action="Open daily review"
            />
            <DetailLinkRow
              icon={Activity}
              title="Activity detail"
              detail="Compare food room against planned and logged activity."
              href="/app/fitness"
              action="Open activity detail"
            />
            <DetailLinkRow
              icon={UtensilsCrossed}
              title="Add missing meal"
              detail="Keep the score honest by filling in anything that is not counted yet."
              href="/app/log"
              action="Log food"
            />
          </ListCard>
        </div>
      </div>
    </div>
  );
}

export function DailyReviewSurface({
  meals: initialMeals,
  targets,
}: {
  meals: MealRecord[];
  targets: MacroTargets;
}) {
  const activitySource = useActivitySource();
  const { persistence: workoutPersistence, logState } = activitySource;
  const { meals, hydrateDayLog } = useDayLog();
  const [retrying, setRetrying] = useState(false);
  const retry = () => {
    setRetrying(true);
    void initializeWorkoutLog(true).finally(() => setRetrying(false));
  };
  const isPhone = useSyncExternalStore(
    subscribeToPhoneDailyReview,
    getPhoneDailyReviewSnapshot,
    getServerPhoneDailyReviewSnapshot
  );
  const [overviewExpanded, setOverviewExpanded] = useState(true);
  const [summaryExpandedOverride, setSummaryExpandedOverride] = useState<boolean | null>(null);
  const [detailsExpandedOverride, setDetailsExpandedOverride] = useState<boolean | null>(null);
  const [nutritionExpanded, setNutritionExpanded] = useState(true);
  const [fitnessExpanded, setFitnessExpanded] = useState(true);
  const summaryExpanded = summaryExpandedOverride ?? !isPhone;
  const detailsExpanded = detailsExpandedOverride ?? !isPhone;

  useEffect(() => {
    hydrateDayLog(initialMeals);
  }, [hydrateDayLog, initialMeals]);

  const activityLog = useMemo(() => buildActivityLog(activitySource), [activitySource]);
  const fitnessTotals = useMemo(() => calculateFitnessTotals(activityLog), [activityLog]);
  const activityOutputSignals = useMemo(
    () => activityLog.map(activityOutputSignal),
    [activityLog]
  );
  const totals = sumMeals(meals);
  const netCalories = Math.max(0, totals.calories - fitnessTotals.calories);
  const calorieRoom = remaining(totals.calories, targets.calories);
  const pendingActivity = pendingActivityValue(logState);
  const pendingActivityDetail =
    logState === "loading"
      ? "Checking your saved workouts before counting activity."
      : "Unknown until your saved workouts load.";
  const nextReviewDetail =
    calorieRoom > 0
      ? "Calorie room remains — log or plan dinner next."
      : "The day is fully spent — ask coach what still fits.";

  return (
    <div className={PAGE_CLASS}>
      <PageHeader
        title="Daily review"
        verdict={
          calorieRoom > 0
            ? `${calorieRoom.toLocaleString()} kcal left of the food target.`
            : "The food target is spent for today."
        }
        description="Nutrition + fitness · the full health ledger for today"
      />

      {/* The single primary action on Daily review; everything else steps
          down to secondary pills and row links. */}
      <MintBlock eyebrow="Next step" statement={nextReviewDetail}>
        <Link href="/app/coach" className={cn(primaryButtonMd, "mt-3.5 w-full sm:w-auto")}>
          <Sparkles className="size-3.5" strokeWidth={2.4} />
          Ask coach what to do next
        </Link>
      </MintBlock>

      <DailyReviewSection
        testId="daily-review-overview-section"
        icon={Sparkles}
        eyebrow="Overview"
        title="Today's whole picture"
        description="Calories eaten, calories burned, the room left after activity, and protein — today's headline numbers."
        expanded={overviewExpanded}
        onToggle={() => setOverviewExpanded((value) => !value)}
        collapsedText="Overview collapsed. Expand it to review today's headline, calorie room, burn, and protein status."
      >
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <TargetTile label="Food in" current={totals.calories} target={targets.calories} unit="kcal" tone={toneFor("calories")} href="/app/nutrition" />
          {pendingActivity ? (
            <SimpleSummaryCard
              label="Active burn"
              value={pendingActivity}
              detail={pendingActivityDetail}
              href="/app/fitness"
            />
          ) : (
            <TargetTile
              label="Active burn"
              current={fitnessTotals.calories}
              target={fitnessTargets.activeCalories}
              unit="kcal"
              tone={toneFor("activity")}
              href="/app/fitness"
              footnote={
                fitnessTotals.plannedCalories > 0
                  ? `Completed only · ${fitnessTotals.plannedCalories.toLocaleString()} kcal still planned`
                  : "Completed activity only"
              }
            />
          )}
          <SimpleSummaryCard
            label="Net calories"
            value={pendingActivity ?? netCalories.toLocaleString()}
            detail={
              pendingActivity
                ? `${calorieRoom.toLocaleString()} kcal left of the food target · net waits for your activity log`
                : `${calorieRoom.toLocaleString()} kcal left of the food target · completed burn adds ${fitnessTotals.calories.toLocaleString()} kcal back`
            }
            href="#energy-ledger"
          />
          <TargetTile label="Protein" current={totals.protein} target={targets.protein} unit="g" tone={toneFor("protein")} href="/app/nutrition" />
        </section>
      </DailyReviewSection>

      <DailyReviewSection
        testId="daily-review-summary-section"
        icon={ShieldCheck}
        eyebrow="Daily summary"
        title="What needs attention"
        description="A short read on logged meals, movement signals, and the next place to review."
        expanded={summaryExpanded}
        onToggle={() => setSummaryExpandedOverride((value) => !(value ?? !isPhone))}
        collapsedText="Daily summary collapsed. Expand it to see the meal count, activity count, and next best review."
      >
        <section className="grid gap-3 md:grid-cols-3">
          <SimpleSummaryCard
            label="Logged meals"
            value={`${meals.length}`}
            detail="Meals counted toward today's nutrition."
            href="#nutrition-log"
          />
          <SimpleSummaryCard
            label="Activity entries"
            value={pendingActivity ?? `${activityLog.length}`}
            detail={pendingActivity ? pendingActivityDetail : "Workouts and movement counted today."}
            href="#fitness-log"
          />
          <SimpleSummaryCard
            label="Next best review"
            value={calorieRoom > 0 ? "Dinner" : "Coach"}
            detail={nextReviewDetail}
            href={calorieRoom > 0 ? "/app/log" : "/app/coach"}
          />
        </section>
      </DailyReviewSection>

      <section aria-label="Energy ledger" id="energy-ledger" className="min-w-0 scroll-mt-24">
        <CalorieBalanceChart
          meals={meals}
          targets={targets}
          activityOutputSignals={activityOutputSignals}
          includeSamples={activitySource.includeSamples}
          activityLogState={logState}
        />
      </section>

      <DailyReviewSection
        testId="daily-review-details-section"
        icon={Salad}
        eyebrow="Details"
        title="Nutrition and fitness logs"
        description="Expand only the ledger you need when reviewing or editing the day."
        expanded={detailsExpanded}
        onToggle={() => setDetailsExpandedOverride((value) => !(value ?? !isPhone))}
        collapsedText="Log sections are collapsed. Expand Details when you want to edit meals or activity for this day."
      >
        <section className="grid gap-6 pt-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:gap-5">
          <CollapsibleLogPanel
            id="nutrition-log"
            icon={Salad}
            title="Nutrition log"
            detail={`${meals.length} meal${meals.length === 1 ? "" : "s"} counted today`}
            href="/app/log"
            action="Edit day"
            expanded={nutritionExpanded}
            onToggle={() => setNutritionExpanded((value) => !value)}
          >
            {meals.length === 0 ? (
              <EmptyLedgerCard
                title="No meals logged"
                detail="Log a meal and this side becomes the exact macro ledger."
                href="/app/log"
                action="Add food"
              />
            ) : (
              meals.map((meal) => <MealLogCard key={meal.id} meal={meal} />)
            )}
          </CollapsibleLogPanel>

          <CollapsibleLogPanel
            id="fitness-log"
            icon={Activity}
            title="Fitness log"
            detail={activitySignalsDetail(logState, activityLog.length)}
            href="/app/fitness"
            action="Edit day"
            expanded={fitnessExpanded}
            onToggle={() => setFitnessExpanded((value) => !value)}
          >
            {logState === "loading" ? (
              <ActivityLogLoading detail="FuelWell is checking your saved workouts before showing today's review." />
            ) : logState === "unavailable" ? (
              <ActivityLogUnavailable
                error={workoutPersistence.error}
                retrying={retrying}
                onRetry={retry}
              />
            ) : (
              <div data-testid="workout-log-ready" className="space-y-3">
                {activityLog.length === 0 ? (
                  <EmptyState
                    size="inline"
                    icon={Activity}
                    title="No activity logged today."
                    description="Workouts and activities you log will show up here."
                    action={{ label: "Add workout", href: "/app/workouts" }}
                    className="bg-surface"
                  />
                ) : (
                  activityLog.map((activity) => (
                    <ActivityLogCard key={activity.id} activity={activity} />
                  ))
                )}
              </div>
            )}
          </CollapsibleLogPanel>
        </section>
      </DailyReviewSection>
    </div>
  );
}

function ActivityLogLoading({ detail }: { detail: string }) {
  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-card border border-hairline bg-surface px-4 py-3.5 shadow-e2"
    >
      <Skeleton className="mt-0.5 size-5 shrink-0 rounded-full" />
      <span className="min-w-0">
        <p className="text-sm font-bold text-ink">Loading your activity log...</p>
        <p className="mt-1 text-xs leading-normal text-ink-muted">{detail}</p>
      </span>
    </div>
  );
}

function ActivityLogUnavailable({
  error,
  retrying,
  onRetry,
}: {
  error?: string | null;
  retrying: boolean;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-inner border border-accent-200 bg-accent-50 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
    >
      <span className="flex min-w-0 items-start gap-3">
        <Info aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-accent-700" strokeWidth={2} />
        <span className="min-w-0">
          <p className="text-sm font-bold text-accent-700">Activity log could not load</p>
          <p className="mt-1 text-sm leading-normal text-accent-700">
            Today&apos;s activity is unknown until your saved workouts load.
            {error ? ` ${error}` : ""}
          </p>
        </span>
      </span>
      <Button variant="secondary" size="sm" loading={retrying} onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

function DetailHero({
  label,
  title,
  copy,
  href,
  action,
  className,
}: {
  label: string;
  title: string;
  copy: string;
  href: string;
  action: string;
  className?: string;
}) {
  return (
    <MintBlock as="section" eyebrow={label} className={className}>
      <h2 className="mt-2 type-statement text-ink">{title}</h2>
      <p className="mt-1.5 text-sm leading-normal text-neutral-600">{copy}</p>
      <Link href={href} className={cn(primaryButtonMd, "mt-3.5 w-full whitespace-nowrap sm:w-auto")}>
        <Plus className="size-3.5" strokeWidth={2.4} />
        {action}
      </Link>
    </MintBlock>
  );
}

function FitnessSummaryCards({
  totals,
}: {
  totals: { calories: number; minutes: number };
}) {
  return (
    <section className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-2">
      <TargetTile label="Active calories" current={totals.calories} target={fitnessTargets.activeCalories} unit="kcal" tone={toneFor("activity")} />
      <TargetTile label="Training minutes" current={totals.minutes} target={fitnessTargets.minutes} unit="min" tone={toneFor("workout")} />
      <TargetTile label="Steps" current={estimatedSteps} target={fitnessTargets.steps} unit="steps" tone={toneFor("steps")} />
      <TargetTile label="Readiness" current={recoveryReadiness} target={fitnessTargets.recovery} unit="%" tone={toneFor("readiness")} />
    </section>
  );
}

const STAT_TILE_CLASS =
  "h-full min-w-0 space-y-2 rounded-inner border border-hairline bg-surface px-3 py-3.5 transition-colors";
const STAT_LINK_CLASS = "fw-press group block min-w-0 rounded-inner";

function TargetTile({
  label,
  current,
  target,
  unit,
  tone,
  href,
  footnote,
}: {
  label: string;
  current: number;
  target: number;
  unit: string;
  tone: Tone;
  href?: string;
  footnote?: string;
}) {
  const met = target > 0 && current >= target;
  const unitSuffix = unit === "g" || unit === "%" ? unit : ` ${unit}`;

  const card = (
    <div className={cn(STAT_TILE_CLASS, href && "group-hover:border-primary-200")}>
      {/* The tag wraps under the label when data widens it (e.g. 3-digit
          percentages); a fixed one-line row overflows 2-up tiles at 320px. */}
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <p className="min-w-0 text-xs font-semibold text-ink-muted">{label}</p>
        {/* Over-target is a different state, not a clamped one: it swaps to a
            check + "Met" instead of a percentage that would read as 100%. */}
        <p className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold", toneTint(tone))}>
          {met ? (
            <>
              <Check className="size-3" strokeWidth={3} />
              Met
            </>
          ) : (
            `${percentOf(current, target)}%`
          )}
        </p>
      </div>
      <p className="type-figure text-ink">
        {current.toLocaleString()}
        <span className="font-sans text-xs font-normal text-ink-muted"> {unit}</span>
      </p>
      <p className="text-xs leading-normal text-ink-muted">
        {met
          ? `+${Math.round(current - target).toLocaleString()}${unitSuffix} past the ${target.toLocaleString()}${unitSuffix} target`
          : `${remaining(current, target).toLocaleString()}${unitSuffix} left of ${target.toLocaleString()}${unitSuffix}`}
      </p>
      {footnote ? <p className="text-xs leading-normal text-ink-muted">{footnote}</p> : null}
      <ProgressMeter
        value={current}
        target={target}
        color={toneStyles[tone].meter}
        size="sm"
        label={`${label}: ${current.toLocaleString()}${unitSuffix} of ${target.toLocaleString()}${unitSuffix}`}
      />
    </div>
  );

  if (!href) {
    return card;
  }

  return (
    <Link href={href} aria-label={`${label} — open detail`} className={STAT_LINK_CLASS}>
      {card}
    </Link>
  );
}

function SimpleSummaryCard({
  label,
  value,
  detail,
  href,
}: {
  label: string;
  value: string;
  detail: string;
  href?: string;
}) {
  const card = (
    <div className={cn(STAT_TILE_CLASS, href && "group-hover:border-primary-200")}>
      <p className="min-w-0 text-xs font-semibold text-ink-muted">{label}</p>
      <p className="type-figure text-ink">{value}</p>
      <p className="text-xs leading-normal text-ink-muted">{detail}</p>
    </div>
  );

  if (!href) {
    return card;
  }

  return (
    <Link href={href} aria-label={`${label} — open detail`} className={STAT_LINK_CLASS}>
      {card}
    </Link>
  );
}

function DetailLinkRow({
  icon: Icon,
  title,
  detail,
  href,
  action,
}: {
  icon: LucideIcon;
  title: string;
  detail: string;
  href: string;
  action: string;
}) {
  return (
    <Link href={href} className={cn(listRowClassName(false, true), "group items-start py-3.5")}>
      <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary-700" strokeWidth={2} />
      <span className="min-w-0 flex-1">
        <h2 className="font-sans text-[15px] font-semibold leading-snug text-ink">{title}</h2>
        <span className="mt-0.5 block text-xs leading-normal text-ink-muted">{detail}</span>
        <span className="mt-1.5 block text-[13px] font-bold text-primary-700">{action}</span>
      </span>
      <ArrowRight
        aria-hidden="true"
        className="mt-0.5 size-4 shrink-0 text-primary-700 transition-transform duration-200 ease-out-soft group-hover:translate-x-0.5"
        strokeWidth={2}
      />
    </Link>
  );
}

function ActivityLogCard({ activity }: { activity: ActivityRecord }) {
  const Icon = activity.icon;

  return (
    <ListCard as="section" className="min-w-0">
      <div className="flex min-w-0 items-start gap-3 px-4 py-3.5">
        <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary-700" strokeWidth={2} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h2 className="min-w-0 break-words type-card-title text-ink">{activity.title}</h2>
            <Badge
              variant={activity.source === "Logged" ? "success" : "neutral"}
              size="sm"
              dot={activity.source === "Logged"}
            >
              {activity.source}
            </Badge>
          </div>
          <p className="mt-0.5 text-xs leading-normal text-ink-muted">
            {activity.subtitle} · {activity.time}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="type-figure whitespace-nowrap text-[19px] text-ink">{activity.duration}</p>
          <p className={cn("mt-0.5 whitespace-nowrap text-xs font-semibold", toneStyles[toneFor("activity")].text)}>
            {activity.calories > 0
              ? `${activity.calories.toLocaleString()} active kcal`
              : "burn not estimated"}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 px-4 py-3">
        <Link href="/app/fitness#edit-activity" className={secondaryButtonSm}>
          <Pencil className="size-3.5" strokeWidth={2.4} />
          Edit routine
        </Link>
        {activity.workoutHref && (
          <Link href={activity.workoutHref} className={secondaryButtonSm}>
            Open workout
            <ArrowRight className="size-3.5" strokeWidth={2.4} />
          </Link>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 px-4 py-3 sm:grid-cols-4">
        {activity.items.map((item) => (
          <SmallStat key={`${activity.id}-${item.label}`} {...item} />
        ))}
      </div>
    </ListCard>
  );
}

function MealLogCard({
  meal,
  onDelete,
  onDuplicate,
}: {
  meal: MealRecord;
  onDelete?: () => void;
  onDuplicate?: () => void;
}) {
  const mealTotals = sumMealItems(meal.items);

  return (
    <ListCard as="section" className="min-w-0">
      <div className="flex min-w-0 items-start gap-3 px-4 py-3.5">
        <MealIcon mealType={meal.mealType} />
        <div className="min-w-0 flex-1">
          <h2 className="type-card-title text-ink">{formatMealType(meal.mealType)}</h2>
          <p className="mt-0.5 break-words text-xs leading-normal text-ink-muted">
            {meal.name} · {meal.items.length} item{meal.items.length === 1 ? "" : "s"}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="type-figure whitespace-nowrap text-[19px] text-ink">
            {mealTotals.calories.toLocaleString()}
            <span className="font-sans text-xs font-normal text-ink-muted"> kcal</span>
          </p>
          <p className={cn("mt-0.5 whitespace-nowrap text-xs font-semibold", toneStyles[toneFor("protein")].text)}>
            {mealTotals.protein}g protein
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 px-4 py-3">
        <Link href="/app/log" className={secondaryButtonSm}>
          <Pencil className="size-3.5" strokeWidth={2.4} />
          Edit meal
        </Link>
        <Link href="/app/log" className={secondaryButtonSm}>
          Log another
          <Plus className="size-3.5" strokeWidth={2.4} />
        </Link>
        {onDuplicate && (
          <button type="button" onClick={onDuplicate} className={secondaryButtonSm}>
            <Copy className="size-3.5" strokeWidth={2.4} />
            Duplicate
          </button>
        )}
        {onDelete && (
          <button type="button" onClick={onDelete} className={dangerButtonSm}>
            <Trash2 className="size-3.5" strokeWidth={2.4} />
            Delete
          </button>
        )}
      </div>

      {meal.items.map((item) => (
        <div
          key={item.id}
          className="grid min-w-0 gap-2.5 px-4 py-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:gap-4"
        >
          <div className="min-w-0">
            <p className="break-words text-[15px] font-semibold leading-snug text-ink">{item.name}</p>
            <p className="mt-0.5 text-xs text-ink-muted">
              {item.servings} serving{item.servings === 1 ? "" : "s"}
            </p>
          </div>
          <div className="grid grid-cols-4 gap-1.5 text-center">
            <SmallStat label="kcal" value={item.calories.toLocaleString()} tone={toneFor("calories")} />
            <SmallStat label="Pro" value={`${item.protein}`} tone={toneFor("protein")} />
            <SmallStat label="Carb" value={`${item.carbs}`} tone={toneFor("carbs")} />
            <SmallStat label="Fat" value={`${item.fat}`} tone={toneFor("fat")} />
          </div>
        </div>
      ))}
    </ListCard>
  );
}

function MealIcon({ mealType, muted = false }: { mealType: MealType; muted?: boolean }) {
  // The slot is told by the glyph; colour stays for nutrients and states.
  const Icon =
    mealType === "breakfast"
      ? Sun
      : mealType === "lunch"
        ? Salad
        : mealType === "dinner"
          ? Moon
          : UtensilsCrossed;

  return (
    <Icon
      aria-hidden="true"
      className={cn("mt-0.5 size-5 shrink-0", muted ? "text-ink-muted" : "text-primary-700")}
      strokeWidth={2}
    />
  );
}

function SmallStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: Tone;
}) {
  return (
    // min-w-0 (not a pixel floor): four of these sit in a row inside a 2-up
    // grid at 320px, and any fixed minimum pushes the row past the card.
    <div className={cn("min-w-0 rounded-inner px-1.5 py-2 text-center sm:px-3", toneTint(tone))}>
      <p className="truncate text-sm font-bold">{value}</p>
      <p className="mt-0.5 truncate text-[11px] font-semibold uppercase tracking-[0.06em]">
        {label}
      </p>
    </div>
  );
}

function CollapsibleLogPanel({
  id,
  icon: Icon,
  title,
  detail,
  href,
  action,
  expanded,
  onToggle,
  children,
}: {
  id?: string;
  icon: LucideIcon;
  title: string;
  detail: string;
  href: string;
  action: string;
  expanded: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <section id={id} className="min-w-0 scroll-mt-24">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary-700" strokeWidth={2} />
          <div className="min-w-0">
            <h2 className="type-card-title text-ink">{title}</h2>
            <p className="mt-0.5 text-xs text-ink-muted">{detail}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onToggle}
            className={secondaryButtonSm}
            aria-expanded={expanded}
            aria-controls={id ? `${id}-content` : undefined}
          >
            <ChevronDown
              className={cn(
                "size-3.5 transition-transform duration-200 ease-out-soft",
                expanded && "rotate-180"
              )}
              strokeWidth={2.4}
            />
            {expanded ? "Hide" : "Show"}
          </button>
          <Link href={href} className={secondaryButtonSm}>
            <Pencil className="size-3.5" strokeWidth={2.4} />
            {action}
          </Link>
        </div>
      </div>
      {expanded && (
        <div id={id ? `${id}-content` : undefined} className="mt-3 space-y-3">
          {children}
        </div>
      )}
    </section>
  );
}

function EmptyLedgerCard({
  title,
  detail,
  href,
  action,
}: {
  title: string;
  detail: string;
  href: string;
  action: string;
}) {
  // White, not mint: the page's one mint block is its hero / next step.
  return (
    <EmptyState
      size="inline"
      icon={UtensilsCrossed}
      title={title}
      description={detail}
      action={{ label: action, href }}
      className="bg-surface"
    />
  );
}
