"use client";

import { deviceTimeZone, observeCalendarDay, TIME_ZONE_HEADER } from "@/lib/calendar-day";

import { EXPECTED_OWNER_HEADER } from "@/lib/request-owner";

import { useEffect, useState, useSyncExternalStore } from "react";
import { buildDailyGoalContext, type DailyGoalContext } from "@/lib/goal-context";
import { useGoalContextStore } from "@/lib/use-goal-context";
import { usePreviewOnboardingOverride } from "@/lib/preview-onboarding";
import { isNewPreviewUser, previewIdentityKey, previewKeySegment, previewSeed } from "@/lib/preview-user-kind";
import {
  SAMPLE_MEALS,
  SAMPLE_TARGETS,
  remaining,
  sumMeals,
  todayIsoDate,
  type MacroTargets,
  type MacroTotals,
  type MealItem,
  type MealRecord,
  type MealType,
} from "@/lib/fuelwell-data";

const PREVIEW_CACHE_PREFIX = "fuelwell-day-log-preview-v1";
const USER_CACHE_PREFIX = "fuelwell-day-log-user-v1";

type DayLogMode = "unknown" | "preview" | "authenticated" | "anonymous";
type PersistenceStatus = "idle" | "loading" | "saving" | "saved" | "error";

export type IdentityScope =
  | { mode: "authenticated"; userId: string }
  | { mode: "preview" }
  | { mode: "anonymous" };

export type DayLogPersistence = {
  mode: DayLogMode;
  status: PersistenceStatus;
  userId: string | null;
  date: string;
  error: string | null;
};

type DayLogSnapshot = {
  meals: MealRecord[];
  persistence: DayLogPersistence;
};

type DayLogResponse = {
  signedIn: boolean;
  revision?: string;
  userId?: string;
  date?: string;
  meals: MealRecord[];
  error?: string;
};

export type MutationResult<T = void> =
  | { ok: true; value: T }
  | { ok: false; error: string };

export type NewMealInput = {
  mealType: MealType;
  name: string;
  items: Array<Omit<MealItem, "id">>;
};

const listeners = new Set<() => void>();
const idAliases = new Map<string, string>();
let date = todayIsoDate();
let zone = deviceTimeZone();
let savedRevision: string | undefined;
// Sample meals carry sensible fixed times on the day they are seeded, not the moment the page loaded.
const SAMPLE_TIMES: Partial<Record<MealType, string>> = { breakfast: "08:00", lunch: "12:30", snack: "15:30", dinner: "18:30" };

function atLocalTime(day: string, time: string) {
  return new Date(`${day}T${time}:00`).toISOString();
}

const HOUR_MS = 60 * 60 * 1000;

/**
 * A sample meal's time on its day. A fixed time still ahead of now moves back a
 * whole number of hours so a sample meal is never logged in the future
 * (re-audit B10); just after midnight it stops at the start of the day.
 */
export function sampleMealTime(day: string, mealType: MealType, now: Date = new Date()): string {
  const fixed = new Date(`${day}T${SAMPLE_TIMES[mealType] ?? "12:00"}:00`).getTime();
  if (fixed <= now.getTime()) return new Date(fixed).toISOString();
  const shifted = fixed - Math.ceil((fixed - now.getTime()) / HOUR_MS) * HOUR_MS;
  return new Date(Math.max(shifted, new Date(`${day}T00:00:00`).getTime())).toISOString();
}

export function sampleMealsFor(day: string, now: Date = new Date()): MealRecord[] {
  return SAMPLE_MEALS.map((meal) => ({ ...meal, loggedAt: sampleMealTime(day, meal.mealType, now) }));
}

const SAMPLE_MEAL_IDS = new Set(SAMPLE_MEALS.map((meal) => meal.id));

/**
 * The server's sample meals carry the server's load time. Give them the time the
 * device copy already shows, else the device seed's time, so no load flashes another.
 */
function withSampleMealTimes(meals: MealRecord[], day: string): MealRecord[] {
  const stored = new Map((readCache(previewCacheKey(day)) ?? []).map((meal) => [meal.id, meal.loggedAt]));
  return meals.map((meal) =>
    SAMPLE_MEAL_IDS.has(meal.id)
      ? { ...meal, loggedAt: stored.get(meal.id) ?? sampleMealTime(day, meal.mealType) }
      : meal,
  );
}

const SAMPLE_YESTERDAY: Array<Omit<MealRecord, "loggedAt">> = [
  {
    id: "sample-yesterday-breakfast",
    mealType: "breakfast",
    name: "Oatmeal with banana",
    items: [
      { id: "sample-y-oats", name: "Oatmeal, cooked", servings: 1, calories: 166, protein: 6, carbs: 28, fat: 4 },
      { id: "sample-y-banana", name: "Banana", servings: 1, calories: 134, protein: 2, carbs: 35, fat: 0 },
    ],
  },
  {
    id: "sample-yesterday-lunch",
    mealType: "lunch",
    name: "Chicken breast, brown rice and broccoli",
    items: [
      { id: "sample-y-chicken", name: "Chicken breast, grilled", servings: 140, calories: 231, protein: 43, carbs: 0, fat: 5 },
      { id: "sample-y-rice", name: "Brown rice, cooked", servings: 160, calories: 179, protein: 5, carbs: 38, fat: 2 },
      { id: "sample-y-broccoli", name: "Broccoli, steamed", servings: 130, calories: 46, protein: 3, carbs: 9, fat: 0 },
    ],
  },
  {
    id: "sample-yesterday-snack",
    mealType: "snack",
    name: "Greek yogurt and almonds",
    items: [
      { id: "sample-y-yogurt", name: "Greek yogurt, plain nonfat", servings: 170, calories: 100, protein: 17, carbs: 6, fat: 1 },
      { id: "sample-y-almonds", name: "Almonds", servings: 28, calories: 164, protein: 6, carbs: 6, fat: 14 },
    ],
  },
  {
    id: "sample-yesterday-dinner",
    mealType: "dinner",
    name: "Salmon with roasted potatoes",
    items: [
      { id: "sample-y-salmon", name: "Salmon, baked", servings: 140, calories: 290, protein: 35, carbs: 0, fat: 16 },
      { id: "sample-y-potato", name: "Potatoes, roasted", servings: 150, calories: 200, protein: 4, carbs: 32, fat: 7 },
    ],
  },
];

export function sampleYesterday(day: string): MealRecord[] {
  return SAMPLE_YESTERDAY.map((meal) => ({ ...meal, loggedAt: atLocalTime(day, SAMPLE_TIMES[meal.mealType] ?? "12:00") }));
}

/** The preview seed for a day with no device copy: sample meals for the sample user, nothing for a new user. */
export function previewSeedFor(day: string): MealRecord[] {
  return previewSeed(() => sampleMealsFor(day), []);
}

/** The preview's made-up yesterday, offered to the sample user only. */
export function previewYesterdaySeed(day: string): MealRecord[] {
  return previewSeed(() => sampleYesterday(day), []);
}

let pendingSeed: MealRecord[] = previewSeedFor(date);
let activeIdentity: IdentityScope | null = null;
let identityGeneration = 0;
let initializedIdentityKey: string | null = null;
let initializePromise: Promise<boolean> | null = null;
let initializePromiseKey: string | null = null;
let mutationQueue: Promise<unknown> = Promise.resolve();
let snapshot: DayLogSnapshot = {
  meals: [],
  persistence: { mode: "unknown", status: "idle", userId: null, date, error: null },
};
const serverSnapshot: DayLogSnapshot = snapshot;

function previewCacheKey(day: string) {
  return `${PREVIEW_CACHE_PREFIX}${previewKeySegment()}:${day}`;
}

function userCacheKey(userId: string, day: string) {
  return `${USER_CACHE_PREFIX}:${userId}:${day}`;
}

function identityKey(identity: IdentityScope | null) {
  if (!identity) return "unknown";
  return identity.mode === "authenticated"
    ? `authenticated:${identity.userId}`
    : identity.mode === "preview" ? previewIdentityKey() : identity.mode;
}

function responseMatchesIdentity(body: DayLogResponse, identity: IdentityScope | null) {
  if (!identity) return true;
  if (identity.mode === "authenticated") {
    return body.signedIn && body.userId === identity.userId;
  }
  return !body.signedIn;
}

function adoptResponseIdentity(body: DayLogResponse) {
  if (activeIdentity) return;
  activeIdentity = body.signedIn && body.userId
    ? { mode: "authenticated", userId: body.userId }
    : { mode: "preview" };
}

function emit(next: DayLogSnapshot) {
  snapshot = next;
  listeners.forEach((listener) => listener());
}

function setMeals(
  meals: MealRecord[],
  persistence: Partial<DayLogPersistence> = {},
) {
  emit({
    meals,
    persistence: { ...snapshot.persistence, ...persistence },
  });
}

export function resetDayLogForIdentity(identity: IdentityScope | null, force = false) {
  if (!force && identityKey(activeIdentity) === identityKey(identity)) return;
  activeIdentity = identity;
  savedRevision = undefined;
  pendingSeed = previewSeedFor(date);
  identityGeneration += 1;
  initializedIdentityKey = null;
  initializePromise = null;
  initializePromiseKey = null;
  mutationQueue = Promise.resolve();
  idAliases.clear();
  emit({
    meals: [],
    persistence: {
      mode: "unknown",
      status: "idle",
      userId: identity?.mode === "authenticated" ? identity.userId : null,
      date,
      error: null,
    },
  });
}

function readCache(key: string): MealRecord[] | null {
  if (typeof window === "undefined") return null;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(key) ?? "null") as {
      meals?: MealRecord[];
    } | null;
    return parsed && Array.isArray(parsed.meals) ? parsed.meals : null;
  } catch {
    return null;
  }
}

function writeCache(key: string, meals: MealRecord[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify({ date, meals }));
  } catch {
    // The server remains authoritative; a full localStorage bucket is non-fatal.
  }
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Meal persistence failed.";
}

async function readResponse(response: Response): Promise<DayLogResponse> {
  const body = (await response.json().catch(() => ({}))) as Partial<DayLogResponse>;
  if (!response.ok) throw new Error(body.error || `Meal persistence failed (${response.status}).`);
  if (!Array.isArray(body.meals)) throw new Error("Day log response was incomplete.");
  return body as DayLogResponse;
}

export async function initializeDayLog(refresh = false): Promise<boolean> {
  const nextDate = todayIsoDate();
  const nextZone = deviceTimeZone();
  if (date !== nextDate || zone !== nextZone) {
    date = nextDate;
    zone = nextZone;
    resetDayLogForIdentity(activeIdentity, true);
  }
  const requestKey = identityKey(activeIdentity);
  if (!refresh && initializedIdentityKey === requestKey) return true;
  if (initializePromise && initializePromiseKey === requestKey) {
    if (!refresh) return initializePromise;
    const generation = identityGeneration;
    await initializePromise;
    if (generation !== identityGeneration) return false;
  }

  setMeals(snapshot.meals, { status: "loading", error: null });
  const requestGeneration = identityGeneration;
  const requestIdentity = activeIdentity;
  const request = (async () => {
    try {
      const response = await fetch(`/api/day-log?date=${encodeURIComponent(date)}`, {
        cache: "no-store", headers: { [TIME_ZONE_HEADER]: zone },
      });
      const body = await readResponse(response);

      if (requestGeneration !== identityGeneration) return false;
      if (!responseMatchesIdentity(body, requestIdentity)) {
        throw new Error("Day log response did not match the active account.");
      }
      adoptResponseIdentity(body);
      savedRevision = body.revision;

      if (body.signedIn) {
        if (!body.userId) throw new Error("Authenticated day log response omitted the user.");
        writeCache(userCacheKey(body.userId, date), body.meals);
        setMeals(body.meals, {
          mode: "authenticated",
          status: "saved",
          userId: body.userId,
          error: null,
        });
        initializedIdentityKey = identityKey(activeIdentity);
        return true;
      }

      const isPreview = activeIdentity?.mode !== "anonymous";
      const signedOutMeals = isPreview
        ? readCache(previewCacheKey(date)) ?? (isNewPreviewUser() ? [] : pendingSeed)
        : [];
      if (isPreview) writeCache(previewCacheKey(date), signedOutMeals);
      setMeals(signedOutMeals, {
        mode: isPreview ? "preview" : "anonymous",
        status: "saved",
        userId: null,
        error: null,
      });
      initializedIdentityKey = identityKey(activeIdentity);
      return true;
    } catch (error) {
      if (requestGeneration !== identityGeneration) return false;
      setMeals(snapshot.meals, {
        mode: "unknown",
        status: "error",
        userId: requestIdentity?.mode === "authenticated" ? requestIdentity.userId : null,
        error: errorText(error),
      });
      return false;
    }
  })();
  initializePromise = request;
  initializePromiseKey = requestKey;
  void request.then(
    () => {
      if (initializePromise === request) {
        initializePromise = null;
        initializePromiseKey = null;
      }
    },
    () => {
      if (initializePromise === request) {
        initializePromise = null;
        initializePromiseKey = null;
      }
    },
  );
  return request;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function newUuid() {
  return crypto.randomUUID();
}

function normalizeId(id: string) {
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return id;
  }
  const existing = idAliases.get(id);
  if (existing) return existing;
  const generated = newUuid();
  idAliases.set(id, generated);
  return generated;
}

function normalizeMealIds(meal: MealRecord): MealRecord {
  const mealId = normalizeId(meal.id);
  return {
    ...meal,
    id: mealId,
    items: meal.items.map((item) => ({
      ...item,
      id: normalizeId(item.id),
    })),
  };
}

function resolveMealId(mealId: string) {
  return idAliases.get(mealId) ?? mealId;
}

function enqueue<T>(operation: () => Promise<MutationResult<T>>): Promise<MutationResult<T>> {
  const result = mutationQueue.then(operation, operation);
  mutationQueue = result.then(() => undefined, () => undefined);
  return result;
}

async function mutate<T>(
  optimistic: (current: MealRecord[]) => MealRecord[],
  request: () => Promise<Response>,
  value: T,
): Promise<MutationResult<T>> {
  const queuedGeneration = identityGeneration;
  return enqueue(async () => {
    if (queuedGeneration !== identityGeneration) {
      return { ok: false, error: "The active account changed before the meal was saved." };
    }
    if (!(await initializeDayLog())) {
      return { ok: false, error: snapshot.persistence.error || "Day log did not initialize." };
    }
    if (queuedGeneration !== identityGeneration) {
      return { ok: false, error: "The active account changed before the meal was saved." };
    }

    const operationGeneration = queuedGeneration;
    const operationUserId = snapshot.persistence.userId;
    const before = snapshot.meals;
    const optimisticMeals = optimistic(before);
    setMeals(optimisticMeals, { status: "saving", error: null });

    if (snapshot.persistence.mode === "preview") {
      writeCache(previewCacheKey(date), optimisticMeals);
      setMeals(optimisticMeals, { status: "saved", error: null });
      return { ok: true, value };
    }

    if (snapshot.persistence.mode !== "authenticated" || !snapshot.persistence.userId) {
      const message = "Authentication state is unknown; meal was not persisted.";
      setMeals(before, { status: "error", error: message });
      return { ok: false, error: message };
    }

    try {
      const body = await readResponse(await request());
      if (operationGeneration !== identityGeneration) {
        return { ok: false, error: "The active account changed before the meal was saved." };
      }
      if (!body.signedIn || body.userId !== operationUserId) {
        throw new Error("Authenticated day log response did not match the current user.");
      }
      savedRevision = body.revision;
      writeCache(userCacheKey(body.userId, date), body.meals);
      setMeals(body.meals, { status: "saved", error: null });
      return { ok: true, value };
    } catch (error) {
      const message = errorText(error);
      if (operationGeneration !== identityGeneration) {
        return { ok: false, error: "The active account changed before the meal was saved." };
      }
      setMeals(before, { status: "error", error: message });
      return { ok: false, error: message };
    }
  });
}

function jsonRequest(method: "POST" | "PATCH" | "DELETE", body: unknown) {
  return fetch("/api/day-log", {
    method,
    headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID(),
      ...(savedRevision ? { "x-fuelwell-revision": savedRevision } : {}), [TIME_ZONE_HEADER]: zone, [EXPECTED_OWNER_HEADER]: snapshot.persistence.userId ?? "signed-out" },
    body: JSON.stringify(body),
  });
}

export function addMeal(input: NewMealInput): Promise<MutationResult<MealRecord>> {
  const meal: MealRecord = {
    id: newUuid(),
    mealType: input.mealType,
    name: input.name,
    loggedAt: new Date().toISOString(),
    items: input.items.map((item) => ({ ...item, id: newUuid() })),
  };
  return mutate(
    (current) => [...current, meal],
    () => jsonRequest("POST", { date, meal }),
    meal,
  );
}

export function hydrateDayLog(seedMeals: MealRecord[]) {
  if (isNewPreviewUser() && activeIdentity?.mode !== "authenticated") seedMeals = [];
  if (activeIdentity?.mode !== "authenticated") seedMeals = withSampleMealTimes(seedMeals, date);
  pendingSeed = seedMeals;
  if (
    !initializedIdentityKey
    && snapshot.persistence.mode === "unknown"
    && activeIdentity?.mode === "preview"
  ) {
    setMeals(seedMeals, { status: snapshot.persistence.status });
  }
}

/**
 * TDY-04: a new sample user who just finished setup starts today empty instead of on the
 * sample meals. Preview only; called once per setup run, so meals logged after it stay.
 */
export function startEmptyPreviewDay() {
  if (activeIdentity?.mode === "authenticated" || snapshot.persistence.mode === "authenticated") return;
  pendingSeed = [];
  writeCache(previewCacheKey(todayIsoDate()), []);
  if (snapshot.persistence.mode === "preview" || snapshot.persistence.mode === "unknown") {
    setMeals([], { status: snapshot.persistence.status });
  }
}

export function addMealRecord(input: MealRecord): Promise<MutationResult<MealRecord>> {
  const meal = normalizeMealIds(input);
  return mutate(
    (current) => [...current.filter((candidate) => candidate.id !== meal.id), meal],
    () => jsonRequest("POST", { date, meal }),
    meal,
  );
}

export function duplicateMeal(mealId: string): Promise<MutationResult<MealRecord | null>> {
  const source = snapshot.meals.find((candidate) => candidate.id === resolveMealId(mealId));
  if (!source) return Promise.resolve({ ok: true, value: null });
  const duplicated: MealRecord = {
    ...source,
    id: newUuid(),
    name: `${source.name} copy`,
    loggedAt: new Date().toISOString(),
    items: source.items.map((item) => ({ ...item, id: newUuid() })),
  };
  return mutate(
    (current) => [...current, duplicated],
    () => jsonRequest("POST", { date, meal: duplicated }),
    duplicated,
  );
}

export function replaceMeal(mealId: string, input: MealRecord) {
  const resolvedId = resolveMealId(mealId);
  const meal = normalizeMealIds({ ...input, id: resolvedId });
  return mutate(
    (current) => current.map((candidate) => (candidate.id === resolvedId ? meal : candidate)),
    () => jsonRequest("POST", { date, meal }),
    meal,
  );
}

export function updateMealItem(
  mealId: string,
  itemId: string,
  patch: Partial<Omit<MealItem, "id">>,
) {
  const resolvedId = resolveMealId(mealId);
  return mutate(
    (current) => current.map((meal) =>
      meal.id !== resolvedId
        ? meal
        : {
            ...meal,
            items: meal.items.map((item) => item.id === itemId ? { ...item, ...patch } : item),
          },
    ),
    () => jsonRequest("PATCH", { date, mealId: resolvedId, itemId, patch }),
    undefined,
  );
}

export function removeMeal(mealId: string) {
  const resolvedId = resolveMealId(mealId);
  return mutate(
    (current) => current.filter((meal) => meal.id !== resolvedId),
    () => jsonRequest("DELETE", { date, mealId: resolvedId }),
    undefined,
  );
}

export async function resetDayLog(): Promise<MutationResult<void>> {
  if (!(await initializeDayLog())) {
    return { ok: false, error: snapshot.persistence.error || "Day log did not initialize." };
  }
  if (snapshot.persistence.mode !== "preview") {
    const message = "Reset is available only for the local preview day log.";
    setMeals(snapshot.meals, { status: "error", error: message });
    return { ok: false, error: message };
  }
  const seeded = previewSeedFor(date);
  writeCache(previewCacheKey(date), seeded);
  setMeals(seeded, { status: "saved", error: null });
  return { ok: true, value: undefined };
}

export function moveMeal(mealId: string, mealType: MealType) {
  const source = snapshot.meals.find((candidate) => candidate.id === resolveMealId(mealId));
  if (!source) return Promise.resolve<MutationResult<MealRecord | null>>({ ok: true, value: null });
  return replaceMeal(mealId, { ...source, mealType });
}

/** Removes one item; the last item takes its meal with it. */
export function removeMealItem(mealId: string, itemId: string) {
  const source = snapshot.meals.find((candidate) => candidate.id === resolveMealId(mealId));
  if (!source) return Promise.resolve<MutationResult<MealRecord | null>>({ ok: true, value: null });
  const items = source.items.filter((item) => item.id !== itemId);
  if (items.length === 0) {
    return removeMeal(mealId).then((result) => (result.ok ? { ok: true as const, value: null } : result));
  }
  return replaceMeal(mealId, { ...source, items });
}

function shiftIsoDate(day: string, offset: number) {
  const [year, month, dayOfMonth] = day.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, dayOfMonth + offset));
  return shifted.toISOString().slice(0, 10);
}

/**
 * Read-only meals for an earlier day. Never touches the live day's store. Preview reads the
 * device copy of that day, which only exists if the sample session was used on that day.
 */
export async function readPastDayMeals(day: string): Promise<MealRecord[]> {
  const response = await fetch(`/api/day-log?date=${encodeURIComponent(day)}`, {
    cache: "no-store", headers: { [TIME_ZONE_HEADER]: zone },
  });
  const body = await readResponse(response);
  if (body.signedIn) {
    if (snapshot.persistence.mode !== "authenticated" || body.userId !== snapshot.persistence.userId) return [];
    return body.meals;
  }
  return snapshot.persistence.mode === "preview" ? readCache(previewCacheKey(day)) ?? [] : [];
}

/** `sample` marks the preview's made-up yesterday, shown so the repeat shortcut can be tried. */
export type PastDay = { date: string; meals: MealRecord[]; sample?: boolean };

/** The last `days` days before today, newest first. Empty until loaded or when unavailable. */
export function useMealHistory(days = 7) {
  const current = useSyncExternalStore(subscribe, getDayLogSnapshot, () => serverSnapshot);
  const ready = current.persistence.mode === "authenticated" || current.persistence.mode === "preview";
  const key = `${current.persistence.mode}:${current.persistence.userId ?? ""}:${current.persistence.date}`;
  const [history, setHistory] = useState<{ key: string; days: PastDay[] }>({ key: "", days: [] });

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const today = current.persistence.date;
    const dates = Array.from({ length: days }, (_, index) => shiftIsoDate(today, -(index + 1)));
    void Promise.all(dates.map((day) => readPastDayMeals(day).catch(() => [] as MealRecord[]))).then((all) => {
      if (cancelled) return;
      const preview = current.persistence.mode === "preview";
      setHistory({
        key,
        days: dates.map((day, index) =>
          preview && index === 0 && all[index].length === 0 && previewYesterdaySeed(day).length > 0
            ? { date: day, meals: previewYesterdaySeed(day), sample: true }
            : { date: day, meals: all[index] },
        ),
      });
    });
    return () => {
      cancelled = true;
    };
  }, [ready, key, days, current.persistence.date, current.persistence.mode]);

  return history.key === key ? history.days : [];
}

export type DayBudget = {
  context: DailyGoalContext;
  /** False until the member's goal plan has loaded; nothing should show a target before then. */
  loaded: boolean;
  notice: string | null;
};

/**
 * The one source for today's targets and what is left. Preview applies the macros a new sample
 * user chose in setup, the same override Today applies.
 */
export function computeDayBudget(input: Parameters<typeof buildDailyGoalContext>[0] & {
  overrideMacros?: Partial<MacroTargets> | null;
}): DailyGoalContext {
  const base = buildDailyGoalContext(input);
  const override = input.overrideMacros;
  if (!override) return base;
  const targets: MacroTargets = {
    calories: Number(override.calories) || base.targets.calories,
    protein: Number(override.protein) || base.targets.protein,
    carbs: Number(override.carbs) || base.targets.carbs,
    fat: Number(override.fat) || base.targets.fat,
  };
  const left = (key: keyof MacroTargets) => remaining(input.totals[key], targets[key]);
  return {
    ...base,
    targets,
    remaining: { calories: left("calories"), protein: left("protein"), carbs: left("carbs"), fat: left("fat") },
  };
}

export function useDayBudget(): DayBudget & { meals: MealRecord[]; totals: MacroTotals } {
  const { meals, totals, targets } = useDayLog();
  const { goalPlan, integrationSummary, goalPlanLoaded, persistenceError } = useGoalContextStore();
  const override = usePreviewOnboardingOverride();
  const context = computeDayBudget({
    date: todayIsoDate(),
    meals,
    totals,
    targets,
    goalPlan,
    integration: integrationSummary,
    overrideMacros: override?.macros ?? null,
  });
  return { context, loaded: goalPlanLoaded, notice: persistenceError, meals, totals };
}

export function getDayLogSnapshot() {
  return snapshot;
}

export function useDayLog() {
  useEffect(() => {
    void initializeDayLog();
    return observeCalendarDay(() => { void initializeDayLog(); });
  }, []);

  const current = useSyncExternalStore(subscribe, getDayLogSnapshot, () => serverSnapshot);
  const totals: MacroTotals = sumMeals(current.meals);
  const targets: MacroTargets = SAMPLE_TARGETS;

  return {
    meals: current.meals,
    totals,
    targets,
    persistence: current.persistence,
    addMeal,
    duplicateMeal,
    hydrateDayLog,
    updateMealItem,
    removeMeal,
    resetDayLog,
    replaceMeal,
    addMealRecord,
    moveMeal,
    removeMealItem,
  };
}

export type RecentDay = { date: string; meals: MealRecord[] };

/**
 * Today plus the previous days, newest first. The store holds one date, so
 * earlier days are read from the server for a signed-in user and from the
 * device cache in preview. A day that fails to load is left out.
 */
export async function loadRecentDays(dayCount = 7): Promise<RecentDay[]> {
  if (!(await initializeDayLog())) return [];
  const { mode, userId } = snapshot.persistence;
  const today = date;
  const earlier = Array.from({ length: Math.max(0, dayCount - 1) }, (_, index) => shiftIsoDate(today, -(index + 1)));
  const read = async (day: string): Promise<RecentDay | null> => {
    if (mode === "preview") return { date: day, meals: readCache(previewCacheKey(day)) ?? [] };
    if (mode !== "authenticated" || !userId) return null;
    try {
      const response = await fetch(`/api/day-log?date=${encodeURIComponent(day)}`, {
        cache: "no-store",
        headers: { [TIME_ZONE_HEADER]: zone },
      });
      const body = await readResponse(response);
      if (!body.signedIn || body.userId !== userId) return null;
      return { date: day, meals: body.meals };
    } catch {
      return null;
    }
  };
  const rest = await Promise.all(earlier.map(read));
  return [{ date: today, meals: snapshot.meals }, ...rest.filter((day): day is RecentDay => day !== null)];
}
