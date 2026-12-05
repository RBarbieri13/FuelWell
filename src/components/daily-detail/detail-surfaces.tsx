"use client";

import {
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { cn } from "@/lib/utils/cn";
import {
  Activity,
  ArrowRight,
  BarChart3,
  CalendarDays,
  MessageSquare,
  Target,
  Utensils,
  Check,
  ChevronDown,
  ChevronRight,
  Info,
  Pencil,
  Moon,
  Plus,
  Salad,
  Sun,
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
import { EmptyState } from "@/components/ui/empty-state";
import { ListCard, listRowClassName } from "@/components/ui/list-card";
import { MintBlock } from "@/components/ui/mint-block";
import { Skeleton } from "@/components/ui/skeleton";
import { toneFor, toneStyles, type Tone } from "@/lib/design/tones";
import {
  CalorieBalanceChart,
  type ActivityOutputSignal,
} from "@/components/daily-detail/calorie-balance-chart";
import { WeekStrip } from "./week-strip";
import { nextSlotFor, useLocalHour } from "./nutrition-detail";
import { BASE_BURN_KCAL, buildDailyStory, foodAfterActivity } from "@/lib/daily-story";
import { pastDayVerdict, sortMealsBySlot } from "@/lib/nutrition-day";
import type { DayView } from "@/lib/nutrition-day-view";
import { weekdayLong } from "@/lib/nutrition-week";
import {
  activitySignalsDetail,
  pendingActivityValue,
} from "./activity-source";
import { useDayLog } from "@/lib/use-day-log";
import {
  initializeWorkoutLog,
} from "@/lib/use-workout-log";
import {
  formatMealType,
  sumMealItems,
  sumMeals,
  type MacroTargets,
  type MealRecord,
  type MealType,
} from "@/lib/fuelwell-data";
import {
  buildActivityLog,
  calculateFitnessTotals,
  useActivitySource,
  type ActivityRecord,
} from "./activity-log";
import { MovementPage } from "@/components/movement/movement-page";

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
    planned: activity.source === "Planned",
  };
}


/**
 * Tints come from the shared tone registry; tags and tiles are ringless
 * (README 7, Badge row), so the registry's inset ring is switched off here.
 */
function toneTint(tone: Tone) {
  return cn(toneStyles[tone].pill, "ring-0");
}

const secondaryButtonSm = cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.sm);
const primaryButtonMd = cn(buttonBaseStyles, buttonVariantStyles.primary, buttonSizeStyles.md);
const secondaryButtonMd = cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.md);

const PAGE_CLASS = "min-w-0 space-y-4 px-4 pt-2 md:space-y-5 md:px-9 md:py-8";

export function FitnessDetailSurface() {
  return <MovementPage view="totals" />;
}

export { NutritionDetailSurface } from "./nutrition-detail";

export function DailyReviewSurface({
  meals: initialMeals,
  targets,
  view,
}: {
  meals: MealRecord[];
  targets: MacroTargets;
  /** Week strip and the selected day. Omitted, the page shows today with no strip. */
  view?: DayView & { failed?: boolean };
}) {
  const activitySource = useActivitySource();
  const { persistence: workoutPersistence, logState } = activitySource;
  const { meals: live, hydrateDayLog, persistence } = useDayLog();
  // Until the day log answers, the meals the server read stand in.
  const meals = persistence?.mode === "unknown" ? initialMeals : live;
  const hour = useLocalHour();
  const [retrying, setRetrying] = useState(false);
  const retry = () => {
    setRetrying(true);
    void initializeWorkoutLog(true).finally(() => setRetrying(false));
  };
  const [open, setOpen] = useState<{ ledger: boolean; meals: boolean; activity: boolean }>({
    ledger: false,
    meals: false,
    activity: false,
  });
  const toggle = (key: keyof typeof open) => setOpen((value) => ({ ...value, [key]: !value[key] }));

  useEffect(() => {
    hydrateDayLog(initialMeals);
  }, [hydrateDayLog, initialMeals]);

  const activityLog = useMemo(() => buildActivityLog(activitySource), [activitySource]);
  const fitnessTotals = useMemo(() => calculateFitnessTotals(activityLog), [activityLog]);
  const activityOutputSignals = useMemo(() => activityLog.map(activityOutputSignal), [activityLog]);
  const totals = sumMeals(meals);
  const pendingActivity = pendingActivityValue(logState);
  const known = pendingActivity === null;
  const done = activityLog.filter((activity) => activity.source !== "Planned");
  const planned = activityLog.filter((activity) => activity.source === "Planned");
  const sortedMeals = sortMealsBySlot(meals);
  const noFood = meals.length === 0;
  const story = buildDailyStory({
    meals,
    targets,
    nextSlot: nextSlotFor(meals, hour),
    activityDone: done.map((activity) => ({ title: activity.title, calories: activity.calories })),
    activityPlanned: planned.map((activity) => ({ title: activity.title, calories: activity.calories })),
    activityKnown: known,
  });
  const energy = {
    eaten: totals.calories,
    activityDone: fitnessTotals.calories,
    activityPlanned: fitnessTotals.plannedCalories,
    baseBurn: BASE_BURN_KCAL,
  };
  const mealSlots = sortedMeals.map((meal) => formatMealType(meal.mealType));
  const ActionIcon = story.next.action.icon === "plan" ? CalendarDays : story.next.action.icon === "ideas" ? Utensils : Plus;

  if (view?.past) {
    return <PastReviewDay targets={targets} view={view} />;
  }

  const ledger = (
    <section aria-label="Energy ledger" id="energy-ledger" className="min-w-0 scroll-mt-24">
      <CalorieBalanceChart
        meals={meals}
        activityOutputSignals={activityOutputSignals}
        includeSamples={activitySource.includeSamples}
        activityLogState={logState}
        todayDate={view?.week.today}
      />
    </section>
  );

  return (
    <div className={PAGE_CLASS}>
      <ReviewHeader verdict={story.verdict} />

      <div className="flex min-w-0 flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,8fr)_minmax(0,7fr)] lg:items-start lg:gap-8">
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
          {view && (
            <div className="order-1">
              <WeekStrip view={view.week} path="/app/daily-review" />
            </div>
          )}

          {(story.wentWell.length > 0 || story.fix) && (
            <section aria-label="How the day went" className="order-3 min-w-0 rounded-card border border-hairline bg-surface px-4 shadow-e2 md:px-5">
              <ul className="divide-y divide-hairline-soft">
                {story.wentWell.map((line, index) => (
                  <li key={line.text} className="flex gap-3 py-3.5">
                    <span aria-hidden="true" className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-700 text-white">
                      <Check className="size-3.5" strokeWidth={3} />
                    </span>
                    <div className="min-w-0">
                      {index === 0 && <p className="mb-1 type-eyebrow text-primary-700">Went well</p>}
                      <p className="text-[15px] leading-snug text-ink">{line.text}</p>
                      {line.detail && <p className="mt-0.5 text-xs text-ink-muted">{line.detail}</p>}
                    </div>
                  </li>
                ))}
                {story.fix && (
                  <li className="flex gap-3 py-3.5">
                    <span aria-hidden="true" className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-sky-50 text-sky-700">
                      <Target className="size-3.5" strokeWidth={2.4} />
                    </span>
                    <div className="min-w-0">
                      <p className="mb-1 type-eyebrow text-primary-700">One thing to fix</p>
                      <p className="text-[15px] leading-snug text-ink">{story.fix}</p>
                    </div>
                  </li>
                )}
              </ul>
            </section>
          )}

          <MintBlock as="section" aria-label="Next move" className={cn(noFood ? "order-2" : "order-4", "md:flex md:flex-wrap md:items-center md:justify-between md:gap-x-4")}>
            <div className="min-w-0 md:flex-1 md:basis-56">
              <p className="type-eyebrow text-primary-700">{story.next.eyebrow}</p>
              <p className="mt-2 type-statement text-ink">{story.next.statement}</p>
            </div>
            <div className="mt-3.5 flex flex-wrap gap-2">
              <Link href={story.next.action.href} className={cn(primaryButtonMd, "flex-1 whitespace-nowrap sm:flex-none")}>
                <ActionIcon className="size-4" strokeWidth={2.2} />
                {story.next.action.label}
              </Link>
              <Link href="/app/coach" className={cn(secondaryButtonMd, "whitespace-nowrap")}>
                <MessageSquare className="size-4" strokeWidth={2.2} />
                Ask Coach
              </Link>
            </div>
          </MintBlock>

          <ListCard className="order-5">
            <div className="lg:hidden">
              <DisclosureRow
                icon={BarChart3}
                title="Energy ledger"
                meta="Intake and burn, last 7 days"
                expanded={open.ledger}
                controls="energy-ledger-panel"
                onToggle={() => {
                  if (!open.ledger) {
                    requestAnimationFrame(() =>
                      document.getElementById("energy-ledger-panel")?.scrollIntoView({ behavior: "smooth", block: "start" })
                    );
                  }
                  toggle("ledger");
                }}
              />
            </div>
            <div>
              <DisclosureRow
                icon={Salad}
                title="Meals"
                meta={
                  meals.length === 0
                    ? "Nothing logged yet"
                    : `${meals.length} logged · ${totals.calories.toLocaleString()} kcal · ${mealSlots.join(", ")}`
                }
                expanded={open.meals}
                controls="nutrition-log"
                onToggle={() => toggle("meals")}
              />
              <div id="nutrition-log" hidden={!open.meals} className="scroll-mt-24 border-t border-hairline-soft">
                <ul className="divide-y divide-hairline-soft">
                  {meals.length === 0 && (
                    <li className="px-4 py-3.5 text-sm text-ink-muted">Nothing logged yet today.</li>
                  )}
                  {sortedMeals.map((meal) => (
                    <li key={meal.id}>
                      <MealRow meal={meal} />
                    </li>
                  ))}
                  <li>
                    <Link href={meals.length === 0 ? "/app/log" : "/app/nutrition"} className={cn(listRowClassName(false, true), "py-3.5")}>
                      {meals.length === 0 ? (
                        <Plus aria-hidden="true" className="size-5 shrink-0 text-primary-700" strokeWidth={2} />
                      ) : (
                        <Salad aria-hidden="true" className="size-5 shrink-0 text-primary-700" strokeWidth={2} />
                      )}
                      <span className="min-w-0 flex-1 text-[15px] font-semibold text-primary-700">
                        {meals.length === 0 ? "Log a meal" : "Open nutrition detail"}
                      </span>
                      <ChevronRight aria-hidden="true" className="size-[18px] shrink-0 text-primary-700" strokeWidth={2} />
                    </Link>
                  </li>
                </ul>
              </div>
            </div>
            <div>
              <DisclosureRow
                icon={Activity}
                title="Activity"
                meta={
                  known
                    ? `${done.length} done · ${planned.length} planned · ${fitnessTotals.calories.toLocaleString()} kcal burned`
                    : activitySignalsDetail(logState, activityLog.length)
                }
                expanded={open.activity}
                controls="fitness-log"
                onToggle={() => toggle("activity")}
              />
              <div id="fitness-log" hidden={!open.activity} className="scroll-mt-24 space-y-3 border-t border-hairline-soft pt-3 pb-4">
                {/* Content is rebuilt by the activity owner; here it only loses the card-in-card nesting. */}
                <p className="px-4 text-xs text-ink-muted">{activitySignalsDetail(logState, done.length)}</p>
                {logState === "loading" ? (
                  <ActivityLogLoading detail="FuelWell is checking your saved workouts before showing today's review." />
                ) : logState === "unavailable" ? (
                  <ActivityLogUnavailable error={workoutPersistence.error} retrying={retrying} onRetry={retry} />
                ) : (
                  <div data-testid="workout-log-ready" className="divide-y divide-hairline-soft">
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
                      activityLog.map((activity) => <ActivityLogCard key={activity.id} activity={activity} flat />)
                    )}
                  </div>
                )}
              </div>
            </div>
          </ListCard>
        </div>

        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
          {/* With no food logged the first move leads and only two figures show (NUT-08). */}
          <section aria-label="Today in figures" className={cn("grid grid-cols-2 gap-3", noFood ? "order-3" : "order-2")}>
            {noFood ? (
              <FigureTile label="Food in" value="—" unit="not logged" href="/app/nutrition" />
            ) : (
              <>
                <FigureTile
                  label="Food in"
                  value={totals.calories.toLocaleString()}
                  unit={`/ ${targets.calories.toLocaleString()} kcal`}
                  meter={{ value: totals.calories, target: targets.calories, color: "var(--color-macro-calories)" }}
                  href="/app/nutrition"
                />
                <FigureTile
                  label="Protein"
                  value={Math.round(totals.protein).toLocaleString()}
                  unit={`/ ${targets.protein.toLocaleString()} g`}
                  meter={{ value: totals.protein, target: targets.protein, color: "var(--color-macro-protein)" }}
                  href="/app/nutrition"
                />
              </>
            )}
            <FigureTile
              label="Active burn"
              value={pendingActivity ?? fitnessTotals.calories.toLocaleString()}
              unit={known ? "kcal done" : undefined}
              detail={
                known
                  ? fitnessTotals.plannedCalories > 0
                    ? `${fitnessTotals.plannedCalories.toLocaleString()} kcal still planned`
                    : "Nothing else planned"
                  : logState === "loading"
                    ? "Checking your saved workouts before counting activity."
                    : "Unknown until your saved workouts load."
              }
              href="/app/fitness"
            />
            {!noFood && (
              <FigureTile
                label="Food after activity"
                value={pendingActivity ?? foodAfterActivity(energy).toLocaleString()}
                unit={known ? "kcal" : undefined}
                detail={
                  known
                    ? `${totals.calories.toLocaleString()} eaten minus ${fitnessTotals.calories.toLocaleString()} burned`
                    : "Waits for your activity log."
                }
              />
            )}
          </section>

          <div id="energy-ledger-panel" className={cn("order-6 min-w-0", !open.ledger && "hidden lg:block")}>
            {ledger}
          </div>
        </div>
      </div>
    </div>
  );
}

function PastReviewDay({ targets, view }: { targets: MacroTargets; view: DayView & { failed?: boolean } }) {
  const past = view.past!;
  const weekday = weekdayLong(view.week.selected);
  const logged = past.totals.calories > 0;
  return (
    <div className={PAGE_CLASS}>
      <ReviewHeader verdict={view.failed ? `${weekday} could not load.` : pastDayVerdict(weekday, past.totals, targets, logged)} />
      <div className="grid min-w-0 gap-4 lg:grid-cols-2 lg:items-start lg:gap-8">
        <WeekStrip view={view.week} path="/app/daily-review" />
        {!view.failed && (
          <section aria-label={`${weekday} in figures`} className="grid grid-cols-2 gap-3">
            <FigureTile
              label="Food in"
              value={past.totals.calories.toLocaleString()}
              unit={`/ ${targets.calories.toLocaleString()} kcal`}
              meter={{ value: past.totals.calories, target: targets.calories, color: "var(--color-macro-calories)" }}
            />
            <FigureTile
              label="Protein"
              value={Math.round(past.totals.protein).toLocaleString()}
              unit={`/ ${targets.protein.toLocaleString()} g`}
              meter={{ value: past.totals.protein, target: targets.protein, color: "var(--color-macro-protein)" }}
            />
          </section>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Link href={`/app/nutrition?date=${view.week.selected}`} className={secondaryButtonMd}>
          Open {weekday} in Nutrition
          <ArrowRight className="size-4" strokeWidth={2.2} />
        </Link>
        <Link href="/app/daily-review" className={secondaryButtonMd}>
          Back to today
        </Link>
      </div>
      <p className="text-sm leading-normal text-ink-muted">
        {weekday} is read-only and shows food only. Only today can be logged or changed for now.
      </p>
    </div>
  );
}

/** Daily review leads with its story: the verdict is a serif statement (mock NUT-03), not the sans verdict line. */
function ReviewHeader({ verdict }: { verdict: string }) {
  return (
    <header className="min-w-0">
      <h1 className="type-display text-ink">Daily review</h1>
      <p className="mt-2.5 type-statement text-[22px] text-ink">{verdict}</p>
    </header>
  );
}

function FigureTile({
  label,
  value,
  unit,
  detail,
  meter,
  href,
}: {
  label: string;
  value: string;
  unit?: string;
  detail?: string;
  meter?: { value: number; target: number; color: string };
  href?: string;
}) {
  const body = (
    <div className={cn("h-full min-w-0 rounded-card border border-hairline bg-surface px-3.5 py-3.5 shadow-e2 md:px-4", href && "transition-colors group-hover:border-primary-200")}>
      <p className="text-[13px] font-semibold text-ink-muted">{label}</p>
      <p className="mt-1 flex flex-wrap items-baseline gap-x-1.5">
        <span className="type-figure text-[26px] leading-none text-ink">{value}</span>
        {unit && <span className="text-xs text-ink-muted">{unit}</span>}
      </p>
      {meter && (
        <div className="mt-3 h-[7px] overflow-hidden rounded-full bg-track">
          <div
            className="h-full rounded-full"
            style={{
              width: `${meter.target > 0 ? Math.min(100, (meter.value / meter.target) * 100) : 0}%`,
              backgroundColor: meter.color,
            }}
          />
        </div>
      )}
      {detail && <p className="mt-2 text-xs leading-normal text-ink-muted">{detail}</p>}
    </div>
  );
  return href ? (
    <Link href={href} className={STAT_LINK_CLASS}>
      {body}
    </Link>
  ) : (
    body
  );
}

function DisclosureRow({
  icon: Icon,
  title,
  meta,
  expanded,
  controls,
  onToggle,
}: {
  icon: LucideIcon;
  title: string;
  meta: string;
  expanded: boolean;
  controls: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={expanded}
      aria-controls={controls}
      className="fw-press flex w-full min-w-0 items-center gap-3 px-4 py-3.5 text-left hover:bg-primary-50/50"
    >
      <Icon aria-hidden="true" className="size-5 shrink-0 text-primary-700" strokeWidth={2} />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold text-ink">{title}</span>
        <span className="mt-0.5 block text-xs text-ink-muted">{meta}</span>
      </span>
      <ChevronDown
        aria-hidden="true"
        className={cn("size-[18px] shrink-0 text-primary-700 transition-transform duration-200 ease-out-soft", expanded && "rotate-180")}
        strokeWidth={2.2}
      />
    </button>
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

const STAT_LINK_CLASS = "fw-press group block min-w-0 rounded-inner";

function ActivityLogCard({ activity, flat = false }: { activity: ActivityRecord; flat?: boolean }) {
  const Icon = activity.icon;
  // Flat inside a rows card (Daily review), so cards do not nest.
  const Frame = flat ? FlatSection : ListCard;

  return (
    <Frame as="section" className="min-w-0">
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
    </Frame>
  );
}

function FlatSection({ className, children }: { as?: "section"; className?: string; children: ReactNode }) {
  return <section className={cn("divide-y divide-hairline-soft", className)}>{children}</section>;
}

/** One logged meal as a flat row; editing lives on Nutrition. */
function MealRow({ meal }: { meal: MealRecord }) {
  const mealTotals = sumMealItems(meal.items);
  const items = meal.items.map((item) => item.name).join(", ");

  return (
    <Link href="/app/nutrition" className={cn(listRowClassName(false, true), "items-start py-3.5")}>
      <MealIcon mealType={meal.mealType} />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold text-ink">{formatMealType(meal.mealType)}</span>
        <span className="mt-0.5 block break-words text-xs leading-normal text-ink-muted">
          {meal.name}
          {items && items !== meal.name ? ` · ${items}` : ""}
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block whitespace-nowrap text-[15px] font-semibold text-ink">
          {mealTotals.calories.toLocaleString()} <span className="text-xs font-normal text-ink-muted">kcal</span>
        </span>
        <span className={cn("mt-0.5 block whitespace-nowrap text-xs font-semibold", toneStyles[toneFor("protein")].text)}>
          {mealTotals.protein}g protein
        </span>
      </span>
      <ChevronRight aria-hidden="true" className="mt-0.5 size-[18px] shrink-0 text-primary-700" strokeWidth={2} />
    </Link>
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
