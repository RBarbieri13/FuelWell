"use client";

import { useSyncExternalStore } from "react";
import { todayIsoDate } from "@/lib/fuelwell-data";
import type { RecoveryEntry } from "@/lib/recovery";

/**
 * Sleep and soreness check-ins (DECISIONS call 10: device storage). Keyed by
 * the session scope ("preview" or the signed-in user id) and the day, so one
 * account never reads another's check-in on a shared device. Not synced to
 * the server: a check-in made on the phone stays on the phone.
 */
const PREFIX = "fuelwell-recovery-v1";
const listeners = new Set<() => void>();
const cache = new Map<string, RecoveryEntry | null>();

export function recoveryStorageKey(scope: string, day: string) {
  return `${PREFIX}:${scope}:${day}`;
}

function read(key: string): RecoveryEntry | null {
  if (cache.has(key)) return cache.get(key) ?? null;
  let value: RecoveryEntry | null = null;
  if (typeof window !== "undefined") {
    try {
      const parsed = JSON.parse(window.localStorage.getItem(key) ?? "null") as RecoveryEntry | null;
      value = parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      value = null;
    }
  }
  cache.set(key, value);
  return value;
}

export function readRecoveryEntry(scope: string, day = todayIsoDate()) {
  return read(recoveryStorageKey(scope, day));
}

export function saveRecoveryEntry(scope: string, patch: RecoveryEntry, day = todayIsoDate()) {
  const key = recoveryStorageKey(scope, day);
  const current = read(key) ?? {};
  const next: RecoveryEntry = {
    ...current,
    ...patch,
    ...(patch.soreness ? { soreness: { ...current.soreness, ...patch.soreness } } : {}),
  };
  cache.set(key, next);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Kept in memory for this visit when the store is full or blocked.
    }
  }
  listeners.forEach((listener) => listener());
  return next;
}

/** Restores an earlier check-in exactly, for Undo. */
export function restoreRecoveryEntry(scope: string, entry: RecoveryEntry | null, day = todayIsoDate()) {
  const key = recoveryStorageKey(scope, day);
  cache.set(key, entry);
  if (typeof window !== "undefined") {
    try {
      if (entry) window.localStorage.setItem(key, JSON.stringify(entry));
      else window.localStorage.removeItem(key);
    } catch {
      // See saveRecoveryEntry.
    }
  }
  listeners.forEach((listener) => listener());
}

/** Drops remembered check-ins whose key matches, for account deletion. */
export function forgetRecoveryEntries(matches: (key: string) => boolean) {
  for (const key of [...cache.keys()]) {
    if (matches(key)) cache.delete(key);
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key?.startsWith(PREFIX)) {
      cache.delete(event.key);
      listener();
    }
  };
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

/** Null while the scope is unknown (signed-in owner not yet resolved) and on the server. */
export function useRecoveryEntry(scope: string | null, day = todayIsoDate()) {
  return useSyncExternalStore(
    subscribe,
    () => (scope ? read(recoveryStorageKey(scope, day)) : null),
    () => null,
  );
}
