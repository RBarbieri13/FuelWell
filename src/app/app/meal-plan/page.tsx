"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { BookOpen, CalendarDays, ListPlus, Plus, RefreshCcw, Rows3 } from "lucide-react";
import { Badge, Tag } from "@/components/ui/badge";
import { Button, buttonBaseStyles, buttonSizeStyles, buttonVariantStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { MintBlock } from "@/components/ui/mint-block";
import { useUndoToast } from "@/components/ui/toast";
import { RecipeDetail } from "@/components/recipes/recipe-detail";
import { useRecipeActions } from "@/components/recipes/use-recipe-actions";
import { BoardCard, DayBars, DayStrip, EmptyDay, MealRow, MiniBars, loggedCaloriesForSlot, mealPlate } from "@/components/meal-plan/plan-bits";
import { PlanGrocerySheet } from "@/components/meal-plan/plan-grocery-sheet";
import { StarterPreview } from "@/components/meal-plan/starter-preview";
import { SwapSheet } from "@/components/meal-plan/swap-sheet";
import { PrintPortal } from "@/components/groceries/print-portal";
import { cn } from "@/lib/utils/cn";
import { todayIsoDate, remaining, type MealType } from "@/lib/fuelwell-data";
import { useDayLog } from "@/lib/use-day-log";
import { getGrocerySnapshot, setGroceryItems, useGroceryList } from "@/lib/use-grocery-list";
import {
  dayVerdict,
  groceryAddMessage,
  groceryItemsFromPlan,
  isPlanned,
  nextOpenSlot,
  planGroceries,
  plannedMacros,
  recipeForPlannedMeal,
  weekCalendar,
  type PlanMacros,
} from "@/lib/meal-plan-logic";
import {
  buildStarterDays,
  getMealPlanSnapshot,
  initializeMealPlan,
  mealPlanView,
  plannedMealFromRecipe,
  starterPlanMessage,
  suggestRecipeForSlot,
  useMealPlan,
  type PlanDay,
  type PlanSlot,
  type PlannedMeal,
} from "@/lib/use-meal-plan";
import type { Recipe } from "@/lib/recipes-data";
import { takePendingPlanUndo } from "@/lib/plan-pick";
import { formatShortDate } from "@/lib/calendar-day";
import { useOverlayHistory } from "@/lib/use-overlay-history";
import MealPlanLoading from "./loading";

type SlotRef = { dayId: string; slot: PlanSlot };

const FLASH_MS = 1600;
const PUSHED_PLAN_RECIPE_KEY = "fuelwell:meal-plan-pushed-recipe";

function PageTitle({ children }: { children?: React.ReactNode }) {
  return (
    <header className="flex min-w-0 items-start justify-between gap-3">
      <h1 className="type-display text-ink">Meal plan</h1>
      {children}
    </header>
  );
}

export default function MealPlanPage() {
  const { days, persistence, setPlanMeal, createStarterMealPlan, ensurePlanDay, removePlanDay, removePlanDays } = useMealPlan();
  const { totals, targets, meals: todayMeals } = useDayLog();
  const { items: groceryItems } = useGroceryList();
  const { toasts: recipeToasts, ...recipeActions } = useRecipeActions();
  const { showUndo, undoToast } = useUndoToast();
  const today = todayIsoDate();
  const [pickedIso, setPickedIso] = useState<string | null>(null);
  const [view, setView] = useState<"day" | "week">("day");
  const [swap, setSwap] = useState<(SlotRef & { mode: "swap" | "fill" }) | null>(null);
  const [groceryOpen, setGroceryOpen] = useState(false);
  const [openMeal, setOpenMeal] = useState<(SlotRef & { recipe: Recipe }) | null>(null);
  const [requestedMeal, setRequestedMeal] = useState<{ iso: string; slot: string; recipeId: string } | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (flashTimer.current) clearTimeout(flashTimer.current);
  }, []);

  const recipeHistory = useOverlayHistory(PUSHED_PLAN_RECIPE_KEY, (params) => {
    const [iso, slot, recipeId] = ["day", "slot", "recipe"].map((name) => params.get(name));
    const request = iso && slot && recipeId ? { iso, slot, recipeId } : null;
    setRequestedMeal(request);
    if (!request) setOpenMeal(null);
    return request !== null;
  });

  // The URL names the recipe; it can only be shown once the plan it sits in has loaded (after a reload or Forward).
  useEffect(() => {
    if (!requestedMeal || persistence.status === "loading" || days.length === 0) return;
    const day = days.find((candidate) => candidate.iso === requestedMeal.iso);
    const meal = day?.meals.find((candidate) => candidate.slot === requestedMeal.slot);
    const recipe = meal ? recipeForPlannedMeal(meal) : undefined;
    /* eslint-disable react-hooks/set-state-in-effect -- resolves the URL request against the loaded plan once */
    setRequestedMeal(null);
    setOpenMeal(day && meal && recipe?.id === requestedMeal.recipeId ? { dayId: day.id, slot: meal.slot, recipe } : null);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [requestedMeal, persistence.status, days]);

  // A recipe picked for a slot in Recipes comes back here with its Undo (lead decision D).
  const pendingTaken = useRef(false);
  useEffect(() => {
    if (persistence.status === "loading" || days.length === 0) return;
    // Deferred so a development double mount does not clear the toast it just showed.
    const timer = setTimeout(() => {
      if (pendingTaken.current) return;
      pendingTaken.current = true;
      const requested = new URLSearchParams(window.location.search).get("day");
      const pending = takePendingPlanUndo();
      if (requested) setPickedIso(requested);
      if (!pending) return;
      setPickedIso(pending.iso);
      flashRow(pending.dayId, pending.slot);
      showUndo(pending.message, () => {
        if (!pending.previous) return;
        void setPlanMeal(pending.dayId, pending.slot, pending.previous).then((undone) => {
          if (undone.ok) flashRow(pending.dayId, pending.slot);
        });
      });
    }, 0);
    return () => clearTimeout(timer);
    // Runs once, when the plan has loaded; the helpers it calls are stable in effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [persistence.status, days.length]);

  const planTargets: PlanMacros = targets;
  const week = useMemo(() => weekCalendar(persistence.weekStart, days), [persistence.weekStart, days]);
  const groceryNames = useMemo(() => groceryItems.map((item) => item.name), [groceryItems]);
  const plan = useMemo(() => planGroceries(days, groceryNames, today), [days, groceryNames, today]);
  const next = nextOpenSlot(days, today);
  const slotCount = days.reduce((count, day) => count + day.meals.length, 0);
  const plannedCount = days.reduce((count, day) => count + day.meals.filter(isPlanned).length, 0);

  const flashKey = (dayId: string, slot: PlanSlot) => `${dayId}:${slot}`;
  function visibleTarget(selector: string) {
    return [...document.querySelectorAll<HTMLElement>(selector)].find((node) => node.offsetParent !== null);
  }
  // The changed row is brought above the toast so its tint is seen (PLN-14).
  function flashRow(dayId: string, slot: PlanSlot) {
    if (flashTimer.current) clearTimeout(flashTimer.current);
    setFlash(flashKey(dayId, slot));
    flashTimer.current = setTimeout(() => setFlash(null), FLASH_MS);
    requestAnimationFrame(() => {
      visibleTarget(`[data-plan-row="${flashKey(dayId, slot)}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  }
  function scrollToDay(iso: string) {
    setTimeout(() => {
      visibleTarget(`[data-plan-day="${iso}"]`)?.scrollIntoView({ block: "start", behavior: "smooth" });
    }, 80);
  }

  // Today when it is planned, else the next planned day, else today with its Add day.
  const defaultIso =
    week.find((slot) => slot.iso === today && slot.day)?.iso ??
    week.find((slot) => slot.iso > today && slot.day)?.iso ??
    (week.some((slot) => slot.iso === today) ? today : week.find((slot) => slot.day)?.iso ?? week[0]?.iso ?? today);
  const selectedIso = pickedIso && week.some((slot) => slot.iso === pickedIso) ? pickedIso : defaultIso;
  const selected = week.find((slot) => slot.iso === selectedIso);

  const loadView = mealPlanView(days, persistence);
  if (loadView === "loading") return <MealPlanLoading />;

  if (loadView === "unavailable") {
    return (
      <div className="space-y-4 px-4 pt-2 md:space-y-5 md:px-9 md:py-8">
        <PageTitle />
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

  if (loadView === "empty") {
    return (
      <div className="space-y-4 px-4 pt-2 md:space-y-5 md:px-9 md:py-8">
        <PageTitle />
        {persistence.mode === "authenticated" && (
          <p className="max-w-xl text-sm leading-normal text-ink-muted">
            Your account does not have a meal plan for this week yet. Starting one does not import another account or preview plan.
          </p>
        )}
        <StarterPreview
          busy={busy}
          note={note}
          onStart={async () => {
            setBusy(true);
            const created = buildStarterDays();
            const result = await createStarterMealPlan();
            setBusy(false);
            if (!result.ok) {
              setNote(`Meal plan was not saved: ${result.error}`);
              return;
            }
            setNote("");
            setPickedIso(today);
            showUndo(starterPlanMessage(created), () => { void removePlanDays(created.map((day) => day.iso)); });
            scrollToDay(today);
          }}
        />
        {undoToast}
      </div>
    );
  }


  async function replaceMeal(day: PlanDay, slot: PlanSlot, nextMeal: PlannedMeal, message: string) {
    const previous = day.meals.find((meal) => meal.slot === slot);
    const result = await setPlanMeal(day.id, slot, nextMeal);
    if (!result.ok) {
      setNote(`Plan was not saved: ${result.error}`);
      return false;
    }
    setNote("");
    flashRow(day.id, slot);
    showUndo(message, () => {
      if (!previous) return;
      void setPlanMeal(day.id, slot, previous).then((undone) => {
        if (undone.ok) flashRow(day.id, slot);
      });
    });
    return true;
  }

  function fillWithSuggestion(day: PlanDay, meal: PlannedMeal) {
    void replaceMeal(day, meal.slot, { ...meal, status: "added" }, `${day.label} ${meal.slot.toLowerCase()} filled`);
  }

  async function addDay(iso: string, label: string) {
    setBusy(true);
    const result = await ensurePlanDay(iso);
    setBusy(false);
    if (!result.ok) {
      setNote(`Day was not added: ${result.error}`);
      return;
    }
    setPickedIso(iso);
    showUndo(`${label} added with suggestions`, () => { void removePlanDay(iso); });
  }

  async function addPlanToGroceries(keys: string[]) {
    const chosen = plan.additions.filter((item) => keys.includes(item.key));
    const additions = groceryItemsFromPlan(chosen);
    const before = getGrocerySnapshot().items;
    const result = await setGroceryItems([...additions, ...before]);
    if (!result.ok) {
      setNote(`Groceries were not saved: ${result.error}`);
      return false;
    }
    const addedNames = new Set(additions.map((item) => item.name.toLocaleLowerCase()));
    const beforeNames = new Set(before.map((item) => item.name.toLocaleLowerCase()));
    showUndo(groceryAddMessage(additions.length, plan.alreadyOnList), () => {
      void setGroceryItems(
        getGrocerySnapshot().items.filter((item) => {
          const name = item.name.toLocaleLowerCase();
          return beforeNames.has(name) || !addedNames.has(name);
        }),
      );
    });
    return true;
  }

  async function removeFromPlan(day: PlanDay, meal: PlannedMeal) {
    const used = day.meals.filter((candidate) => candidate.slot !== meal.slot).map((candidate) => candidate.title);
    const suggestion = suggestRecipeForSlot(meal.slot, [...used, meal.title], day.meals.length);
    const opened: PlannedMeal = suggestion ? plannedMealFromRecipe(meal.slot, suggestion, "open") : { ...meal, status: "open" };
    recipeHistory.close("/app/meal-plan");
    await replaceMeal(day, meal.slot, opened, `${meal.title} removed from ${day.label}`);
  }

  function openRecipeFor(day: PlanDay, meal: PlannedMeal) {
    const recipe = recipeForPlannedMeal(meal);
    if (!recipe) return;
    setOpenMeal({ dayId: day.id, slot: meal.slot, recipe });
    const params = new URLSearchParams({ day: day.iso, slot: meal.slot, recipe: recipe.id });
    recipeHistory.open(`/app/meal-plan?${params}`);
  }

  // Logging from the plan also marks the planned meal as logged, as Log to today did.
  const planRecipeActions = {
    ...recipeActions,
    logRecipe: async (recipe: Recipe, slot: MealType) => {
      const result = await recipeActions.logRecipe(recipe, slot);
      const target = openMeal && getMealPlanSnapshot().days.find((day) => day.id === openMeal.dayId);
      const planned = target?.meals.find((meal) => meal.slot === openMeal?.slot);
      if (result.ok && target && planned && planned.recipeId === recipe.id && planned.status !== "logged") {
        void setPlanMeal(target.id, planned.slot, { ...planned, status: "logged" });
      }
      return result;
    },
  };

  // A recipe opened from a plan day is scored against that day without itself (item 10).
  const openDay = openMeal ? days.find((day) => day.id === openMeal.dayId) : undefined;
  const openPlanned = openDay?.meals.find((meal) => meal.slot === openMeal?.slot);
  const dayTotals = openDay ? plannedMacros(openDay.meals, openMeal?.slot) : null;
  const left = openDay && openDay.iso !== today && dayTotals
    ? {
        calories: remaining(dayTotals.calories, targets.calories),
        protein: remaining(dayTotals.protein, targets.protein),
        carbs: remaining(dayTotals.carbs, targets.carbs),
        fat: remaining(dayTotals.fat, targets.fat),
      }
    : {
        calories: remaining(totals.calories, targets.calories),
        protein: remaining(totals.protein, targets.protein),
        carbs: remaining(totals.carbs, targets.carbs),
        fat: remaining(totals.fat, targets.fat),
      };

  const swapDay = swap ? days.find((day) => day.id === swap.dayId) : undefined;
  const addCount = plan.additions.length;
  const toCook = plan.mealCount;
  const summary = slotCount === 0
    ? "No meals planned yet."
    : `${plannedCount} of ${slotCount} planned · ${toCook} still to cook.${next ? ` ${next.day.label} ${next.meal.slot.toLowerCase()} is next.` : ""}`;

  const groceryButton = (className?: string, long?: boolean) => (
    <Button className={className} onClick={() => setGroceryOpen(true)} aria-haspopup="dialog">
      <ListPlus aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.4} />
      <span className="truncate">
        {addCount > 0 ? (long ? `Add ${addCount} from today to Groceries` : `Add ${addCount} items from today`) : "Groceries are ready"}
      </span>
    </Button>
  );

  const openFromToday = days.filter((day) => day.iso >= today).reduce((count, day) => count + day.meals.filter((meal) => !isPlanned(meal)).length, 0);
  const nextBlock = (className?: string) => next ? (
    <MintBlock as="section" className={className} eyebrow={`Next open slot · ${openFromToday} left`} aria-label="Next open slot">
      <p className="mt-2 type-statement text-ink">
        {next.day.label} {next.meal.slot.toLowerCase()} is open.
      </p>
      <div className="mt-3 flex min-w-0 items-center gap-3 rounded-inner bg-surface p-2.5">
        <span className="relative size-16 shrink-0 overflow-hidden rounded-inner bg-page">{mealPlate(next.meal)}</span>
        <div className="min-w-0">
          <p className="font-heading text-[17px] leading-[1.2] font-medium break-words text-ink">{next.meal.title}</p>
          <div className="mt-1.5 flex flex-wrap gap-[5px]">
            <Tag variant="default">{next.meal.calories.toLocaleString()} kcal</Tag>
            <Tag variant="info">{next.meal.protein}g P</Tag>
            <Tag variant="neutral">{next.meal.prep}</Tag>
          </div>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-2">
        <Button className="min-w-0 px-3" onClick={() => fillWithSuggestion(next.day, next.meal)}>
          <Plus aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.4} />
          <span className="truncate">Fill with this</span>
        </Button>
        <Button
          variant="secondary"
          className="min-w-0 px-3"
          aria-haspopup="dialog"
          onClick={() => setSwap({ dayId: next.day.id, slot: next.meal.slot, mode: "fill" })}
        >
          <RefreshCcw aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.2} />
          <span className="truncate max-[359px]:hidden">Other ideas</span>
          <span className="truncate min-[360px]:hidden">Ideas</span>
        </Button>
      </div>
    </MintBlock>
  ) : null;

  const boardNext = next ? (
    <MintBlock as="section" eyebrow={`Next open slot · ${openFromToday} left`} aria-label="Next open slot">
      <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-5 gap-y-3">
        <p className="type-statement shrink-0 text-ink">
          {next.day.label} {next.meal.slot.toLowerCase()} is open.
        </p>
        <div className="flex min-w-0 flex-1 items-center gap-3 rounded-inner bg-surface p-2">
          <span className="relative size-12 shrink-0 overflow-hidden rounded-inner bg-page">{mealPlate(next.meal)}</span>
          <p className="min-w-0 flex-1 font-heading text-[17px] leading-[1.2] font-medium break-words text-ink">{next.meal.title}</p>
          <div className="flex shrink-0 flex-wrap gap-[5px]">
            <Tag variant="default">{next.meal.calories.toLocaleString()} kcal</Tag>
            <Tag variant="info">{next.meal.protein}g P</Tag>
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button onClick={() => fillWithSuggestion(next.day, next.meal)}>
            <Plus aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.4} />
            Fill with this
          </Button>
          <Button variant="secondary" aria-haspopup="dialog" onClick={() => setSwap({ dayId: next.day.id, slot: next.meal.slot, mode: "fill" })}>
            <RefreshCcw aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.2} />
            Other ideas
          </Button>
        </div>
      </div>
    </MintBlock>
  ) : null;

  const groceryCard = (
    <Card className="min-w-0">
      <h2 className="type-card-title text-[19px] text-ink">Groceries for this plan</h2>
      <p className="mt-1 text-sm leading-normal text-ink-muted">
        {addCount > 0
          ? `${addCount} ${addCount === 1 ? "item" : "items"} for the ${toCook} ${toCook === 1 ? "meal" : "meals"} still to cook from today ${addCount === 1 ? "is" : "are"} not on your list yet.`
          : toCook > 0
            ? "Everything the meals from today need is on your list."
            : "No planned meals left from today. Plan one and its ingredients can go straight to your list."}
      </p>
      <div className="mt-3.5 grid gap-2">
        {toCook > 0 && groceryButton("w-full")}
        <Link href="/app/recipes" className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.md, "w-full")}>
          <BookOpen aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.2} />
          Browse recipes
        </Link>
      </div>
    </Card>
  );

  const dayDetail = selected && (
    <>
      {selected.day ? (
        <>
          <Card className="min-w-0 scroll-mt-24 px-4 py-3.5" aria-labelledby="plan-day-title" data-plan-day={selected.iso}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                {selected.day.focus && <p className="type-eyebrow text-primary-700">{selected.day.focus}</p>}
                <h2 id="plan-day-title" className="mt-1 type-card-title text-ink">
                  {formatShortDate(selected.day.iso)}
                  {selected.iso === today && <span className="sr-only">, today</span>}
                </h2>
              </div>
              <Badge variant="default" className="shrink-0 font-bold">
                {selected.day.meals.filter(isPlanned).length} of {selected.day.meals.length} planned
              </Badge>
            </div>
            <p className="mt-3 text-[15px] leading-snug font-semibold text-primary-700">{dayVerdict(selected.day, planTargets)}</p>
            <div className="mt-3">
              <DayBars totals={plannedMacros(selected.day.meals)} targets={planTargets} />
            </div>
            <p className="mt-2.5 type-meta text-ink-muted">Planned meals only. Open slots are not counted.</p>
          </Card>
          <Card padding="none" className="min-w-0 overflow-hidden">
            <ul className="divide-y divide-hairline-soft" aria-label={`${selected.day.label} meals`}>
              {selected.day.meals.map((meal) => {
                const day = selected.day!;
                return (
                  <MealRow
                    key={meal.slot}
                    meal={meal}
                    dayLabel={day.label}
                    loggedCalories={day.iso === today ? loggedCaloriesForSlot(todayMeals, meal.slot) : null}
                    rowKey={flashKey(day.id, meal.slot)}
                    past={day.iso < today}
                    flash={flash === flashKey(day.id, meal.slot)}
                    onOpen={recipeForPlannedMeal(meal) ? () => openRecipeFor(day, meal) : undefined}
                    onSwap={() => setSwap({ dayId: day.id, slot: meal.slot, mode: "swap" })}
                    onFill={() => fillWithSuggestion(day, meal)}
                  />
                );
              })}
            </ul>
          </Card>
        </>
      ) : (
        <Card className="min-w-0 scroll-mt-24" data-plan-day={selected.iso}>
          <h2 className="type-card-title text-ink">
            {formatShortDate(selected.iso)}
          </h2>
          <p className="mt-1 text-sm text-ink-muted">{selected.iso < today ? "This day has passed without a plan." : "Not planned yet."}</p>
          {selected.iso >= today && (
            <EmptyDay className="mt-3" label={selected.label} busy={busy} onAdd={() => void addDay(selected.iso, selected.label)} />
          )}
        </Card>
      )}
    </>
  );

  const weekList = (
    <Card padding="none" className="min-w-0 overflow-hidden">
      <ul className="divide-y divide-hairline-soft" aria-label="This week">
        {week.map((slot) => {
          const day = slot.day;
          const macros = day ? plannedMacros(day.meals) : null;
          return (
            <li key={slot.iso} className="flex min-h-[64px] items-center gap-3 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-bold text-ink">
                  {formatShortDate(slot.iso)}
                  {slot.iso === today && <span className="ml-2 text-xs font-semibold text-primary-700">Today</span>}
                </p>
                <p className="mt-0.5 text-xs text-ink-muted">
                  {day && macros
                    ? `${day.meals.filter(isPlanned).length} of ${day.meals.length} planned · ${macros.calories.toLocaleString()} kcal · ${macros.protein}g P`
                    : "Not planned"}
                </p>
              </div>
              {day ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setPickedIso(slot.iso);
                    setView("day");
                  }}
                  aria-label={`Open ${slot.label}`}
                >
                  Open
                </Button>
              ) : slot.iso >= today ? (
                <Button variant="secondary" size="sm" disabled={busy} onClick={() => void addDay(slot.iso, slot.label)} aria-label={`Add ${slot.label} to the plan`}>
                  <Plus aria-hidden="true" className="size-3.5" strokeWidth={2.4} />
                  Add day
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </Card>
  );

  return (
    <div className="px-4 pt-2 pb-2 md:px-9 md:py-8">
      {/* Phone and tablet: one day at a time. */}
      <div className="flex flex-col gap-3.5 lg:hidden">
        <PageTitle>
          <Button
            variant="secondary"
            size="sm"
            className="mt-1.5 shrink-0"
            onClick={() => setView(view === "day" ? "week" : "day")}
            aria-label={view === "day" ? "Show the week" : "Show one day"}
          >
            {view === "day" ? (
              <CalendarDays aria-hidden="true" className="size-3.5" strokeWidth={2.2} />
            ) : (
              <Rows3 aria-hidden="true" className="size-3.5" strokeWidth={2.2} />
            )}
            {view === "day" ? "Week" : "Day"}
          </Button>
        </PageTitle>
        {note && (
          <p role="alert" className="rounded-inner border border-rose-100 bg-rose-50 px-3.5 py-3 text-sm text-rose-700">
            {note}
          </p>
        )}
        <div className="flex flex-col gap-3.5 md:grid md:grid-cols-[minmax(0,1fr)_320px] md:items-start md:gap-6">
          <div className="flex min-w-0 flex-col gap-3.5">
            {view === "day" ? (
              <>
                <DayStrip week={week} selectedIso={selectedIso} todayIso={today} onSelect={setPickedIso} />
                {dayDetail}
              </>
            ) : (
              <>
                <p className="type-verdict text-primary-700">{summary}</p>
                {weekList}
              </>
            )}
          </div>
          <div className="contents md:flex md:min-w-0 md:flex-col md:gap-3.5">
            {nextBlock("order-first md:order-none")}
            {groceryCard}
          </div>
        </div>
      </div>

      {/* Desktop: the whole week as a board (PLN-01). */}
      <div className="hidden flex-col gap-4 lg:flex">
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h1 className="type-display text-ink">Meal plan</h1>
            <p className="mt-2 type-verdict text-primary-700">{summary}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2.5">
            <Link href="/app/recipes" className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.md)}>
              <BookOpen aria-hidden="true" className="size-4" strokeWidth={2.2} />
              Recipes
            </Link>
            {toCook > 0 && groceryButton(undefined, true)}
          </div>
        </header>
        {boardNext}
        {note && (
          <p role="alert" className="rounded-inner border border-rose-100 bg-rose-50 px-3.5 py-3 text-sm text-rose-700">
            {note}
          </p>
        )}
        <div className="grid grid-cols-7 items-start gap-2 xl:gap-3" role="list" aria-label="This week">
          {week.map((slot) => (
            <section
              key={slot.iso}
              role="listitem"
              className="flex min-w-0 scroll-mt-24 flex-col gap-2"
              aria-label={formatShortDate(slot.iso)}
              data-plan-day={slot.iso}
            >
              <div className="flex flex-col gap-0.5 px-0.5">
                <span className="truncate text-[15px] font-bold text-ink">
                  {formatShortDate(slot.iso)}
                  {slot.iso === today && <span className="sr-only">, today</span>}
                </span>
                <span className={cn("truncate text-xs", slot.iso === today ? "font-semibold text-primary-700" : "text-ink-muted")}>
                  {slot.iso === today ? "Today" : slot.day ? slot.day.focus || "Planned" : "Not planned"}
                </span>
              </div>
              {slot.day ? (
                <>
                  <MiniBars day={slot.day} targets={planTargets} />
                  {slot.day.meals.map((meal) => {
                    const day = slot.day!;
                    return (
                      <BoardCard
                        key={meal.slot}
                        meal={meal}
                        dayLabel={day.label}
                        loggedCalories={day.iso === today ? loggedCaloriesForSlot(todayMeals, meal.slot) : null}
                        rowKey={flashKey(day.id, meal.slot)}
                        past={day.iso < today}
                        flash={flash === flashKey(day.id, meal.slot)}
                        onOpen={recipeForPlannedMeal(meal) ? () => openRecipeFor(day, meal) : undefined}
                        onSwap={() => setSwap({ dayId: day.id, slot: meal.slot, mode: "swap" })}
                        onFill={() => fillWithSuggestion(day, meal)}
                      />
                    );
                  })}
                </>
              ) : (
                <EmptyDay
                  className="min-h-[200px]"
                  label={slot.label}
                  busy={busy}
                  past={slot.iso < today}
                  onAdd={() => void addDay(slot.iso, slot.label)}
                />
              )}
            </section>
          ))}
        </div>
        <p className="type-meta text-ink-muted">
          K calories · P protein · C carbs · F fat, planned meals against the {targets.calories.toLocaleString()} kcal,{" "}
          {targets.protein}g, {targets.carbs}g, {targets.fat}g targets.
        </p>
      </div>

      {swap && swapDay && (
        <SwapSheet
          day={swapDay}
          slot={swap.slot}
          mode={swap.mode}
          targets={planTargets}
          onOpenChange={(open) => !open && setSwap(null)}
          onUse={(recipe) =>
            replaceMeal(
              swapDay,
              swap.slot,
              plannedMealFromRecipe(swap.slot, recipe, "added"),
              swap.mode === "swap" ? `${swap.slot} swapped` : `${swapDay.label} ${swap.slot.toLowerCase()} filled`,
            )
          }
        />
      )}
      {groceryOpen && <PlanGrocerySheet plan={plan} onOpenChange={setGroceryOpen} onAdd={addPlanToGroceries} />}
      {openMeal && (
        <RecipeDetail
          recipe={openMeal.recipe}
          planStatus={null}
          onClose={() => recipeHistory.close("/app/meal-plan")}
          left={left}
          groceryNames={groceryNames}
          actions={planRecipeActions}
          planContext={{
            dayName: openDay && openDay.iso !== today ? openDay.label : undefined,
            logged: openPlanned?.status === "logged",
            onRemove:
              openDay && openPlanned && openPlanned.status !== "logged" && openPlanned.status !== "open"
                ? () => void removeFromPlan(openDay, openPlanned)
                : undefined,
          }}
        />
      )}
      {recipeToasts}
      {undoToast}
      <PrintPortal>
        <h1 className="text-2xl font-bold">Meal plan</h1>
        <p className="mt-1 text-sm">{summary}</p>
        {week.map((slot) => (
          <section key={slot.iso} className="mt-4 break-inside-avoid">
            <h2 className="text-base font-bold">
              {formatShortDate(slot.iso)}
              {slot.day?.focus ? ` · ${slot.day.focus}` : ""}
            </h2>
            {slot.day ? (
              <ul className="mt-1 text-sm">
                {slot.day.meals.map((meal) => (
                  <li key={meal.slot} className="border-b border-gray-300 py-1">
                    <b>{meal.slot}:</b> {meal.title} · {meal.calories.toLocaleString()} kcal · {meal.protein}g P
                    {meal.status === "open" ? " (suggested, open)" : meal.status === "logged" ? " (logged)" : ""}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-gray-600">Not planned</p>
            )}
          </section>
        ))}
      </PrintPortal>
    </div>
  );
}
