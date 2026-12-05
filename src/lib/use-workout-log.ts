"use client";

import { deviceTimeZone, observeCalendarDay } from "@/lib/calendar-day";

import { EXPECTED_OWNER_HEADER } from "@/lib/request-owner";

import { useEffect, useSyncExternalStore } from "react";
import type { WorkoutEntry } from "@/lib/coach/types";
import { todayIsoDate } from "@/lib/fuelwell-data";
import type { IdentityScope, MutationResult } from "@/lib/use-day-log";

const LEGACY_STORAGE_KEY = "fuelwell-workout-log-v1";
const PREVIEW_CACHE_PREFIX = "fuelwell-workout-log-preview-v2";
const USER_CACHE_PREFIX = "fuelwell-workout-log-user-v2";

type WorkoutLogMode = "unknown" | "preview" | "authenticated" | "anonymous";
type PersistenceStatus = "idle" | "loading" | "saving" | "saved" | "error";

export type WorkoutLogPersistence = {
  mode: WorkoutLogMode;
  status: PersistenceStatus;
  userId: string | null;
  date: string;
  error: string | null;
};

type WorkoutLogSnapshot = {
  workouts: WorkoutEntry[];
  persistence: WorkoutLogPersistence;
};

type WorkoutLogResponse = {
  signedIn: boolean;
  revision?: string;
  userId?: string;
  date?: string;
  workouts: WorkoutEntry[];
  error?: string;
};

let date = todayIsoDate();
let zone = deviceTimeZone();
let savedRevision: string | undefined;
const listeners = new Set<() => void>();
const EMPTY: WorkoutEntry[] = [];
let initialized = false;
let activeIdentity: IdentityScope | null = null;
let identityGeneration = 0;
let initializedIdentityKey: string | null = null;
let initializePromise: Promise<boolean> | null = null;
let initializePromiseKey: string | null = null;
let mutationQueue: Promise<unknown> = Promise.resolve();
let snapshot: WorkoutLogSnapshot = {
  workouts: EMPTY,
  persistence: { mode: "unknown", status: "idle", userId: null, date, error: null },
};
const serverSnapshot = snapshot;

function previewCacheKey(day: string) {
  return `${PREVIEW_CACHE_PREFIX}:${day}`;
}

function userCacheKey(userId: string, day: string) {
  return `${USER_CACHE_PREFIX}:${userId}:${day}`;
}

function identityKey(identity: IdentityScope | null) {
  if (!identity) return "unknown";
  return identity.mode === "authenticated"
    ? `authenticated:${identity.userId}`
    : identity.mode;
}

function responseMatchesIdentity(body: WorkoutLogResponse, identity: IdentityScope | null) {
  if (!identity) return true;
  if (identity.mode === "authenticated") {
    return body.signedIn && body.userId === identity.userId;
  }
  return !body.signedIn;
}

function adoptResponseIdentity(body: WorkoutLogResponse) {
  if (activeIdentity) return;
  activeIdentity = body.signedIn && body.userId
    ? { mode: "authenticated", userId: body.userId }
    : { mode: "preview" };
}

function emit(next: WorkoutLogSnapshot) {
  snapshot = next;
  listeners.forEach((listener) => listener());
}

function setWorkouts(
  workouts: WorkoutEntry[],
  persistence: Partial<WorkoutLogPersistence> = {},
) {
  emit({ workouts, persistence: { ...snapshot.persistence, ...persistence } });
}

export function resetWorkoutLogForIdentity(identity: IdentityScope | null, force = false) {
  if (!force && identityKey(activeIdentity) === identityKey(identity)) return;
  activeIdentity = identity;
  savedRevision = undefined;
  identityGeneration += 1;
  initialized = false;
  initializedIdentityKey = null;
  initializePromise = null;
  initializePromiseKey = null;
  mutationQueue = Promise.resolve();
  setWorkouts([], {
    mode: "unknown",
    status: "idle",
    userId: identity?.mode === "authenticated" ? identity.userId : null,
    date,
    error: null,
  });
}

function readCache(key: string): WorkoutEntry[] | null {
  if (typeof window === "undefined") return null;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(key) ?? "null") as
      | WorkoutEntry[]
      | { workouts?: WorkoutEntry[] }
      | null;
    if (Array.isArray(parsed)) return parsed;
    return parsed && Array.isArray(parsed.workouts) ? parsed.workouts : null;
  } catch {
    return null;
  }
}

function writeCache(key: string, workouts: WorkoutEntry[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify({ date, workouts }));
  } catch {
    // The authenticated server remains authoritative; cache failure is non-fatal.
  }
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Workout persistence failed.";
}

async function readResponse(response: Response): Promise<WorkoutLogResponse> {
  const body = (await response.json().catch(() => ({}))) as Partial<WorkoutLogResponse>;
  if (!response.ok) {
    throw new Error(body.error || `Workout persistence failed (${response.status}).`);
  }
  if (!Array.isArray(body.workouts)) throw new Error("Workout log response was incomplete.");
  return body as WorkoutLogResponse;
}

export async function initializeWorkoutLog(refresh = false): Promise<boolean> {
  const nextDate = todayIsoDate();
  const nextZone = deviceTimeZone();
  if (date !== nextDate || zone !== nextZone) {
    date = nextDate;
    zone = nextZone;
    resetWorkoutLogForIdentity(activeIdentity, true);
  }
  const requestKey = identityKey(activeIdentity);
  if (!refresh && initialized && initializedIdentityKey === requestKey) return true;
  if (initializePromise && initializePromiseKey === requestKey) {
    if (!refresh) return initializePromise;
    const generation = identityGeneration;
    await initializePromise;
    if (generation !== identityGeneration) return false;
  }
  setWorkouts(snapshot.workouts, { status: "loading", error: null });
  const requestGeneration = identityGeneration;
  const requestIdentity = activeIdentity;
  const request = (async () => {
    try {
      const body = await readResponse(await fetch(
        `/api/workout-log?date=${encodeURIComponent(date)}`,
        { cache: "no-store" },
      ));
      if (requestGeneration !== identityGeneration) return false;
      if (!responseMatchesIdentity(body, requestIdentity)) {
        throw new Error("Workout log response did not match the active account.");
      }
      adoptResponseIdentity(body);
      savedRevision = body.revision;
      if (body.signedIn) {
        if (!body.userId) throw new Error("Authenticated workout response omitted the user.");
        initialized = true;
        initializedIdentityKey = identityKey(activeIdentity);
        writeCache(userCacheKey(body.userId, date), body.workouts);
        setWorkouts(body.workouts, {
          mode: "authenticated",
          status: "saved",
          userId: body.userId,
          error: null,
        });
        return true;
      }

      initialized = true;
      initializedIdentityKey = identityKey(activeIdentity);
      const isPreview = activeIdentity?.mode !== "anonymous";
      const signedOutWorkouts = isPreview
        ? readCache(previewCacheKey(date)) ?? readCache(LEGACY_STORAGE_KEY) ?? EMPTY
        : EMPTY;
      if (isPreview) writeCache(previewCacheKey(date), signedOutWorkouts);
      setWorkouts(signedOutWorkouts, {
        mode: isPreview ? "preview" : "anonymous",
        status: "saved",
        userId: null,
        error: null,
      });
      return true;
    } catch (error) {
      if (requestGeneration !== identityGeneration) return false;
      setWorkouts(snapshot.workouts, {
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

function enqueue<T>(operation: () => Promise<MutationResult<T>>): Promise<MutationResult<T>> {
  const result = mutationQueue.then(operation, operation);
  mutationQueue = result.then(() => undefined, () => undefined);
  return result;
}

function jsonRequest(method: "POST" | "DELETE", body: unknown) {
  return fetch("/api/workout-log", {
    method,
    headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID(),
      ...(savedRevision ? { "x-fuelwell-revision": savedRevision } : {}), [EXPECTED_OWNER_HEADER]: snapshot.persistence.userId ?? "signed-out" },
    body: JSON.stringify(body),
  });
}

async function mutate<T>(
  optimistic: (current: WorkoutEntry[]) => WorkoutEntry[],
  request: () => Promise<Response>,
  value: T,
): Promise<MutationResult<T>> {
  const queuedGeneration = identityGeneration;
  return enqueue(async () => {
    if (queuedGeneration !== identityGeneration) {
      return { ok: false, error: "The active account changed before the workout was saved." };
    }
    if (!(await initializeWorkoutLog())) {
      return { ok: false, error: snapshot.persistence.error || "Workout log did not initialize." };
    }
    if (queuedGeneration !== identityGeneration) {
      return { ok: false, error: "The active account changed before the workout was saved." };
    }
    const operationGeneration = queuedGeneration;
    const operationUserId = snapshot.persistence.userId;
    const before = snapshot.workouts;
    const optimisticWorkouts = optimistic(before);
    setWorkouts(optimisticWorkouts, { status: "saving", error: null });

    if (snapshot.persistence.mode === "preview") {
      writeCache(previewCacheKey(date), optimisticWorkouts);
      setWorkouts(optimisticWorkouts, { status: "saved", error: null });
      return { ok: true, value };
    }
    if (snapshot.persistence.mode !== "authenticated" || !snapshot.persistence.userId) {
      const message = "Authentication state is unknown; workout was not persisted.";
      setWorkouts(before, { status: "error", error: message });
      return { ok: false, error: message };
    }

    try {
      const body = await readResponse(await request());
      if (operationGeneration !== identityGeneration) {
        return { ok: false, error: "The active account changed before the workout was saved." };
      }
      if (!body.signedIn || body.userId !== operationUserId) {
        throw new Error("Authenticated workout response did not match the current user.");
      }
      savedRevision = body.revision;
      writeCache(userCacheKey(body.userId, date), body.workouts);
      setWorkouts(body.workouts, { status: "saved", error: null });
      return { ok: true, value };
    } catch (error) {
      const message = errorText(error);
      if (operationGeneration !== identityGeneration) {
        return { ok: false, error: "The active account changed before the workout was saved." };
      }
      setWorkouts(before, { status: "error", error: message });
      return { ok: false, error: message };
    }
  });
}

export function addWorkout(entry: WorkoutEntry): Promise<MutationResult<WorkoutEntry>> {
  return mutate(
    (current) => [...current.filter((workout) => workout.id !== entry.id), entry],
    () => jsonRequest("POST", { date, workout: entry }),
    entry,
  );
}

export function removeWorkout(workoutId: string): Promise<MutationResult<void>> {
  return mutate(
    (current) => current.filter((workout) => workout.id !== workoutId),
    () => jsonRequest("DELETE", { date, workoutId }),
    undefined,
  );
}

export function updateWorkout(
  workoutId: string,
  patch: Partial<WorkoutEntry>,
): Promise<MutationResult<WorkoutEntry | null>> {
  const existing = snapshot.workouts.find((workout) => workout.id === workoutId);
  if (!existing) return Promise.resolve({ ok: true, value: null });
  const updated: WorkoutEntry = {
    ...existing,
    ...patch,
    id: workoutId,
    source:
      existing.source === "manual_activity"
        ? "manual_activity"
        : patch.source ?? "manual_edit",
  };
  return mutate(
    (current) => current.map((workout) => workout.id === workoutId ? updated : workout),
    () => jsonRequest("POST", { date, workout: updated }),
    updated,
  );
}

export function getWorkoutLogSnapshot() {
  return snapshot;
}

export function useWorkoutLog() {
  useEffect(() => {
    void initializeWorkoutLog();
    return observeCalendarDay(() => { void initializeWorkoutLog(); });
  }, []);
  const current = useSyncExternalStore(subscribe, () => snapshot, () => serverSnapshot);
  return {
    workouts: current.workouts,
    persistence: current.persistence,
    addWorkout,
    removeWorkout,
    updateWorkout,
  };
}

/**
 * Reads whole days for the week strip and Do it again (MOV-04, MOV-11).
 * Signed in: the server, or this device's copy of a day the request fails.
 * Preview: this device's copy. Signed out: nothing. Today is the live log.
 */
export async function readWorkoutLogDays(days: readonly string[]): Promise<Record<string, WorkoutEntry[]>> {
  await initializeWorkoutLog();
  const { mode, userId } = snapshot.persistence;
  const rows = await Promise.all(
    days.map(async (day): Promise<[string, WorkoutEntry[]]> => {
      if (day === date) return [day, snapshot.workouts];
      if (mode === "preview") return [day, readCache(previewCacheKey(day)) ?? EMPTY];
      if (mode !== "authenticated" || !userId) return [day, EMPTY];
      try {
        const body = await readResponse(
          await fetch(`/api/workout-log?date=${encodeURIComponent(day)}`, { cache: "no-store" }),
        );
        return [day, body.signedIn && body.userId === userId ? body.workouts : EMPTY];
      } catch {
        return [day, readCache(userCacheKey(userId, day)) ?? EMPTY];
      }
    }),
  );
  return Object.fromEntries(rows);
}
