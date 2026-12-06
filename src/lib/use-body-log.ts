"use client";

import { deviceTimeZone, observeCalendarDay } from "@/lib/calendar-day";

import { EXPECTED_OWNER_HEADER } from "@/lib/request-owner";

import { useEffect, useSyncExternalStore } from "react";
import type { BodyLogEntry } from "@/lib/coach/types";
import { todayIsoDate } from "@/lib/fuelwell-data";
import type { IdentityScope, MutationResult } from "@/lib/use-day-log";

const LEGACY_STORAGE_KEY = "fuelwell-body-log-v1";
const PREVIEW_CACHE_PREFIX = "fuelwell-body-log-preview-v2";
const USER_CACHE_PREFIX = "fuelwell-body-log-user-v2";

type BodyLogMode = "unknown" | "preview" | "authenticated" | "anonymous";
type PersistenceStatus = "idle" | "loading" | "saving" | "saved" | "error";

export type BodyLogPersistence = {
  mode: BodyLogMode;
  status: PersistenceStatus;
  userId: string | null;
  date: string;
  error: string | null;
};

type BodyLogSnapshot = {
  entries: BodyLogEntry[];
  persistence: BodyLogPersistence;
};

type BodyLogResponse = {
  signedIn: boolean;
  userId?: string;
  entries: BodyLogEntry[];
  error?: string;
};

let date = todayIsoDate();
let zone = deviceTimeZone();
const listeners = new Set<() => void>();
const EMPTY: BodyLogEntry[] = [];
let initialized = false;
let activeIdentity: IdentityScope | null = null;
let identityGeneration = 0;
let initializedIdentityKey: string | null = null;
let initializePromise: Promise<boolean> | null = null;
let initializePromiseKey: string | null = null;
let mutationQueue: Promise<unknown> = Promise.resolve();
let snapshot: BodyLogSnapshot = {
  entries: EMPTY,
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

function responseMatchesIdentity(body: BodyLogResponse, identity: IdentityScope | null) {
  if (!identity) return true;
  if (identity.mode === "authenticated") {
    return body.signedIn && body.userId === identity.userId;
  }
  return !body.signedIn;
}

function adoptResponseIdentity(body: BodyLogResponse) {
  if (activeIdentity) return;
  activeIdentity = body.signedIn && body.userId
    ? { mode: "authenticated", userId: body.userId }
    : { mode: "preview" };
}

function emit(next: BodyLogSnapshot) {
  snapshot = next;
  listeners.forEach((listener) => listener());
}

function setEntries(entries: BodyLogEntry[], persistence: Partial<BodyLogPersistence> = {}) {
  emit({ entries, persistence: { ...snapshot.persistence, ...persistence } });
}

export function resetBodyLogForIdentity(identity: IdentityScope | null, force = false) {
  if (!force && identityKey(activeIdentity) === identityKey(identity)) return;
  activeIdentity = identity;
  identityGeneration += 1;
  initialized = false;
  initializedIdentityKey = null;
  initializePromise = null;
  initializePromiseKey = null;
  mutationQueue = Promise.resolve();
  setEntries([], {
    mode: "unknown",
    status: "idle",
    userId: identity?.mode === "authenticated" ? identity.userId : null,
    date,
    error: null,
  });
}

function readCache(key: string): BodyLogEntry[] | null {
  if (typeof window === "undefined") return null;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(key) ?? "null") as
      | BodyLogEntry[]
      | { entries?: BodyLogEntry[] }
      | null;
    if (Array.isArray(parsed)) return parsed;
    return parsed && Array.isArray(parsed.entries) ? parsed.entries : null;
  } catch {
    return null;
  }
}

/**
 * The preview cache is keyed by day, but the entries are the whole history. A new day used to
 * start from nothing, so every sample weigh-in vanished overnight; carry the latest day forward.
 */
export function latestPreviewEntries(storage: Pick<Storage, "length" | "key" | "getItem">, today: string) {
  let latestDay = "";
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (!key?.startsWith(`${PREVIEW_CACHE_PREFIX}:`)) continue;
    const day = key.slice(PREVIEW_CACHE_PREFIX.length + 1);
    if (day < today && day > latestDay) latestDay = day;
  }
  if (!latestDay) return null;
  try {
    const parsed = JSON.parse(storage.getItem(previewCacheKey(latestDay)) ?? "null") as
      | BodyLogEntry[]
      | { entries?: BodyLogEntry[] }
      | null;
    if (Array.isArray(parsed)) return parsed;
    return parsed && Array.isArray(parsed.entries) ? parsed.entries : null;
  } catch {
    return null;
  }
}

function readCarriedPreview(): BodyLogEntry[] | null {
  if (typeof window === "undefined") return null;
  try {
    return latestPreviewEntries(window.localStorage, date);
  } catch {
    return null;
  }
}

function writeCache(key: string, entries: BodyLogEntry[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify({ date, entries }));
  } catch {
    // The authenticated server remains authoritative; cache failure is non-fatal.
  }
}

function mergeEntry(entries: BodyLogEntry[], entry: BodyLogEntry) {
  const existing = entries.find((candidate) => candidate.date === entry.date);
  const merged = existing ? { ...existing, ...entry, date: entry.date } : entry;
  return [...entries.filter((candidate) => candidate.date !== entry.date), merged]
    .sort((a, b) => a.date.localeCompare(b.date));
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Body log persistence failed.";
}

async function readResponse(response: Response): Promise<BodyLogResponse> {
  const body = (await response.json().catch(() => ({}))) as Partial<BodyLogResponse>;
  if (!response.ok) {
    throw new Error(body.error || `Body log persistence failed (${response.status}).`);
  }
  if (!Array.isArray(body.entries)) throw new Error("Body log response was incomplete.");
  return body as BodyLogResponse;
}

export async function initializeBodyLog(refresh = false): Promise<boolean> {
  const nextDate = todayIsoDate();
  const nextZone = deviceTimeZone();
  if (date !== nextDate || zone !== nextZone) {
    date = nextDate;
    zone = nextZone;
    resetBodyLogForIdentity(activeIdentity, true);
  }
  const requestKey = identityKey(activeIdentity);
  if (!refresh && initialized && initializedIdentityKey === requestKey) return true;
  if (initializePromise && initializePromiseKey === requestKey) {
    if (!refresh) return initializePromise;
    const generation = identityGeneration;
    await initializePromise;
    if (generation !== identityGeneration) return false;
  }
  setEntries(snapshot.entries, { status: "loading", error: null });
  const requestGeneration = identityGeneration;
  const requestIdentity = activeIdentity;
  const request = (async () => {
    try {
      const body = await readResponse(await fetch("/api/body-log", { cache: "no-store" }));
      if (requestGeneration !== identityGeneration) return false;
      if (!responseMatchesIdentity(body, requestIdentity)) {
        throw new Error("Body log response did not match the active account.");
      }
      adoptResponseIdentity(body);
      if (body.signedIn) {
        if (!body.userId) throw new Error("Authenticated body log response omitted the user.");
        initialized = true;
        initializedIdentityKey = identityKey(activeIdentity);
        writeCache(userCacheKey(body.userId, date), body.entries);
        setEntries(body.entries, {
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
      const signedOutEntries = isPreview
        ? readCache(previewCacheKey(date)) ?? readCarriedPreview() ?? readCache(LEGACY_STORAGE_KEY) ?? EMPTY
        : EMPTY;
      if (isPreview) writeCache(previewCacheKey(date), signedOutEntries);
      setEntries(signedOutEntries, {
        mode: isPreview ? "preview" : "anonymous",
        status: "saved",
        userId: null,
        error: null,
      });
      return true;
    } catch (error) {
      if (requestGeneration !== identityGeneration) return false;
      setEntries(snapshot.entries, {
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

export function addBodyLogEntry(entry: BodyLogEntry): Promise<MutationResult<BodyLogEntry>> {
  const idempotencyKey = crypto.randomUUID();
  const queuedGeneration = identityGeneration;
  return enqueue(async () => {
    if (queuedGeneration !== identityGeneration) {
      return { ok: false, error: "The active account changed before the body log was saved." };
    }
    if (!(await initializeBodyLog())) {
      return { ok: false, error: snapshot.persistence.error || "Body log did not initialize." };
    }
    if (queuedGeneration !== identityGeneration) {
      return { ok: false, error: "The active account changed before the body log was saved." };
    }
    const operationGeneration = queuedGeneration;
    const operationUserId = snapshot.persistence.userId;
    const before = snapshot.entries;
    const optimisticEntries = mergeEntry(before, entry);
    setEntries(optimisticEntries, { status: "saving", error: null });

    if (snapshot.persistence.mode === "preview") {
      writeCache(previewCacheKey(date), optimisticEntries);
      setEntries(optimisticEntries, { status: "saved", error: null });
      return { ok: true, value: entry };
    }
    if (snapshot.persistence.mode !== "authenticated" || !snapshot.persistence.userId) {
      const message = "Authentication state is unknown; body log was not persisted.";
      setEntries(before, { status: "error", error: message });
      return { ok: false, error: message };
    }

    try {
      const body = await readResponse(await fetch("/api/body-log", {
        method: "POST",
        headers: { "content-type": "application/json", [EXPECTED_OWNER_HEADER]: snapshot.persistence.userId ?? "signed-out" },
        body: JSON.stringify({ idempotencyKey, entry }),
      }));
      if (operationGeneration !== identityGeneration) {
        return { ok: false, error: "The active account changed before the body log was saved." };
      }
      if (!body.signedIn || body.userId !== operationUserId) {
        throw new Error("Authenticated body log response did not match the current user.");
      }
      writeCache(userCacheKey(body.userId, date), body.entries);
      setEntries(body.entries, { status: "saved", error: null });
      return { ok: true, value: entry };
    } catch (error) {
      const message = errorText(error);
      if (operationGeneration !== identityGeneration) {
        return { ok: false, error: "The active account changed before the body log was saved." };
      }
      setEntries(before, { status: "error", error: message });
      return { ok: false, error: message };
    }
  });
}

/**
 * Takes the weight off one day, leaving any mood or water on it. Used by Undo
 * after a weigh-in on a day that had no weight before.
 */
export function clearBodyLogWeight(day: string): Promise<MutationResult<void>> {
  const queuedGeneration = identityGeneration;
  return enqueue(async () => {
    if (queuedGeneration !== identityGeneration || !(await initializeBodyLog())) {
      return { ok: false, error: snapshot.persistence.error || "Body log did not initialize." };
    }
    const before = snapshot.entries;
    const optimistic = before.flatMap((entry) => {
      if (entry.date !== day) return [entry];
      const rest = { ...entry };
      delete rest.weightKg;
      return rest.mood === undefined && rest.waterMl === undefined ? [] : [rest];
    });
    if (snapshot.persistence.mode === "preview") {
      writeCache(previewCacheKey(date), optimistic);
      setEntries(optimistic, { status: "saved", error: null });
      return { ok: true, value: undefined };
    }
    if (snapshot.persistence.mode !== "authenticated" || !snapshot.persistence.userId) {
      return { ok: false, error: "Authentication state is unknown; body log was not changed." };
    }
    const operationUserId = snapshot.persistence.userId;
    setEntries(optimistic, { status: "saving", error: null });
    try {
      const body = await readResponse(await fetch("/api/body-log", {
        method: "DELETE",
        headers: { "content-type": "application/json", [EXPECTED_OWNER_HEADER]: operationUserId },
        body: JSON.stringify({ date: day, field: "weightKg" }),
      }));
      if (queuedGeneration !== identityGeneration) {
        return { ok: false, error: "The active account changed before the body log was saved." };
      }
      if (!body.signedIn || body.userId !== operationUserId) {
        throw new Error("Authenticated body log response did not match the current user.");
      }
      writeCache(userCacheKey(body.userId, date), body.entries);
      setEntries(body.entries, { status: "saved", error: null });
      return { ok: true, value: undefined };
    } catch (error) {
      const message = errorText(error);
      setEntries(before, { status: "error", error: message });
      return { ok: false, error: message };
    }
  });
}

export function getBodyLogSnapshot() {
  return snapshot;
}

export function useBodyLog() {
  useEffect(() => {
    void initializeBodyLog();
    return observeCalendarDay(() => { void initializeBodyLog(); });
  }, []);
  const current = useSyncExternalStore(subscribe, () => snapshot, () => serverSnapshot);
  return {
    entries: current.entries,
    addBodyLogEntry,
    persistence: current.persistence,
  };
}
