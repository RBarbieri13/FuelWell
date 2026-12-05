"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import {
  Button,
  buttonBaseStyles,
  buttonSizeStyles,
  buttonVariantStyles,
} from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { MintBlock } from "@/components/ui/mint-block";
import { ProgressMeter } from "@/components/ui/progress-meter";
import { SectionHeader } from "@/components/ui/section-header";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { StatTile } from "@/components/ui/stat-tile";
import { RecipeDetail } from "@/components/recipes/recipe-detail";
import { cn } from "@/lib/utils/cn";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  CircleDashed,
  Plus,
  RefreshCcw,
  UtensilsCrossed,
} from "lucide-react";
import { RECIPES, type Recipe } from "@/lib/recipes-data";
import { todayIsoDate, type MealType } from "@/lib/fuelwell-data";
import { useDayLog } from "@/lib/use-day-log";
import {
  initializeMealPlan,
  mealPlanView,
  plannedMealFromRecipe,
  suggestRecipeForSlot,
  useMealPlan,
  type PlanDay,
  type PlanSlot,
  type PlannedMeal,
} from "@/lib/use-meal-plan";
import MealPlanLoading from "./loading";

const slotLabel: Record<PlanSlot, string> = {
  Breakfast: "Morning",
  Lunch: "Midday",
  Dinner: "Evening",
  Snack: "Anytime",
};

const smallSecondary = cn(
  buttonBaseStyles,
  buttonVariantStyles.secondary,
  buttonSizeStyles.sm,
  "px-3.5 text-[13px]"
);

function dayTotals(day: PlanDay) {
  return day.meals.reduce(
    (totals, meal) => ({
      calories: totals.calories + meal.calories,
      protein: totals.protein + meal.protein,
      planned: totals.planned + (meal.status === "open" ? 0 : 1),
    }),
    { calories: 0, protein: 0, planned: 0 }
  );
}

function recipeForMeal(meal: PlannedMeal): Recipe | undefined {
  return meal.recipeId ? RECIPES.find((recipe) => recipe.id === meal.recipeId) : undefined;
}

/**
 * One segment per slot, in slot order. Filled = planned, hollow = open. The
 * week view adds the slot initial underneath so the strip is readable as data
 * rather than as four anonymous ticks.
 */
function SlotStrip({
  meals,
  showLabels = false,
  inverted = false,
}: {
  meals: PlannedMeal[];
  showLabels?: boolean;
  /** On the selected (dark) week-strip day. */
  inverted?: boolean;
}) {
  return (
    <>
      {meals.map((meal) => {
        const planned = meal.status !== "open";
        return (
          <span key={meal.slot} className="flex min-w-0 flex-1 flex-col items-center gap-1">
            <span
              className={cn(
                "h-1.5 w-full rounded-full transition-colors duration-200 ease-out-soft",
                inverted
                  ? planned
                    ? "bg-primary-300"
                    : "bg-white/25"
                  : planned
                    ? "bg-primary-500"
                    : "bg-track"
              )}
            />
            {showLabels && (
              <span
                className={cn(
                  "text-xs font-bold leading-none",
                  planned ? "text-primary-700" : "text-ink-muted"
                )}
              >
                {meal.slot.slice(0, 1)}
              </span>
            )}
          </span>
        );
      })}
    </>
  );
}

export default function MealPlanPage() {
  const { days, persistence, setPlanMeal, createStarterMealPlan } = useMealPlan();
  const { addMeal } = useDayLog();
  const today = todayIsoDate();
  const [selectedDayId, setSelectedDayId] = useState(
    () => days.find((day) => day.iso === today)?.id ?? days[0]?.id ?? ""
  );
  const [view, setView] = useState<"day" | "week">("day");
  const [openRecipe, setOpenRecipe] = useState<Recipe | null>(null);
  const [swapCount, setSwapCount] = useState(0);
  const [actionNote, setActionNote] = useState("");

  const selectedDay = days.find((day) => day.id === selectedDayId) ?? days[0];
  const selectedTotals = selectedDay
    ? dayTotals(selectedDay)
    : { calories: 0, protein: 0, planned: 0 };
  const weekTotals = days.reduce(
    (totals, day) => {
      const current = dayTotals(day);
      return {
        calories: totals.calories + current.calories,
        protein: totals.protein + current.protein,
        planned: totals.planned + current.planned,
      };
    },
    { calories: 0, protein: 0, planned: 0 }
  );
  const slotCount = days.reduce((count, day) => count + day.meals.length, 0);
  const weekPlannedPercent = slotCount > 0
    ? Math.round((weekTotals.planned / slotCount) * 100)
    : 0;
  const openSlotCount = slotCount - weekTotals.planned;
  const firstOpenSlot = days
    .flatMap((day) => day.meals.map((meal) => ({ day, meal })))
    .find(({ meal }) => meal.status === "open");
  // Grocery-readiness derives from what is actually planned, not a constant.
  const uniqueIngredientCount = useMemo(() => {
    const names = new Set<string>();
    for (const day of days) {
      for (const meal of day.meals) {
        if (meal.status === "open") continue;
        const recipe = recipeForMeal(meal);
        recipe?.ingredients.forEach((ingredient) => names.add(ingredient.item.toLowerCase()));
      }
    }
    return names.size;
  }, [days]);

  const loadView = mealPlanView(days, persistence);
  if (loadView === "loading") return <MealPlanLoading />;

  if (loadView === "unavailable") {
    return (
      <div className="space-y-4 px-4 pt-2 md:space-y-5 md:px-9 md:py-8">
        <header>
          <h1 className="type-display text-ink">Meal plan</h1>
        </header>
        <Card className="max-w-2xl">
          <h2 className="type-card-title text-[20px] text-ink">Meal plan unavailable</h2>
          <p className="mt-1.5 text-sm leading-normal text-ink-muted" role="alert">
            We could not load your meal plan, so nothing is shown. Your saved plan has not been changed.
          </p>
          <Button type="button" variant="secondary" className="mt-4" onClick={() => { void initializeMealPlan(); }}>
            Try again
          </Button>
        </Card>
      </div>
    );
  }

  if (!selectedDay) {
    return (
      <div className="space-y-4 px-4 pt-2 md:space-y-5 md:px-9 md:py-8">
        <header>
          <h1 className="type-display text-ink">Meal plan</h1>
          <p className="mt-1.5 text-sm leading-normal text-ink-muted">
            Plan the next few days around protein, prep time, and grocery needs.
          </p>
        </header>
        <div className="flex max-w-2xl flex-col items-center gap-2.5 rounded-card border-[1.5px] border-dashed border-primary-200 bg-mint-block px-5 py-[26px] text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-surface text-primary-700">
            <CalendarDays className="size-[22px]" aria-hidden="true" />
          </span>
          <h2 className="type-card-title text-[20px] text-ink">Plan this week</h2>
          <p className="max-w-md text-sm leading-normal text-ink-muted">
            {persistence.mode === "authenticated"
              ? "Your account does not have a meal plan for this week yet. Start one without importing another account or preview plan."
              : "Start a weekly plan, then adjust each meal around your schedule."}
          </p>
          {actionNote && (
            <p className="text-sm font-bold text-primary-800" role="status">
              {actionNote}
            </p>
          )}
          <Button
            type="button"
            className="mt-1"
            disabled={persistence.status === "saving"}
            onClick={async () => {
              const result = await createStarterMealPlan();
              if (result.ok) {
                setSelectedDayId(result.value[0]?.id ?? "");
                setActionNote("This week's starter plan is saved.");
              } else {
                setActionNote(`Meal plan was not saved: ${result.error}`);
              }
            }}
          >
            <Plus className="size-3.5" aria-hidden="true" strokeWidth={2.4} />
            Start this week
          </Button>
        </div>
      </div>
    );
  }

  function fillOpenSlot(day: PlanDay, meal: PlannedMeal) {
    const sameDayTitles = day.meals
      .filter((candidate) => candidate.slot !== meal.slot && candidate.status !== "open")
      .map((candidate) => candidate.title);
    const duplicate = sameDayTitles.some(
      (title) => title.toLowerCase() === meal.title.toLowerCase()
    );
    if (!duplicate) {
      setPlanMeal(day.id, meal.slot, { ...meal, status: "added" });
      setActionNote(`${meal.title} planned for ${day.label} ${meal.slot.toLowerCase()}.`);
      return;
    }
    const replacement = suggestRecipeForSlot(meal.slot, [...sameDayTitles, meal.title], swapCount);
    if (!replacement) return;
    setSwapCount((count) => count + 1);
    setPlanMeal(day.id, meal.slot, plannedMealFromRecipe(meal.slot, replacement, "added"));
    setActionNote(`${replacement.title} planned for ${day.label} ${meal.slot.toLowerCase()}.`);
  }

  function swapMeal(day: PlanDay, meal: PlannedMeal) {
    const excluded = day.meals.map((candidate) => candidate.title);
    const replacement = suggestRecipeForSlot(meal.slot, excluded, swapCount);
    if (!replacement) return;
    setSwapCount((count) => count + 1);
    setPlanMeal(day.id, meal.slot, plannedMealFromRecipe(meal.slot, replacement, "added"));
    setActionNote(`Swapped ${day.label} ${meal.slot.toLowerCase()} to ${replacement.title}.`);
  }

  async function logMealToToday(day: PlanDay, meal: PlannedMeal) {
    const recipe = recipeForMeal(meal);
    const result = await addMeal({
      mealType: meal.slot.toLowerCase() as MealType,
      name: meal.title,
      items: [
        {
          name: meal.title,
          servings: 1,
          calories: recipe?.perServing.calories ?? meal.calories,
          protein: recipe?.perServing.protein ?? meal.protein,
          carbs: recipe?.perServing.carbs ?? 0,
          fat: recipe?.perServing.fat ?? 0,
        },
      ],
    });
    if (result.ok) {
      setPlanMeal(day.id, meal.slot, { ...meal, status: "logged" });
      setActionNote(`${meal.title} logged to today's ${meal.slot.toLowerCase()}.`);
    } else {
      setActionNote(`Meal was not logged: ${result.error}`);
    }
  }

  return (
    <div className="space-y-4 px-4 pt-2 md:space-y-5 md:px-9 md:py-8">
      <header className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <h1 className="type-display text-ink">Meal plan</h1>
          <p className="mt-1.5 text-sm leading-normal text-ink-muted">
            Plan the next few days around protein, prep time, and grocery needs.
          </p>
        </div>
        <SegmentedControl
          label="Plan view"
          value={view}
          onValueChange={setView}
          options={[
            { value: "day", label: "Day" },
            { value: "week", label: "Week" },
          ]}
          className="w-full shrink-0 sm:w-56"
        />
      </header>

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_352px] lg:grid-rows-[auto_1fr] lg:gap-x-10 lg:gap-y-4">
        <div className="min-w-0 space-y-3 lg:col-start-2 lg:row-start-1">
          <MintBlock as="section" eyebrow="Plan quality">
            <h2 className="mt-2 type-statement text-[22px] text-ink">
              {weekTotals.planned} of {slotCount} meals are planned.
            </h2>
            <div className="mt-3.5">
              <ProgressMeter
                value={weekTotals.planned}
                target={slotCount}
                color="var(--color-primary-500)"
                label={`${weekTotals.planned} of ${slotCount} meal slots planned`}
                className="bg-surface"
              />
              <div className="mt-1.5 flex items-center justify-between text-xs text-neutral-600">
                <span>0 slots</span>
                <span className="font-bold text-primary-800">{weekPlannedPercent}% planned</span>
                <span>{slotCount} slots</span>
              </div>
            </div>
            <p className="mt-3 text-sm leading-normal text-neutral-600">
              {firstOpenSlot
                ? `Next best move: fill ${firstOpenSlot.day.label} ${firstOpenSlot.meal.slot.toLowerCase()} with a lean protein recipe so the week stays above 135g protein per day.`
                : "Every slot is planned — build the grocery list to lock in the week."}
            </p>
            {firstOpenSlot && (
              <Button
                type="button"
                className="mt-3.5"
                onClick={() => {
                  setSelectedDayId(firstOpenSlot.day.id);
                  setView("day");
                }}
              >
                Go to {firstOpenSlot.day.label} {firstOpenSlot.meal.slot.toLowerCase()}
                <ArrowRight className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
              </Button>
            )}
          </MintBlock>
          <div className="grid grid-cols-3 gap-2">
            <StatTile label="Avg kcal" value={Math.round(weekTotals.calories / days.length).toLocaleString()} />
            <StatTile label="Avg protein" value={`${Math.round(weekTotals.protein / days.length)}g`} />
            <StatTile label="Open slots" value={`${openSlotCount}`} />
          </div>
        </div>

        <div className="min-w-0 space-y-4 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <section aria-labelledby="meal-plan-week-heading">
            <h3 id="meal-plan-week-heading" className="type-eyebrow text-primary-700">This week</h3>
            <div className="no-scrollbar -mx-4 mt-2.5 flex gap-1.5 overflow-x-auto px-4 py-0.5 md:-mx-9 md:px-9 lg:mx-0 lg:px-0">
              {days.map((day) => {
                const totals = dayTotals(day);
                const isSelected = day.id === selectedDay.id;
                const isToday = day.iso === today;

                return (
                  <button
                    key={day.id}
                    type="button"
                    onClick={() => setSelectedDayId(day.id)}
                    aria-pressed={isSelected}
                    aria-current={isToday ? "date" : undefined}
                    className={cn(
                      "fw-press relative flex min-w-[68px] flex-1 flex-col items-center gap-1 rounded-inner px-1.5 pb-2 pt-2 text-center transition-colors",
                      isSelected
                        ? "bg-primary-950 text-white"
                        : "bg-surface text-ink ring-1 ring-inset ring-hairline hover:ring-primary-200"
                    )}
                  >
                    {isToday && (
                      <span
                        aria-hidden="true"
                        className={cn(
                          "absolute right-2 top-2 size-1.5 rounded-full",
                          isSelected ? "bg-primary-300" : "bg-accent-500"
                        )}
                      />
                    )}
                    {/* One text run keeps the name "Mon, Nov 30"; a hidden comma between the two
                        stacked labels read as "Mon , Nov 30". */}
                    <span className="sr-only">{day.label}, {day.date}</span>
                    <span aria-hidden="true" className={cn("text-[11px] font-semibold leading-none", isSelected ? "text-white/78" : "text-ink-muted")}>
                      {day.label}
                    </span>
                    <span aria-hidden="true" className="whitespace-nowrap text-sm font-bold leading-tight">{day.date}</span>
                    {isToday && <span className="sr-only">Today</span>}
                    <span className="sr-only">
                      {day.focus} {totals.protein}g protein
                    </span>
                    <span
                      className="mt-0.5 flex w-full items-center gap-0.5 px-1"
                      role="img"
                      aria-label={`${totals.planned} of ${day.meals.length} meals planned`}
                    >
                      <SlotStrip meals={day.meals} inverted={isSelected} />
                    </span>
                    <span className={cn("text-xs leading-none", isSelected ? "text-white/78" : "text-ink-muted")}>
                      {totals.planned}/{day.meals.length}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {view === "day" ? (
            <Card className="overflow-hidden">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="type-eyebrow text-primary-700">{selectedDay.focus}</p>
                  <h2 className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 type-card-title text-[22px] text-ink">
                    <span>{selectedDay.label}, {selectedDay.date}</span>
                    {selectedDay.iso === today && (
                      <Badge variant="success" size="sm" dot className="font-sans">
                        Today
                      </Badge>
                    )}
                  </h2>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:min-w-56">
                  <StatTile label="Calories" value={selectedTotals.calories.toLocaleString()} className="bg-page border-0" />
                  <StatTile label="Protein" value={`${selectedTotals.protein}g`} className="bg-sky-50 border-0 [&>p:first-child]:text-sky-700" />
                </div>
              </div>
              <div className="mt-4">
                <div className="mb-1.5 flex items-center justify-between gap-3 text-[13px]">
                  <span className="font-bold text-ink">Week planned</span>
                  <span className="text-ink-muted">
                    <span className="font-bold text-ink">{weekTotals.planned}/{slotCount}</span> · {weekPlannedPercent}%
                  </span>
                </div>
                <ProgressMeter
                  value={weekTotals.planned}
                  target={slotCount}
                  color="var(--color-primary-500)"
                  label={`${weekTotals.planned} of ${slotCount} meal slots planned this week`}
                />
              </div>

              {actionNote && (
                <div
                  role="status"
                  className="mt-4 flex items-start gap-2 rounded-inner bg-page px-3.5 py-3 text-sm font-semibold text-primary-800 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1 motion-safe:duration-300"
                >
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary-700" strokeWidth={2.25} aria-hidden="true" />
                  <span className="min-w-0 break-words">{actionNote}</span>
                </div>
              )}

              <div className="-mx-4 -mb-4 mt-4 divide-y divide-hairline-soft border-t border-hairline-soft md:-mx-[18px] md:-mb-[18px]">
                {selectedDay.meals.map((meal) => {
                  const isOpen = meal.status === "open";
                  const recipe = recipeForMeal(meal);

                  return (
                    <div
                      key={meal.slot}
                      className={cn("px-4 py-3.5 md:px-[18px]", isOpen && "bg-page")}
                    >
                      <div className="flex items-start gap-3">
                        {meal.status === "logged" ? (
                          <CheckCircle2 aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary-700" strokeWidth={2} />
                        ) : isOpen ? (
                          <CircleDashed aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-ink-subtle" strokeWidth={2} />
                        ) : (
                          <UtensilsCrossed aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary-700" strokeWidth={2} />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="type-eyebrow text-primary-700">
                                {meal.slot} · {slotLabel[meal.slot]}
                                {isOpen ? " · Suggested" : ""}
                              </p>
                              {isOpen && (
                                <p className="mt-1.5 text-xs text-ink-muted">
                                  Open slot — nothing planned yet
                                </p>
                              )}
                              <h3
                                className={cn(
                                  "mt-1.5 break-words type-card-title",
                                  isOpen ? "text-ink-muted" : "text-ink"
                                )}
                              >
                                {meal.title}
                              </h3>
                              <p className="mt-1 text-[13px] text-ink-muted">
                                <span className="font-bold text-ink">{meal.calories.toLocaleString()}</span> kcal
                                {" · "}
                                <span className="font-bold text-ink">{meal.protein}g</span> protein
                                {" · "}
                                {meal.prep}
                              </p>
                            </div>
                            {!isOpen && (
                              <Badge
                                variant={meal.status === "logged" ? "success" : "neutral"}
                                dot={meal.status === "logged"}
                                className="shrink-0"
                              >
                                {meal.status === "logged" ? "Logged" : meal.status === "added" ? "Added" : "Planned"}
                              </Badge>
                            )}
                          </div>
                          {isOpen ? (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              className="mt-3"
                              onClick={() => fillOpenSlot(selectedDay, meal)}
                            >
                              <Plus className="size-3.5 shrink-0" strokeWidth={2.4} aria-hidden="true" />
                              Fill slot
                            </Button>
                          ) : (
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              {recipe && (
                                <button type="button" onClick={() => setOpenRecipe(recipe)} className={smallSecondary}>
                                  <BookOpen className="size-3.5 shrink-0" strokeWidth={2.4} aria-hidden="true" />
                                  Open recipe
                                </button>
                              )}
                              {meal.status !== "logged" && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void logMealToToday(selectedDay, meal)}
                                    className={smallSecondary}
                                  >
                                    <UtensilsCrossed className="size-3.5 shrink-0" strokeWidth={2.4} aria-hidden="true" />
                                    Log to today
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => swapMeal(selectedDay, meal)}
                                    className={smallSecondary}
                                  >
                                    <RefreshCcw className="size-3.5 shrink-0" strokeWidth={2.4} aria-hidden="true" />
                                    Swap
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          ) : (
            <Card>
              <SectionHeader
                title="Week at a glance"
                description="Each strip is one day's meal slots — filled means planned, hollow means open."
                action={
                  <Badge variant={openSlotCount === 0 ? "success" : "warning"} dot>
                    {openSlotCount === 0 ? "Week complete" : `${openSlotCount} open`}
                  </Badge>
                }
              />
              {/* Legend for the strips below — a chart with no key is decoration. */}
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-inner bg-page px-3.5 py-2.5">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-ink-muted">
                  <span aria-hidden="true" className="h-1.5 w-6 rounded-full bg-primary-500" />
                  Planned
                </span>
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-ink-muted">
                  <span aria-hidden="true" className="h-1.5 w-6 rounded-full bg-track ring-1 ring-inset ring-hairline-strong" />
                  Open
                </span>
                <span className="text-xs text-ink-muted">
                  B / L / D / S = breakfast, lunch, dinner, snack
                </span>
              </div>
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {days.map((day) => {
                  const totals = dayTotals(day);
                  const isToday = day.iso === today;
                  const openSlots = day.meals
                    .filter((meal) => meal.status === "open")
                    .map((meal) => meal.slot);

                  return (
                    <button
                      key={day.id}
                      type="button"
                      onClick={() => {
                        setSelectedDayId(day.id);
                        setView("day");
                      }}
                      aria-current={isToday ? "date" : undefined}
                      className="fw-press min-w-0 rounded-inner border border-hairline bg-surface p-4 text-left transition-colors hover:border-primary-200"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] font-semibold text-ink">
                            <span>{day.label}, {day.date}</span>
                            {isToday && (
                              <Badge variant="success" size="sm">
                                Today
                              </Badge>
                            )}
                          </p>
                          <p className="mt-0.5 break-words text-xs text-ink-muted">{day.focus}</p>
                        </div>
                        <Badge
                          variant={totals.planned === day.meals.length ? "success" : "warning"}
                          className="shrink-0"
                        >
                          {totals.planned}/{day.meals.length}
                        </Badge>
                      </div>
                      <div
                        className="mt-3 flex items-start gap-1"
                        role="img"
                        aria-label={`${totals.planned} of ${day.meals.length} meals planned on ${day.label}: ${
                          openSlots.length > 0
                            ? `${openSlots.join(", ")} still open`
                            : "every slot filled"
                        }`}
                      >
                        <SlotStrip meals={day.meals} showLabels />
                      </div>
                      <p
                        className={cn(
                          "mt-2 break-words text-xs font-semibold",
                          openSlots.length > 0 ? "text-ink-muted" : "text-primary-700"
                        )}
                      >
                        {openSlots.length > 0
                          ? `Open: ${openSlots.join(", ")}`
                          : "Every slot filled"}
                      </p>
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <div className="min-w-0 rounded-inner bg-page px-3 py-2.5">
                          <p className="text-xs font-semibold text-ink-muted">Calories</p>
                          <p className="mt-1 type-figure text-[19px] text-ink">
                            {totals.calories.toLocaleString()}
                          </p>
                        </div>
                        <div className="min-w-0 rounded-inner bg-sky-50 px-3 py-2.5">
                          <p className="text-xs font-semibold text-sky-700">Protein</p>
                          <p className="mt-1 type-figure text-[19px] text-ink">
                            {totals.protein}g
                          </p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </Card>
          )}
        </div>

        <Card className="min-w-0 space-y-4 lg:col-start-2 lg:row-start-2 lg:self-start">
          <SectionHeader
            title="Grocery readiness"
            description="Planned meals are grouped into the grocery list as soon as the open slots are filled."
          />
          <div className="grid grid-cols-2 gap-2">
            <div className="min-w-0 rounded-inner bg-page px-3 py-3.5">
              <p className="type-figure text-ink">{uniqueIngredientCount.toLocaleString()}</p>
              <p className="mt-1 text-xs font-semibold text-ink-muted">unique ingredients</p>
            </div>
            <div className="min-w-0 rounded-inner bg-page px-3 py-3.5">
              <p className="type-figure text-ink">{openSlotCount.toLocaleString()}</p>
              <p className="mt-1 text-xs font-semibold text-ink-muted">slots to fill</p>
            </div>
          </div>
          <div className="space-y-2">
            <Link
              href="/app/grocery-list"
              className={cn(buttonBaseStyles, buttonVariantStyles.primary, buttonSizeStyles.md, "w-full")}
            >
              Build grocery list
              <ArrowRight className="size-3.5 shrink-0" strokeWidth={2.4} aria-hidden="true" />
            </Link>
            <Link
              href="/app/recipes"
              className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.md, "w-full")}
            >
              <BookOpen className="size-3.5 shrink-0" strokeWidth={2.4} aria-hidden="true" />
              Browse the recipe library
            </Link>
          </div>
        </Card>
      </div>

      {openRecipe && (
        <RecipeDetail
          recipe={openRecipe}
          onClose={() => setOpenRecipe(null)}
        />
      )}
    </div>
  );
}
