"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Copy,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { useMediaQuery } from "@/components/patterns/use-media-query";
import { Badge } from "@/components/ui/badge";
import {
  Button,
  buttonBaseStyles,
  buttonSizeStyles,
  buttonVariantStyles,
} from "@/components/ui/button";
import { ListCard, listRowClassName } from "@/components/ui/list-card";
import { MintBlock } from "@/components/ui/mint-block";
import { PageHeader } from "@/components/ui/page-header";
import { Ring } from "@/components/ui/ring";
import { useUndoToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils/cn";
import {
  formatMealType,
  remaining,
  sumMealItems,
  sumMeals,
  type MacroTargets,
  type MacroTotals,
  type MealRecord,
  type MealType,
} from "@/lib/fuelwell-data";
import {
  allergiesScreenable,
  rankGapClosers,
  type GapCloser,
} from "@/lib/gap-closers";
import { nextOpenMeal } from "@/lib/next-open-meal";
import {
  MAIN_MEALS,
  MEAL_ORDER,
  mealShare,
  nutritionVerdict,
  openSlotsFrom,
  pastDayVerdict,
  slotProteinTarget,
  sortMealsBySlot,
} from "@/lib/nutrition-day";
import type { DayView } from "@/lib/nutrition-day-view";
import { useClientDay } from "./use-day-view";
import { formatWeekday } from "@/lib/calendar-day";
import {
  addMeal,
  addMealRecord,
  duplicateMeal,
  removeMeal,
  replaceMeal,
  useDayBudget,
  useDayLog,
} from "@/lib/use-day-log";
import { usePreferences, usePreferencesStatus } from "@/lib/use-preferences";
import { MealEditSheet, type MealEditTarget } from "./meal-edit-sheet";
import { QuickAddSheet } from "./nutrition-edit-panel";
import { WeekStrip } from "./week-strip";
import { SampleTag, isSampleMeal } from "@/components/patterns/sample-tag";

const PAGE_CLASS = "min-w-0 space-y-4 px-4 pt-2 md:space-y-5 md:px-9 md:py-8";
const secondarySm = cn(
  buttonBaseStyles,
  buttonVariantStyles.secondary,
  buttonSizeStyles.sm,
);
const primaryLg = cn(
  buttonBaseStyles,
  buttonVariantStyles.primary,
  buttonSizeStyles.lg,
);

function noopSubscribe() {
  return () => {};
}

/**
 * The local hour, read only after hydration. The server does not know the
 * user's clock, so the time-of-day slot would otherwise mismatch on hydrate.
 */
export function useLocalHour() {
  return useSyncExternalStore(
    noopSubscribe,
    () => new Date().getHours(),
    () => null,
  );
}

export function nextSlotFor(meals: MealRecord[], hour: number | null): MealType {
  const types = meals.map((meal) => meal.mealType);
  if (hour === null) {
    return MAIN_MEALS.find((slot) => !types.includes(slot)) ?? "snack";
  }
  const now = new Date();
  now.setHours(hour, 0, 0, 0);
  return nextOpenMeal(types, now);
}

const fmt = (value: number) => Math.round(value).toLocaleString("en-US");

export type NutritionDetailProps = {
  meals: MealRecord[];
  targets: MacroTargets;
  /** Week strip and the selected day. Omitted, the page shows today with no strip. */
  view?: DayView & { failed?: boolean };
};

export function NutritionDetailSurface({
  meals: serverMeals,
  targets: serverTargets,
  view: serverView,
}: NutritionDetailProps) {
  const { meals, targets, view } = useClientDay({ meals: serverMeals, targets: serverTargets, view: serverView });
  if (view?.past) {
    return <PastNutritionDay targets={targets} view={view} />;
  }
  return (
    <TodayNutrition
      seedMeals={serverMeals}
      initialMeals={meals}
      targets={targets}
      view={view}
    />
  );
}

function TodayNutrition({
  seedMeals,
  initialMeals,
  targets: serverTargets,
  view,
}: {
  /** What the server read, for the day log to start from; it drops sample meals for a new preview user. */
  seedMeals: MealRecord[];
  initialMeals: MealRecord[];
  targets: MacroTargets;
  view?: DayView;
}) {
  const { meals: live, hydrateDayLog, persistence } = useDayLog();
  // One kcal-left source (lead decision B): the day budget, which includes
  // targets saved in Settings. The server's targets stand in until it loads.
  const budget = useDayBudget();
  const targets = budget.loaded ? budget.context.targets : serverTargets;
  const { allergies } = usePreferences();
  const preferencesStatus = usePreferencesStatus();
  const { showUndo, undoToast } = useUndoToast();
  const hour = useLocalHour();
  const desktop = useMediaQuery("(min-width: 64rem)");
  const [editing, setEditing] = useState<MealEditTarget | null>(null);
  const [quickAdd, setQuickAdd] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    hydrateDayLog(seedMeals);
  }, [hydrateDayLog, seedMeals]);

  // Until the day log answers, the meals the server read stand in, so a
  // signed-in day does not flash empty.
  const meals = useMemo(
    () =>
      sortMealsBySlot(persistence?.mode === "unknown" ? initialMeals : live),
    [initialMeals, live, persistence?.mode],
  );
  const totals = sumMeals(meals);
  const next = nextSlotFor(meals, hour);
  const empty = meals.length === 0;

  const report = (result: { ok: boolean; error?: string }) => {
    setActionError(
      result.ok ? null : (result.error ?? "That change was not saved."),
    );
    return result.ok;
  };

  const deleteMeal = async (meal: MealRecord) => {
    const kcal = sumMealItems(meal.items).calories;
    const result = await removeMeal(meal.id);
    if (!report(result)) return;
    showUndo(
      `${formatMealType(meal.mealType)} removed · ${fmt(kcal)} kcal`,
      () => {
        void addMealRecord(meal).then(report);
      },
    );
  };

  const copyMeal = async (meal: MealRecord) => {
    const result = await duplicateMeal(meal.id);
    if (!report(result) || !result.ok || !result.value) return;
    const copy = result.value;
    showUndo(`${formatMealType(meal.mealType)} duplicated`, () => {
      void removeMeal(copy.id).then(report);
    });
  };

  // The block re-renders as the next slot's block under the finger, so a
  // second tap would log the new block's first food. Taps are ignored while a
  // log is in flight and for a beat after it lands.
  const logBusy = useRef(false);
  const logCloser = async (closer: GapCloser, slot: MealType) => {
    if (logBusy.current) return;
    logBusy.current = true;
    setPending(closer.id);
    const result = await addMeal({
      mealType: slot,
      name: closer.title,
      items: [closer.item],
    });
    setPending(CLOSER_COOLDOWN);
    window.setTimeout(() => {
      logBusy.current = false;
      setPending(null);
    }, 700);
    if (!report(result) || !result.ok) return;
    const record = result.value;
    showUndo(
      `${formatMealType(slot)} logged · ${fmt(closer.item.calories)} kcal`,
      () => {
        void removeMeal(record.id).then(report);
      },
    );
  };

  const saveMeal = async (meal: MealRecord) => {
    const result = await replaceMeal(meal.id, meal);
    return result.ok ? null : result.error;
  };

  return (
    <div className={PAGE_CLASS}>
      <PageHeader
        title="Nutrition detail"
        verdict={nutritionVerdict(totals, targets, meals.length)}
      />

      {(actionError || persistence?.status === "error") && (
        <p
          role="alert"
          className="rounded-inner border border-rose-100 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700"
        >
          {actionError ??
            persistence?.error ??
            "Your meals could not be saved."}
        </p>
      )}

      <div className="flex min-w-0 flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] lg:items-start lg:gap-8">
        <div className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-6">
          {view && <WeekStrip view={view.week} path="/app/nutrition" />}
          <DayPicture
            totals={totals}
            targets={targets}
            mealCount={meals.length}
            empty={empty}
          />
          <div className="hidden lg:block">
            <PageLinks onQuickAdd={() => setQuickAdd(true)} withQuickAdd />
          </div>
        </div>

        <section aria-labelledby="todays-meals" className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h2
              id="todays-meals"
              className="type-card-title text-ink md:text-[24px]"
            >
              Today&apos;s meals
            </h2>
            {!empty && (
              <p className="text-xs text-ink-muted">
                Bar shows{" "}
                <span className="hidden lg:inline">each meal&apos;s</span> share
                of <span className="lg:hidden">target</span>
                <span className="hidden lg:inline">
                  the {fmt(targets.calories)} target
                </span>
              </p>
            )}
          </div>

          <ol className="relative space-y-3 pl-[34px] before:absolute before:top-3 before:bottom-3 before:left-[10px] before:w-0.5 before:bg-hairline-strong">
            {MEAL_ORDER.map((slot) => {
              const logged = meals.filter((meal) => meal.mealType === slot);
              if (logged.length > 0) {
                return logged.map((meal, index) => (
                  <TimelineItem key={meal.id} node="done">
                    <MealCard
                      meal={meal}
                      targets={targets}
                      defaultExpanded={
                        desktop && meals[0]?.id === meal.id && index === 0
                      }
                      onEdit={(focusItemId) =>
                        setEditing({ meal, focusItemId })
                      }
                      onDuplicate={() => void copyMeal(meal)}
                      onDelete={() => void deleteMeal(meal)}
                    />
                  </TimelineItem>
                ));
              }
              if (slot === next) {
                return (
                  <TimelineItem key={slot} node="open">
                    {empty ? (
                      <FirstMealBlock
                        slot={slot}
                        onQuickAdd={() => setQuickAdd(true)}
                      />
                    ) : (
                      <GapCloserBlock
                        slot={slot}
                        meals={meals}
                        totals={totals}
                        targets={targets}
                        allergies={allergies}
                        preferencesStatus={preferencesStatus}
                        pending={pending}
                        onLog={(closer) => void logCloser(closer, slot)}
                      />
                    )}
                  </TimelineItem>
                );
              }
              if (
                MEAL_ORDER.indexOf(slot) < MEAL_ORDER.indexOf(next) &&
                slot !== "snack"
              ) {
                return (
                  <TimelineItem key={slot} node="open">
                    <MissedSlot
                      slot={slot}
                      room={remaining(totals.calories, targets.calories)}
                    />
                  </TimelineItem>
                );
              }
              return (
                <TimelineItem key={slot} node="later" compact>
                  <p className="pt-px text-[15px] font-semibold text-ink">
                    {formatMealType(slot)}
                    {slot === "snack" && (
                      <span className="text-xs font-normal text-ink-muted">
                        {" "}
                        · optional
                      </span>
                    )}
                  </p>
                </TimelineItem>
              );
            })}
          </ol>

          {!empty && (
            <div className="flex flex-wrap gap-2 pt-1 lg:hidden">
              <button
                type="button"
                onClick={() => setQuickAdd(true)}
                className={secondarySm}
              >
                <Pencil className="size-3.5" strokeWidth={2.4} />
                Quick add by numbers
              </button>
              <Link href={`/app/log?meal=${next}`} className={secondarySm}>
                Full logger
                <ArrowRight className="size-3.5" strokeWidth={2.4} />
              </Link>
            </div>
          )}
        </section>

        <div className="lg:hidden">
          <PageLinks onQuickAdd={() => setQuickAdd(true)} />
        </div>
      </div>

      <MealEditSheet
        target={editing}
        onOpenChange={(open) => !open && setEditing(null)}
        onSave={saveMeal}
        onDuplicate={(meal) => void copyMeal(meal)}
        onDelete={(meal) => void deleteMeal(meal)}
      />
      <QuickAddSheet
        open={quickAdd}
        onOpenChange={setQuickAdd}
        defaultMealType={next}
        onAdded={(meal) =>
          showUndo(
            `${formatMealType(meal.mealType)} added · ${fmt(sumMealItems(meal.items).calories)} kcal`,
            () => {
              void removeMeal(meal.id).then(report);
            },
          )
        }
      />
      {undoToast}
    </div>
  );
}

function PastNutritionDay({
  targets,
  view,
}: {
  targets: MacroTargets;
  view: DayView & { failed?: boolean };
}) {
  const past = view.past!;
  const weekday = formatWeekday(view.week.selected);
  const logged = past.totals.calories > 0;
  return (
    <div className={PAGE_CLASS}>
      <PageHeader
        title="Nutrition detail"
        verdict={
          view.failed
            ? `${weekday} could not load.`
            : pastDayVerdict(weekday, past.totals, targets, logged)
        }
      />
      <div className="flex min-w-0 flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] lg:items-start lg:gap-8">
        <div className="flex min-w-0 flex-col gap-4">
          <WeekStrip view={view.week} path="/app/nutrition" />
          <p className="text-sm leading-normal text-ink-muted">
            {weekday} is read-only. Only today&apos;s meals can be logged or changed for now.
          </p>
          {!view.failed && (
            <DayPicture
              totals={past.totals}
              targets={targets}
              mealCount={past.meals.length}
              empty={!logged}
              past
            />
          )}
          <Link
            href="/app/nutrition"
            className={cn(secondarySm, "self-start px-5")}
          >
            <ArrowLeft className="size-4" strokeWidth={2.2} />
            Back to today
          </Link>
        </div>
        {past.hasMeals && (
          <section aria-labelledby="day-meals" className="min-w-0 space-y-3">
            <h2
              id="day-meals"
              className="type-card-title text-ink md:text-[24px]"
            >
              {weekday}&apos;s meals
            </h2>
            <ul className="space-y-3">
              {sortMealsBySlot(past.meals).map((meal) => (
                <li key={meal.id}>
                  <MealCard
                    meal={meal}
                    targets={targets}
                    defaultExpanded={false}
                  />
                </li>
              ))}
            </ul>
          </section>
        )}
        {!past.hasMeals && logged && (
          <p className="text-xs leading-normal text-ink-muted lg:pt-2">
            Sample history keeps day totals only, so there are no meals to list.
          </p>
        )}
      </div>
    </div>
  );
}

function DayPicture({
  totals,
  targets,
  mealCount,
  empty,
  past = false,
}: {
  totals: MacroTotals;
  targets: MacroTargets;
  mealCount: number;
  empty: boolean;
  past?: boolean;
}) {
  const left = remaining(totals.calories, targets.calories);
  const over = Math.max(0, Math.round(totals.calories - targets.calories));
  const figure = empty
    ? fmt(targets.calories)
    : over > 0
      ? fmt(over)
      : fmt(left);
  const caption = empty
    ? "kcal to plan"
    : over > 0
      ? "kcal over"
      : past
        ? "kcal under"
        : "kcal left";
  const macros = [
    { key: "protein", label: "Protein", color: "var(--color-macro-protein)" },
    { key: "carbs", label: "Carbs", color: "var(--color-macro-carbs)" },
    { key: "fat", label: "Fat", color: "var(--color-macro-fat)" },
  ] as const;

  return (
    <section
      aria-label={past ? "Day at a glance" : "Today at a glance"}
      className="min-w-0 rounded-card border border-hairline bg-surface p-4 shadow-e2 md:p-[22px]"
    >
      <div className="flex min-w-0 items-center gap-4 md:gap-6">
        <Ring
          value={empty ? 0 : totals.calories}
          target={targets.calories}
          label={
            empty
              ? `Nothing eaten yet, ${fmt(targets.calories)} kcal to plan`
              : `${fmt(totals.calories)} of ${fmt(targets.calories)} kcal eaten`
          }
          className="size-[104px] min-[360px]:size-28 md:size-[132px]"
        >
          <span className="type-hero-figure text-[25px] leading-none text-ink min-[360px]:text-[27px] md:text-[32px]">
            {figure}
          </span>
          <span className="mt-1 text-[11px] font-semibold text-ink-muted md:text-xs">
            {caption}
          </span>
        </Ring>
        <div className="min-w-0 flex-1 space-y-3">
          {macros.map(({ key, label, color }) => {
            const eaten = totals[key];
            const target = targets[key];
            const gramsLeft = remaining(eaten, target);
            const gramsOver = Math.max(0, Math.round(eaten - target));
            return (
              <div key={key} className="min-w-0">
                <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-2 text-[13px]">
                  <span className="font-bold text-ink">{label}</span>
                  <span className="whitespace-nowrap text-ink-muted">
                    {empty ? (
                      <>
                        <b className="font-bold text-ink">{fmt(target)}g</b> to
                        go
                      </>
                    ) : gramsOver > 0 ? (
                      <>
                        <b className="font-bold text-rose-700">
                          {gramsOver}g
                        </b>{" "}
                        over · {fmt(eaten)}/{fmt(target)}
                      </>
                    ) : (
                      <>
                        <b className="font-bold text-ink">{gramsLeft}g</b> left
                        · {fmt(eaten)}/{fmt(target)}
                      </>
                    )}
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label={`${label}: ${fmt(eaten)}g of ${fmt(target)}g`}
                  aria-valuenow={Math.round(eaten)}
                  aria-valuemin={0}
                  aria-valuemax={Math.round(target)}
                  className="h-[9px] overflow-hidden rounded-full bg-track"
                >
                  <div
                    className="h-full rounded-full transition-[width] duration-600 ease-out-soft"
                    style={{
                      width: `${target > 0 ? Math.min(100, (eaten / target) * 100) : 0}%`,
                      backgroundColor:
                        eaten > target ? "var(--color-rose-500)" : color,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {!empty && (
        <div className="mt-3.5 flex flex-wrap justify-between gap-x-3 gap-y-1 border-t border-hairline-soft pt-3 text-xs text-ink-muted">
          <span>
            <b className="font-bold text-ink">{fmt(totals.calories)}</b> of{" "}
            {fmt(targets.calories)} kcal eaten
          </span>
          {mealCount > 0 && (
            <span>
              {mealCount} meal{mealCount === 1 ? "" : "s"} logged
            </span>
          )}
        </div>
      )}
    </section>
  );
}

function TimelineItem({
  node,
  compact = false,
  children,
}: {
  node: "done" | "open" | "later";
  compact?: boolean;
  children: ReactNode;
}) {
  return (
    <li className="relative">
      <span
        aria-hidden="true"
        className={cn(
          "absolute -left-[34px] flex size-[22px] items-center justify-center rounded-full",
          compact ? "top-0.5" : "top-4",
          node === "done" && "bg-primary-700 text-white",
          node === "open" && "bg-surface ring-2 ring-inset ring-primary-500",
          node === "later" &&
            "bg-surface ring-2 ring-inset ring-hairline-strong",
        )}
      >
        {node === "done" && <Check className="size-3" strokeWidth={3} />}
      </span>
      {children}
    </li>
  );
}

function MealCard({
  meal,
  targets,
  defaultExpanded,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  meal: MealRecord;
  targets: MacroTargets;
  defaultExpanded: boolean;
  onEdit?: (focusItemId?: string) => void;
  onDuplicate?: () => void;
  onDelete?: () => void;
}) {
  const [override, setOverride] = useState<boolean | null>(null);
  const expanded = override ?? defaultExpanded;
  const share = mealShare(meal, targets);
  const slot = formatMealType(meal.mealType);
  const itemsId = `meal-${meal.id}-items`;

  return (
    <article className="min-w-0 overflow-hidden rounded-card border border-hairline bg-surface shadow-e2">
      <div className="px-4 py-3.5 md:px-[18px]">
        <div className="flex min-w-0 items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2">
              <span className="type-eyebrow text-primary-700">
                {slot} · {meal.items.length} item
                {meal.items.length === 1 ? "" : "s"}
              </span>
              {isSampleMeal(meal) && <SampleTag />}
            </p>
            <h3 className="mt-1.5 type-card-title break-words text-ink">
              {onEdit ? (
                <button
                  type="button"
                  onClick={() => onEdit()}
                  className="relative text-left decoration-primary-300 underline-offset-4 after:absolute after:inset-x-0 after:top-1/2 after:h-11 after:min-h-full after:-translate-y-1/2 after:content-[''] hover:underline"
                  aria-label={`Edit ${slot.toLowerCase()}: ${meal.name}`}
                >
                  {meal.name}
                </button>
              ) : (
                meal.name
              )}
            </h3>
          </div>
          <div className="shrink-0 text-right">
            <p className="type-figure whitespace-nowrap text-[21px] leading-none text-ink">
              {fmt(share.calories)}
              <span className="font-sans text-xs font-normal text-ink-muted">
                {" "}
                kcal
              </span>
            </p>
            <p className="mt-1 whitespace-nowrap text-[11px] font-semibold text-sky-700">
              {share.protein}g protein
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOverride(!expanded)}
            aria-expanded={expanded}
            aria-controls={itemsId}
            aria-label={`${expanded ? "Hide" : "Show"} ${slot.toLowerCase()} items`}
            className="fw-press relative -mt-1.5 -mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-primary-700 hover:bg-primary-50"
          >
            <ChevronDown
              aria-hidden="true"
              className={cn(
                "size-[18px] transition-transform duration-200 ease-out-soft",
                expanded && "rotate-180",
              )}
              strokeWidth={2.2}
            />
          </button>
        </div>
        <div
          role="img"
          aria-label={`${share.percent}% of the day's calorie target: ${share.protein}g protein, ${share.carbs}g carbs, ${share.fat}g fat`}
          className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-track lg:mr-16"
        >
          <div
            className="flex h-full gap-0.5"
            style={{ width: `${share.width}%` }}
          >
            <span
              className="h-full rounded-full bg-macro-protein"
              style={{ width: `${share.split.protein}%` }}
            />
            <span
              className="h-full rounded-full bg-macro-carbs"
              style={{ width: `${share.split.carbs}%` }}
            />
            <span
              className="h-full rounded-full bg-macro-fat"
              style={{ width: `${share.split.fat}%` }}
            />
          </div>
        </div>
        <div className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-xs text-ink-muted">
          <span>{share.percent}% of the day&apos;s target</span>
          <span>
            {share.protein}p · {share.carbs}c · {share.fat}f
          </span>
        </div>
      </div>

      {expanded && (
        <div id={itemsId} className="border-t border-hairline-soft">
          <ul className="divide-y divide-hairline-soft">
            {meal.items.map((item) => (
              <li
                key={item.id}
                className="flex min-w-0 flex-col gap-2 px-4 py-3 md:flex-row md:items-center md:gap-3 md:px-[18px]"
              >
                <div className="min-w-0 flex-1">
                  <p className="break-words text-[15px] font-semibold leading-snug text-ink">
                    {item.name}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {item.servings} serving{item.servings === 1 ? "" : "s"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge size="sm">{fmt(item.calories)} kcal</Badge>
                  <Badge size="sm" variant="info">
                    {fmt(item.protein)}g P
                  </Badge>
                  <Badge size="sm" variant="warning">
                    {fmt(item.carbs)}g C
                  </Badge>
                  <Badge size="sm" variant="error">
                    {fmt(item.fat)}g F
                  </Badge>
                  {onEdit && (
                    <button
                      type="button"
                      onClick={() => onEdit(item.id)}
                      className={cn(secondarySm, "ml-auto md:ml-1.5")}
                      aria-label={`Edit ${item.name}`}
                    >
                      <Pencil className="size-3.5" strokeWidth={2.4} />
                      Edit
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {onDelete && (
            <div className="flex flex-wrap items-center gap-2 bg-page/60 px-4 py-3 md:px-[18px]">
              {onDuplicate && (
                <button
                  type="button"
                  onClick={onDuplicate}
                  className={secondarySm}
                >
                  <Copy className="size-3.5" strokeWidth={2.4} />
                  Duplicate
                </button>
              )}
              <Link
                href={`/app/log?meal=${meal.mealType}`}
                className={secondarySm}
              >
                <Plus className="size-3.5" strokeWidth={2.4} />
                Add item
              </Link>
              <button
                type="button"
                onClick={onDelete}
                className={cn(
                  buttonBaseStyles,
                  buttonVariantStyles.danger,
                  buttonSizeStyles.sm,
                  "ml-auto",
                )}
              >
                <Trash2 className="size-3.5" strokeWidth={2.4} />
                Delete meal
              </button>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

function MissedSlot({ slot, room }: { slot: MealType; room: number }) {
  const name = formatMealType(slot);
  return (
    <div className="rounded-card border-[1.5px] border-dashed border-primary-200 px-4 py-3.5 md:px-[18px]">
      <p className="text-[15px] font-semibold text-ink">{name}</p>
      <p className="mt-1 text-xs text-ink-muted">
        Not logged · {fmt(room)} kcal of room
      </p>
      <Link
        href={`/app/log?meal=${slot}`}
        className={cn(secondarySm, "mt-2.5")}
      >
        <Plus className="size-3.5" strokeWidth={2.4} />
        Add {name.toLowerCase()}
      </Link>
    </div>
  );
}

function FirstMealBlock({
  slot,
  onQuickAdd,
}: {
  slot: MealType;
  onQuickAdd: () => void;
}) {
  const name = formatMealType(slot);
  return (
    <MintBlock
      as="section"
      eyebrow={`Now · ${name}`}
      statement={
        slot === "breakfast"
          ? "Start the day with one meal and this page fills in."
          : `Log ${name.toLowerCase()} and this page fills in.`
      }
    >
      <Link
        href={`/app/log?meal=${slot}`}
        className={cn(primaryLg, "mt-3.5 w-full md:w-auto md:px-6")}
      >
        <Plus className="size-4" strokeWidth={2.4} />
        Log {name.toLowerCase()}
      </Link>
      <button
        type="button"
        onClick={onQuickAdd}
        className={cn(
          buttonBaseStyles,
          buttonVariantStyles.ghost,
          buttonSizeStyles.md,
          "mt-2 w-full md:ml-2 md:w-auto",
        )}
      >
        <Pencil className="size-4" strokeWidth={2.2} />
        Quick add by numbers
      </button>
    </MintBlock>
  );
}

const CLOSER_COOLDOWN = "cooldown";

function GapCloserBlock({
  slot,
  meals,
  totals,
  targets,
  allergies,
  preferencesStatus,
  pending,
  onLog,
}: {
  slot: MealType;
  meals: MealRecord[];
  totals: MacroTotals;
  targets: MacroTargets;
  allergies: string[];
  preferencesStatus: "loading" | "failed" | "ready";
  pending: string | null;
  onLog: (closer: GapCloser) => void;
}) {
  const left: MacroTotals = {
    calories: remaining(totals.calories, targets.calories),
    protein: remaining(totals.protein, targets.protein),
    carbs: remaining(totals.carbs, targets.carbs),
    fat: remaining(totals.fat, targets.fat),
  };
  const open = openSlotsFrom(slot, meals);
  const aim =
    slot === "snack"
      ? Math.min(left.protein, 30)
      : slotProteinTarget(left.protein, open.length);
  const closers = useMemo(
    () =>
      // An unloaded preference store reads as no allergies, so nothing is
      // suggested until the account's saved allergies are known.
      preferencesStatus === "ready"
        ? rankGapClosers({ slot, left, proteinAim: Math.max(aim, 10), allergies })
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- left is rebuilt each render from these numbers
    [slot, left.calories, left.protein, left.carbs, left.fat, aim, allergies, preferencesStatus],
  );
  const name = formatMealType(slot);
  const word = name.toLowerCase();

  // Arriving from "See dinner ideas", land on this block once its content is
  // known; the browser's own hash scroll runs before the page settles.
  const landed = useRef(false);
  useEffect(() => {
    if (landed.current || preferencesStatus !== "ready" || window.location.hash !== "#closes-the-gap") return;
    landed.current = true;
    requestAnimationFrame(() => document.getElementById("closes-the-gap")?.scrollIntoView({ block: "start" }));
  }, [preferencesStatus]);

  let statement: string;
  if (left.calories <= 0)
    statement = "The calorie target is reached for today.";
  else if (left.protein < 10)
    statement = `Room for ${fmt(left.calories)} kcal, and protein is covered.`;
  else if (slot === "snack")
    statement = `A protein snack closes most of the last ${fmt(left.protein)}g.`;
  else if (open.length > 1)
    statement = `A ${aim}g protein ${word} covers ${open.length === 2 ? "half" : `about ${Math.round((aim / left.protein) * 100)}%`} of what is left.`;
  else statement = `A ${aim}g protein ${word} closes what is left.`;

  const screened = allergies.length > 0 && allergiesScreenable(allergies);
  const leftOut = screened ? ` ${allergies.join(", ")} left out.` : "";

  return (
    <MintBlock
      as="section"
      id="closes-the-gap"
      aria-label={`Next: ${word}`}
      className="scroll-mt-24"
    >
      <p className="type-eyebrow text-primary-700">
        Next · {name}
        {closers.length > 0 && " · Closes the gap"}
      </p>
      <p className="mt-2 type-statement text-ink">{statement}</p>
      <p className="mt-1.5 text-[13px] leading-normal text-ink-muted">
        {fmt(left.calories)} kcal and {fmt(left.protein)}g protein left.
        {leftOut}
      </p>
      {preferencesStatus !== "ready" && (
        <p className="mt-1.5 text-[13px] leading-normal text-ink-muted" role="status">
          {preferencesStatus === "loading"
            ? "Suggestions appear once your saved allergies load."
            : "Suggestions are off because your saved allergies could not load."}
        </p>
      )}
      {closers.length > 0 && (
        <ul className="mt-3 grid gap-2.5 xl:grid-cols-3">
          {closers.map((closer) => (
            <li
              key={closer.id}
              className="flex min-w-0 items-center gap-3 rounded-inner border border-hairline bg-surface px-4 py-3.5 xl:flex-col xl:items-start"
            >
              <div className="min-w-0 flex-1">
                <p className="break-words text-[15px] font-bold leading-snug text-ink">
                  {closer.title}
                </p>
                <p className="mt-0.5 text-xs text-ink-muted">{closer.detail}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Badge size="sm">{fmt(closer.item.calories)} kcal</Badge>
                  <Badge size="sm" variant="info">
                    {fmt(closer.item.protein)}g protein
                  </Badge>
                </div>
                <p className="mt-2 text-xs text-ink-muted">
                  Leaves{" "}
                  <b className="font-bold text-ink">
                    {fmt(closer.leaves.protein)}g
                  </b>{" "}
                  protein and{" "}
                  <b className="font-bold text-ink">
                    {fmt(closer.leaves.calories)}
                  </b>{" "}
                  kcal
                </p>
              </div>
              <Button
                size="icon"
                className="xl:self-end"
                aria-label={`Log ${closer.title} as ${word}`}
                loading={pending === closer.id}
                disabled={pending !== null && pending !== closer.id}
                onClick={() => onLog(closer)}
              >
                {pending === closer.id ? null : (
                  <Plus className="size-5" strokeWidth={2.4} />
                )}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Link href={`/app/log?meal=${slot}`} className={secondarySm}>
          <Search className="size-3.5 shrink-0" strokeWidth={2.4} />
          Log something else
        </Link>
        <Link href="/app/coach" className={secondarySm}>
          <MessageSquare className="size-3.5" strokeWidth={2.4} />
          Ask Coach
        </Link>
      </div>
    </MintBlock>
  );
}

function PageLinks({
  onQuickAdd,
  withQuickAdd = false,
}: {
  onQuickAdd: () => void;
  withQuickAdd?: boolean;
}) {
  return (
    <nav aria-label="Related pages">
      <ListCard>
        <LinkRow
          icon={ClipboardList}
          href="/app/daily-review"
          label="Daily review"
        />
        <LinkRow icon={Activity} href="/app/fitness" label="Activity detail" />
        {withQuickAdd && <LinkRow icon={Search} href="/app/log" label="Full logger" />}
        {withQuickAdd && (
          <button
            type="button"
            onClick={onQuickAdd}
            className={cn(
              listRowClassName(false, true),
              "w-full py-3.5 text-left",
            )}
          >
            <Pencil
              aria-hidden="true"
              className="size-5 shrink-0 text-primary-700"
              strokeWidth={2}
            />
            <span className="min-w-0 flex-1 type-label text-ink">
              Quick add by numbers
            </span>
            <ChevronRight
              aria-hidden="true"
              className="size-[18px] shrink-0 text-primary-700"
              strokeWidth={2}
            />
          </button>
        )}
      </ListCard>
    </nav>
  );
}

function LinkRow({
  icon: Icon,
  href,
  label,
}: {
  icon: LucideIcon;
  href: string;
  label: string;
}) {
  return (
    <Link href={href} className={cn(listRowClassName(false, true), "py-3.5")}>
      <Icon
        aria-hidden="true"
        className="size-5 shrink-0 text-primary-700"
        strokeWidth={2}
      />
      <span className="min-w-0 flex-1 type-label text-ink">{label}</span>
      <ChevronRight
        aria-hidden="true"
        className="size-[18px] shrink-0 text-primary-700"
        strokeWidth={2}
      />
    </Link>
  );
}
