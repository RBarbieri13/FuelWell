"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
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
import { ListCard, listRowClassName } from "@/components/ui/list-card";
import { MintBlock } from "@/components/ui/mint-block";
import { Skeleton } from "@/components/ui/skeleton";
import { ResponsiveSheet } from "@/components/patterns/responsive-sheet";
import { MD_UP, useMediaQuery } from "@/components/patterns/use-media-query";
import { toneFor, toneStyles } from "@/lib/design/tones";
import {
  CalorieBalanceChart,
  type ActivityOutputSignal,
} from "@/components/daily-detail/calorie-balance-chart";
import { WeekStrip } from "./week-strip";
import { nextSlotFor, useLocalHour } from "./nutrition-detail";
import { BASE_BURN_KCAL, buildDailyStory, foodAfterActivity } from "@/lib/daily-story";
import { pastDayVerdict, sortMealsBySlot } from "@/lib/nutrition-day";
import type { DayView } from "@/lib/nutrition-day-view";
import { useClientDay } from "./use-day-view";
import { formatWeekday } from "@/lib/calendar-day";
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
import { SampleTag, isSampleMeal } from "@/components/patterns/sample-tag";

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


const primaryButtonMd = cn(buttonBaseStyles, buttonVariantStyles.primary, buttonSizeStyles.md);
const secondaryButtonMd = cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.md);

const PAGE_CLASS = "min-w-0 space-y-4 px-4 pt-2 md:space-y-5 md:px-9 md:py-8";

export function FitnessDetailSurface() {
  return <MovementPage view="totals" />;
}

export { NutritionDetailSurface } from "./nutrition-detail";

export function DailyReviewSurface({
  meals: serverMeals,
  targets: serverTargets,
  view: serverView,
}: {
  meals: MealRecord[];
  targets: MacroTargets;
  /** Week strip and the selected day. Omitted, the page shows today with no strip. */
  view?: DayView & { failed?: boolean };
}) {
  const activitySource = useActivitySource();
  const { persistence: workoutPersistence, logState } = activitySource;
  const { meals: live, hydrateDayLog, persistence } = useDayLog();
  const { meals: initialMeals, targets, view } = useClientDay({ meals: serverMeals, targets: serverTargets, view: serverView });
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
  // Phone (#24): each section opens in a sheet instead of pushing the page down.
  const mdUp = useMediaQuery(MD_UP);
  const [sheet, setSheet] = useState<keyof typeof open | null>(null);
  const ledgerAnchor = useRef<HTMLButtonElement>(null);
  const mealsAnchor = useRef<HTMLButtonElement>(null);
  const activityAnchor = useRef<HTMLButtonElement>(null);
  const openSheet = mdUp ? null : sheet;

  useEffect(() => {
    hydrateDayLog(serverMeals);
  }, [hydrateDayLog, serverMeals]);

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

  const mealsList = (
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
  );
  const activityList = (
    <>
      <p className="px-4 text-xs text-ink-muted">{activitySignalsDetail(logState, done.length)}</p>
      {logState === "loading" ? (
        <ActivityLogLoading detail="FuelWell is checking your saved workouts before showing today's review." />
      ) : logState === "unavailable" ? (
        <ActivityLogUnavailable error={workoutPersistence.error} retrying={retrying} onRetry={retry} />
      ) : (
        <div data-testid="workout-log-ready" className="divide-y divide-hairline-soft">
          {activityLog.length === 0 ? (
            <ActivityEmpty />
          ) : (
            activityLog.map((activity) => <ActivityRow key={activity.id} activity={activity} />)
          )}
        </div>
      )}
    </>
  );
  const mealsMeta =
    meals.length === 0
      ? "Nothing logged yet"
      : `${meals.length} logged · ${totals.calories.toLocaleString()} kcal · ${mealSlots.join(", ")}`;
  const activityMeta = known
    ? `${done.length} done · ${planned.length} planned · ${fitnessTotals.calories.toLocaleString()} kcal burned`
    : activitySignalsDetail(logState, activityLog.length);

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
            <SheetRow
              ref={ledgerAnchor}
              icon={BarChart3}
              title="Energy ledger"
              meta="Intake and burn, last 7 days"
              open={openSheet === "ledger"}
              onOpen={() => setSheet("ledger")}
            />
            <div className="hidden md:block lg:hidden">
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
              <SheetRow
                ref={mealsAnchor}
                icon={Salad}
                title="Meals"
                meta={mealsMeta}
                open={openSheet === "meals"}
                onOpen={() => setSheet("meals")}
              />
              <DisclosureRow
                className="hidden md:flex"
                icon={Salad}
                title="Meals"
                meta={mealsMeta}
                expanded={open.meals}
                controls="nutrition-log"
                onToggle={() => toggle("meals")}
              />
              {openSheet !== "meals" && (
                <div id="nutrition-log" hidden={!open.meals} className="scroll-mt-24 border-t border-hairline-soft">
                  {mealsList}
                </div>
              )}
            </div>
            <div>
              <SheetRow
                ref={activityAnchor}
                icon={Activity}
                title="Activity"
                meta={activityMeta}
                open={openSheet === "activity"}
                onOpen={() => setSheet("activity")}
              />
              <DisclosureRow
                className="hidden md:flex"
                icon={Activity}
                title="Activity"
                meta={activityMeta}
                expanded={open.activity}
                controls="fitness-log"
                onToggle={() => toggle("activity")}
              />
              {openSheet !== "activity" && (
                <div id="fitness-log" hidden={!open.activity} className="scroll-mt-24 space-y-3 border-t border-hairline-soft pt-3 pb-4">
                  {activityList}
                </div>
              )}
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
            {openSheet !== "ledger" && ledger}
          </div>
        </div>
      </div>

      {(["ledger", "meals", "activity"] as const).map((key) => (
        <ResponsiveSheet
          key={key}
          open={openSheet === key}
          onOpenChange={(next) => setSheet(next ? key : null)}
          anchor={key === "ledger" ? ledgerAnchor : key === "meals" ? mealsAnchor : activityAnchor}
          title={key === "ledger" ? "Energy ledger" : key === "meals" ? "Meals" : "Activity"}
          closeLabel={`Close ${key === "ledger" ? "energy ledger" : key}`}
        >
          {key === "ledger" ? ledger : key === "meals" ? <div className="-mx-5">{mealsList}</div> : <div className="-mx-5 space-y-3">{activityList}</div>}
        </ResponsiveSheet>
      ))}
    </div>
  );
}

function PastReviewDay({ targets, view }: { targets: MacroTargets; view: DayView & { failed?: boolean } }) {
  const past = view.past!;
  const weekday = formatWeekday(view.week.selected);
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
  className,
}: {
  icon: LucideIcon;
  title: string;
  meta: string;
  expanded: boolean;
  controls: string;
  onToggle: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={expanded}
      aria-controls={controls}
      className={cn("fw-press flex w-full min-w-0 items-center gap-3 px-4 py-3.5 text-left hover:bg-primary-50/50", className)}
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

/** Phone only: the row opens its section in a sheet. Same name as the desktop row, so tests find either. */
function SheetRow({
  ref,
  icon: Icon,
  title,
  meta,
  open,
  onOpen,
}: {
  ref: React.Ref<HTMLButtonElement>;
  icon: LucideIcon;
  title: string;
  meta: string;
  open: boolean;
  onOpen: () => void;
}) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onOpen}
      aria-haspopup="dialog"
      aria-expanded={open}
      className="fw-press flex w-full min-w-0 items-center gap-3 px-4 py-3.5 text-left hover:bg-primary-50/50 md:hidden"
    >
      <Icon aria-hidden="true" className="size-5 shrink-0 text-primary-700" strokeWidth={2} />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold text-ink">{title}</span>
        <span className="mt-0.5 block text-xs text-ink-muted">{meta}</span>
      </span>
      <ChevronRight aria-hidden="true" className="size-[18px] shrink-0 text-primary-700" strokeWidth={2.2} />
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
      className="flex flex-col gap-3 rounded-inner border border-rose-100 bg-rose-50 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
    >
      <span className="flex min-w-0 items-start gap-3">
        <Info aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-rose-700" strokeWidth={2} />
        <span className="min-w-0">
          <p className="text-sm font-bold text-rose-700">Activity log could not load</p>
          <p className="mt-1 text-sm leading-normal text-rose-700">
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

/** Same row as the Movement page's Totals list; editing lives there. */
function ActivityRow({ activity }: { activity: ActivityRecord }) {
  const Icon = activity.icon;
  const planned = activity.source === "Planned";
  const minutes = Number.parseInt(activity.duration, 10);
  return (
    <Link
      href={planned && activity.workoutHref ? activity.workoutHref : "/app/fitness#edit-activity"}
      className={cn(listRowClassName(false, true), "min-h-16 items-center gap-3 py-3")}
    >
      <span
        aria-hidden="true"
        className={cn(
          "flex size-11 shrink-0 items-center justify-center rounded-full",
          planned ? "bg-surface text-ink ring-1 ring-inset ring-hairline-strong" : "bg-teal-50 text-teal-700",
        )}
      >
        <Icon className="size-5" strokeWidth={2} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-semibold text-ink">{activity.title}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[13px] text-ink-muted">
          {activity.time} ·{" "}
          <Badge variant={activity.source === "Logged" ? "success" : activity.source === "Estimated" ? "warning" : "neutral"} size="sm">
            {activity.source}
          </Badge>
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block font-heading text-[20px] leading-tight text-ink">
          {Number.isFinite(minutes) ? minutes : activity.duration}
          <span className="ml-1 font-sans text-[13px] text-ink-muted">min</span>
        </span>
        {activity.calories > 0 && (
          <span className={cn("block text-[13px] font-semibold", planned ? "text-ink-muted" : "text-teal-700")}>{activity.calories} kcal</span>
        )}
      </span>
    </Link>
  );
}

/** WKT-09's empty day, short form: the Movement page holds the quick starts. */
function ActivityEmpty() {
  return (
    <div className="mx-4 my-3 rounded-card border-[1.5px] border-dashed border-mint-line bg-mint-block p-4">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-primary-700 shadow-e1">
          <Activity className="size-5" strokeWidth={2.2} />
        </span>
        <span className="min-w-0">
          <span className="block font-heading text-[20px] leading-tight text-ink">No activity yet today</span>
          <span className="block text-[14px] text-ink-muted">Add a walk or start a workout and it lands here.</span>
        </span>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link href="/app/fitness#edit-activity" className={primaryButtonMd}>
          <Plus className="size-4" strokeWidth={2.4} />
          Add to today
        </Link>
        <Link href="/app/workouts" className={secondaryButtonMd}>
          Choose a workout
        </Link>
      </div>
    </div>
  );
}

/** One logged meal as a flat row; editing lives on Nutrition. */
function MealRow({ meal }: { meal: MealRecord }) {
  const mealTotals = sumMealItems(meal.items);
  const items = meal.items.map((item) => item.name).join(", ");

  return (
    <Link href="/app/nutrition" className={cn(listRowClassName(false, true), "items-start py-3.5")}>
      <MealIcon mealType={meal.mealType} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-[15px] font-semibold text-ink">
          {formatMealType(meal.mealType)}
          {isSampleMeal(meal) && <SampleTag />}
        </span>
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

