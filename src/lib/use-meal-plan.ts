"use client";

import { observeCalendarDay } from "@/lib/calendar-day";
import type { IdentityScope } from "@/lib/use-day-log";
import { previewIdentityKey, previewKeySegment, previewSeed } from "@/lib/preview-user-kind";
import { EXPECTED_OWNER_HEADER } from "@/lib/request-owner";

import { useEffect, useSyncExternalStore } from "react";
import { RECIPES, type Recipe } from "@/lib/recipes-data";
import {
  planDaysSchema,
  type PlanDay,
  type PlannedMeal,
  type PlannedMealStatus,
  type PlanSlot,
} from "@/lib/meal-plan-types";

export type { PlanDay, PlannedMeal, PlannedMealStatus, PlanSlot } from "@/lib/meal-plan-types";

export const PLAN_SLOTS: PlanSlot[] = ["Breakfast", "Lunch", "Dinner", "Snack"];

/**
 * Seed plan referenced by recipe id — titles/macros/prep derive from the
 * recipe library so the plan never shows numbers the recipe dialog disagrees
 * with. Statuses mirror the sample day log (Mon breakfast + lunch logged).
 */
const SEED_SPECS: Array<{
  id: string;
  offset: number;
  focus: string;
  meals: Array<{ slot: PlanSlot; recipeId: string; status: PlannedMealStatus }>;
}> = [
  {
    id: "mon",
    offset: 0,
    focus: "Training day",
    meals: [
      { slot: "Breakfast", recipeId: "greek-yogurt-power-bowl", status: "logged" },
      { slot: "Lunch", recipeId: "chicken-quinoa-bowl", status: "logged" },
      { slot: "Dinner", recipeId: "salmon-rice-plate", status: "planned" },
      { slot: "Snack", recipeId: "cottage-cheese-toast", status: "planned" },
    ],
  },
  {
    id: "tue",
    offset: 1,
    focus: "Light carbs",
    meals: [
      { slot: "Breakfast", recipeId: "egg-white-oat-cakes", status: "planned" },
      { slot: "Lunch", recipeId: "chicken-salad-classic", status: "planned" },
      { slot: "Dinner", recipeId: "shrimp-zucchini-noodles", status: "open" },
      { slot: "Snack", recipeId: "protein-shake-pb-banana", status: "planned" },
    ],
  },
  {
    id: "wed",
    offset: 2,
    focus: "Busy day",
    meals: [
      { slot: "Breakfast", recipeId: "chicken-breakfast-skillet-speedy", status: "planned" },
      { slot: "Lunch", recipeId: "turkey-avocado-wrap", status: "planned" },
      { slot: "Dinner", recipeId: "chicken-sheet-pan-speedy", status: "planned" },
      { slot: "Snack", recipeId: "chicken-protein-snack-classic", status: "open" },
    ],
  },
  {
    id: "thu",
    offset: 3,
    focus: "Recovery",
    meals: [
      { slot: "Breakfast", recipeId: "veggie-tofu-scramble", status: "planned" },
      { slot: "Lunch", recipeId: "chickpea-power-salad", status: "open" },
      { slot: "Dinner", recipeId: "steak-sweet-potato", status: "planned" },
      { slot: "Snack", recipeId: "cottage-cheese-toast", status: "planned" },
    ],
  },
];

export function plannedMealFromRecipe(
  slot: PlanSlot,
  recipe: Recipe,
  status: PlannedMealStatus,
): PlannedMeal {
  return {
    slot,
    recipeId: recipe.id,
    title: recipe.title,
    calories: recipe.perServing.calories,
    protein: recipe.perServing.protein,
    prep: `${recipe.minutes} min`,
    status,
  };
}

function mondayOfCurrentWeek(now = new Date()): Date {
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return monday;
}

function isoDate(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Seed dates are generated from the real current week (audit M1). */
export function buildSeedDays(now = new Date()): PlanDay[] {
  const monday = mondayOfCurrentWeek(now);
  return SEED_SPECS.map((spec) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + spec.offset);
    return {
      id: spec.id,
      label: date.toLocaleDateString("en-US", { weekday: "short" }),
      date: date.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      iso: isoDate(date),
      focus: spec.focus,
      meals: spec.meals.flatMap((meal) => {
        const recipe = RECIPES.find((candidate) => candidate.id === meal.recipeId);
        return recipe ? [plannedMealFromRecipe(meal.slot, recipe, meal.status)] : [];
      }),
    };
  });
}

/**
 * The starter plan from today through Sunday, never a past day (lead decision A).
 * The store holds one week, so on a weekend only the days left are planned.
 */
export function buildStarterDays(now = new Date()): PlanDay[] {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const daysLeft = 7 - ((today.getDay() + 6) % 7);
  return Array.from({ length: daysLeft }, (_, index) => {
    const spec = SEED_SPECS[index % SEED_SPECS.length];
    const date = new Date(today);
    date.setDate(today.getDate() + index);
    const label = date.toLocaleDateString("en-US", { weekday: "short" });
    return {
      id: label.toLowerCase(),
      label,
      date: date.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      iso: isoDate(date),
      focus: spec.focus,
      meals: spec.meals.flatMap((meal) => {
        const recipe = RECIPES.find((candidate) => candidate.id === meal.recipeId);
        const status: PlannedMealStatus = meal.status === "logged" ? "planned" : meal.status;
        return recipe ? [plannedMealFromRecipe(meal.slot, recipe, status)] : [];
      }),
    };
  });
}

/** "Planned Sat and Sun. Next week can be planned from Monday." */
export function starterPlanMessage(days: readonly Pick<PlanDay, "label">[]) {
  const labels = days.map((day) => day.label);
  const named = labels.length <= 2 ? labels.join(" and ") : `${labels[0]} to ${labels.at(-1)}`;
  const base = `Planned ${named}.`;
  return labels.length <= 2 ? `${base} Next week can be planned from Monday.` : base;
}

const PREVIEW_CACHE_PREFIX = "fuelwell-meal-plan-preview-v2";
const USER_CACHE_PREFIX = "fuelwell-meal-plan-user-v2";
let weekStart = isoDate(mondayOfCurrentWeek());

type MealPlanMode = "unknown" | "preview" | "authenticated";
type MealPlanStatus = "idle" | "loading" | "saving" | "saved" | "error";

export type MealPlanPersistence = {
  mode: MealPlanMode;
  status: MealPlanStatus;
  userId: string | null;
  weekStart: string;
  error: string | null;
};

type MealPlanSnapshot = {
  days: PlanDay[];
  persistence: MealPlanPersistence;
};

type MealPlanResponse = {
  signedIn: boolean;
  userId?: string;
  weekStart?: string;
  days: PlanDay[];
  error?: string;
};

// A failed or unfinished load leaves days empty exactly like a new account
// does. Only a finished load sets the mode, so the empty-plan screen (whose
// Start button writes a week) is shown for a known mode and nothing else.
export function mealPlanView(days: PlanDay[], persistence: MealPlanPersistence) {
  if (days.length > 0) return "plan" as const;
  if (persistence.mode !== "unknown") return "empty" as const;
  return persistence.status === "error" ? "unavailable" as const : "loading" as const;
}

export type MealPlanMutationResult =
  | { ok: true; value: PlanDay[] }
  | { ok: false; error: string };

let snapshot: MealPlanSnapshot = {
  days: [],
  persistence: {
    mode: "unknown",
    status: "idle",
    userId: null,
    weekStart,
    error: null,
  },
};
const serverSnapshot = snapshot;
const listeners = new Set<() => void>();
let initialized = false;
let initializePromise: Promise<boolean> | null = null;
let mutationQueue: Promise<void> = Promise.resolve();
let storeEpoch = 0;
let expectedIdentity: IdentityScope | null = null;
// Which preview user the loaded week belongs to, so a change of user kind loads again.
let loadedPreviewKind: string | null = null;

export function resetMealPlanForIdentity(identity: IdentityScope) {
  if (expectedIdentity?.mode === identity.mode && (identity.mode !== "authenticated" ||
      (expectedIdentity.mode === "authenticated" && expectedIdentity.userId === identity.userId))) return;
  expectedIdentity = identity;
  storeEpoch += 1;
  initialized = false;
  initializePromise = null;
  mutationQueue = Promise.resolve();
  setDays([], { mode: "unknown", status: "idle", userId: null, error: null });
}

function emit(next: MealPlanSnapshot) {
  snapshot = next;
  listeners.forEach((listener) => listener());
}

function setDays(days: PlanDay[], patch: Partial<MealPlanPersistence> = {}) {
  emit({
    days,
    persistence: { ...snapshot.persistence, ...patch },
  });
}

function previewCacheKey() {
  return `${PREVIEW_CACHE_PREFIX}${previewKeySegment()}:${weekStart}`;
}

/** The week a preview device starts from: the sample week for the sample user, an empty one for a new user. */
export function previewPlanDays(now = new Date()): PlanDay[] {
  return previewSeed(() => buildSeedDays(now), []);
}

export function mealPlanUserCachePrefix(userId: string) {
  return `${USER_CACHE_PREFIX}:${userId}:`;
}

function userCacheKey(userId: string) {
  return `${mealPlanUserCachePrefix(userId)}${weekStart}`;
}

function readCache(key: string): PlanDay[] | null {
  if (typeof window === "undefined") return null;
  try {
    const cached = JSON.parse(window.localStorage.getItem(key) ?? "null") as {
      days?: unknown;
    } | null;
    const parsed = planDaysSchema.safeParse(cached?.days);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function writeCache(key: string, days: PlanDay[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify({ weekStart, days }));
  } catch {
    // Signed-in server state remains authoritative; preview persistence is best effort.
  }
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Meal plan persistence failed.";
}

async function readResponse(response: Response): Promise<MealPlanResponse> {
  const body = (await response.json().catch(() => ({}))) as Partial<MealPlanResponse>;
  if (!response.ok) throw new Error(body.error || `Meal plan request failed (${response.status}).`);
  const parsedDays = planDaysSchema.safeParse(body.days);
  if (!parsedDays.success) throw new Error("Meal plan response was incomplete.");
  return { ...body, days: parsedDays.data, signedIn: body.signedIn === true };
}

export async function initializeMealPlan(): Promise<boolean> {
  const nextWeek = isoDate(mondayOfCurrentWeek());
  if (nextWeek !== weekStart) {
    weekStart = nextWeek;
    storeEpoch += 1;
    initialized = false;
    initializePromise = null;
    mutationQueue = Promise.resolve();
    setDays([], { weekStart, status: "idle", mode: "unknown", error: null });
  }
  if (initialized && snapshot.persistence.mode === "preview" && loadedPreviewKind !== previewIdentityKey()) {
    storeEpoch += 1;
    initialized = false;
    initializePromise = null;
    mutationQueue = Promise.resolve();
  }
  if (initialized) return true;
  if (initializePromise) return initializePromise;

  const epoch = storeEpoch;
  setDays(snapshot.days, { status: "loading", error: null });
  initializePromise = (async () => {
    try {
      const response = await fetch(
        `/api/meal-plan?weekStart=${encodeURIComponent(weekStart)}`,
        { cache: "no-store" },
      );
      const body = await readResponse(response);
      if (epoch !== storeEpoch) return false;

      if (expectedIdentity && (expectedIdentity.mode === "authenticated"
        ? !body.signedIn || body.userId !== expectedIdentity.userId
        : expectedIdentity.mode !== "preview" || body.signedIn)) {
        throw new Error("Meal plan response did not match the active account.");
      }

      if (body.signedIn) {
        if (!body.userId || body.weekStart !== weekStart) {
          throw new Error("Authenticated meal plan response omitted its owner or week.");
        }
        initialized = true;
        writeCache(userCacheKey(body.userId), body.days);
        setDays(body.days, {
          mode: "authenticated",
          status: "saved",
          userId: body.userId,
          error: null,
        });
        return true;
      }

      if (expectedIdentity?.mode !== "preview") {
        throw new Error("Sign in or open the preview to load a meal plan.");
      }
      initialized = true;
      const previewDays = readCache(previewCacheKey()) ?? previewPlanDays();
      writeCache(previewCacheKey(), previewDays);
      loadedPreviewKind = previewIdentityKey();
      setDays(previewDays, {
        mode: "preview",
        status: "saved",
        userId: null,
        error: null,
      });
      return true;
    } catch (error) {
      if (epoch === storeEpoch) {
        setDays(snapshot.days, {
          mode: "unknown",
          status: "error",
          userId: null,
          error: errorText(error),
        });
      }
      return false;
    } finally {
      if (epoch === storeEpoch) initializePromise = null;
    }
  })();
  return initializePromise;
}

function enqueue(operation: () => Promise<MealPlanMutationResult>) {
  const result = mutationQueue.then(operation, operation);
  mutationQueue = result.then(() => undefined, () => undefined);
  return result;
}

function replacePlan(transform: (current: PlanDay[]) => PlanDay[]): Promise<MealPlanMutationResult> {
  const epoch = storeEpoch;
  const changedAccount = { ok: false as const, error: "The active account changed before the meal plan was saved." };
  // A write queued behind a load that has not finished, or that failed, would
  // replace a saved week the user has not seen yet.
  if (snapshot.persistence.mode === "unknown") {
    return Promise.resolve({ ok: false, error: "Your meal plan has not loaded, so nothing was saved." });
  }
  return enqueue(async () => {
    if (epoch !== storeEpoch) return changedAccount;
    if (!(await initializeMealPlan())) {
      return { ok: false, error: snapshot.persistence.error || "Meal plan did not initialize." };
    }

    if (epoch !== storeEpoch) return changedAccount;
    const before = snapshot.days;
    const parsed = planDaysSchema.safeParse(transform(before));
    if (!parsed.success) return { ok: false, error: "Meal plan update was invalid." };
    const next = parsed.data;
    setDays(next, { status: "saving", error: null });

    if (snapshot.persistence.mode === "preview") {
      writeCache(previewCacheKey(), next);
      setDays(next, { status: "saved", error: null });
      return { ok: true, value: next };
    }

    const expectedUserId = snapshot.persistence.userId;
    if (snapshot.persistence.mode !== "authenticated" || !expectedUserId) {
      const message = "Authentication state is unknown; meal plan was not persisted.";
      setDays(before, { status: "error", error: message });
      return { ok: false, error: message };
    }

    try {
      const body = await readResponse(await fetch("/api/meal-plan", {
        method: "PUT",
        headers: { "content-type": "application/json", [EXPECTED_OWNER_HEADER]: snapshot.persistence.userId ?? "signed-out" },
        body: JSON.stringify({ weekStart, days: next }),
      }));
      if (epoch !== storeEpoch) return changedAccount;
      if (
        !body.signedIn ||
        body.userId !== expectedUserId ||
        body.weekStart !== weekStart
      ) {
        throw new Error("Authenticated meal plan response did not match the current user.");
      }
      writeCache(userCacheKey(expectedUserId), body.days);
      setDays(body.days, { status: "saved", error: null });
      return { ok: true, value: body.days };
    } catch (error) {
      if (epoch !== storeEpoch) return changedAccount;
      const message = errorText(error);
      setDays(before, { status: "error", error: message });
      return { ok: false, error: message };
    }
  });
}

export function setPlanMeal(dayId: string, slot: PlanSlot, meal: PlannedMeal) {
  return replacePlan((current) => current.map((day) =>
    day.id === dayId
      ? {
          ...day,
          meals: day.meals.map((candidate) => candidate.slot === slot ? meal : candidate),
        }
      : day,
  ));
}

/**
 * A new day in this week's plan with every slot open and a suggestion in
 * each (PLN-01 Add day).
 */
export function buildPlanDay(iso: string, existing: readonly PlanDay[]): PlanDay {
  const [year, month, dayOfMonth] = iso.split("-").map(Number);
  const date = new Date(year, month - 1, dayOfMonth);
  const label = date.toLocaleDateString("en-US", { weekday: "short" });
  const usedTitles = existing.flatMap((day) => day.meals.map((meal) => meal.title));
  const meals: PlannedMeal[] = [];
  PLAN_SLOTS.forEach((slot, index) => {
    const recipe = suggestRecipeForSlot(slot, [...usedTitles, ...meals.map((meal) => meal.title)], date.getDate() + index);
    if (recipe) meals.push(plannedMealFromRecipe(slot, recipe, "open"));
  });
  return {
    id: label.toLowerCase(),
    label,
    date: date.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    iso,
    focus: "",
    meals,
  };
}

function inThisWeek(iso: string) {
  const [year, month, day] = weekStart.split("-").map(Number);
  const sunday = isoDate(new Date(year, month - 1, day + 6));
  return iso >= weekStart && iso <= sunday;
}

export async function ensurePlanDay(iso: string): Promise<MealPlanMutationResult & { dayId?: string }> {
  const found = snapshot.days.find((day) => day.iso === iso);
  if (found) return { ok: true, value: snapshot.days, dayId: found.id };
  if (!inThisWeek(iso)) return { ok: false, error: "That day is not in this week's plan." };
  if (iso < isoDate(new Date())) return { ok: false, error: "Past days cannot be planned." };
  const result = await replacePlan((current) => {
    if (current.some((day) => day.iso === iso)) return current;
    return [...current, buildPlanDay(iso, current)].sort((a, b) => a.iso.localeCompare(b.iso));
  });
  if (!result.ok) return result;
  return { ...result, dayId: result.value.find((day) => day.iso === iso)?.id };
}

export function removePlanDay(iso: string) {
  return replacePlan((current) => current.filter((day) => day.iso !== iso));
}

export function removePlanDays(isos: readonly string[]) {
  return replacePlan((current) => current.filter((day) => !isos.includes(day.iso)));
}

export function createStarterMealPlan(now = new Date()) {
  return replacePlan(() => buildStarterDays(now));
}

export function clearMealPlanCacheForUser(userId: string) {
  if (typeof window === "undefined") return;
  try {
    const prefix = mealPlanUserCachePrefix(userId);
    for (let index = window.localStorage.length - 1; index >= 0; index -= 1) {
      const key = window.localStorage.key(index);
      if (key?.startsWith(prefix)) window.localStorage.removeItem(key);
    }
  } finally {
    if (snapshot.persistence.userId === userId) {
      storeEpoch += 1;
      initialized = false;
      initializePromise = null;
      mutationQueue = Promise.resolve();
      setDays([], {
        mode: "unknown",
        status: "idle",
        userId: null,
        error: null,
      });
    }
  }
}

/**
 * Pick a recipe for a slot, excluding titles already on that day (audit M4)
 * and preferring lean-protein options. `offset` rotates through the ranked
 * pool so repeated swaps do not return the same suggestion.
 */
export function suggestRecipeForSlot(
  slot: PlanSlot,
  excludeTitles: Iterable<string>,
  offset = 0,
): Recipe | undefined {
  const excluded = new Set([...excludeTitles].map((title) => title.toLowerCase()));
  const pool = RECIPES.filter(
    (recipe) => recipe.meal === slot && !excluded.has(recipe.title.toLowerCase()),
  );
  if (pool.length === 0) return undefined;
  const lean = pool.filter((recipe) => recipe.perServing.protein >= 25);
  const ranked = (lean.length > 0 ? lean : pool)
    .slice()
    .sort((a, b) => b.perServing.protein - a.perServing.protein);
  return ranked[offset % ranked.length];
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return snapshot;
}

export function getMealPlanSnapshot() {
  return snapshot;
}

export function useMealPlan() {
  useEffect(() => {
    void initializeMealPlan();
    return observeCalendarDay(() => { void initializeMealPlan(); });
  }, []);
  const current = useSyncExternalStore(subscribe, getSnapshot, () => serverSnapshot);
  return {
    days: current.days,
    persistence: current.persistence,
    setPlanMeal,
    createStarterMealPlan,
    ensurePlanDay,
    removePlanDay,
    removePlanDays,
  };
}
