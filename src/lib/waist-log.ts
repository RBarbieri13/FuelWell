"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Waist measurements (TDY-10). New data with no server column: kept on this
 * device per account (DECISIONS call 10 prefers device storage), so it never
 * leaves the phone and one account never sees another's entries.
 */
export type WaistEntry = { date: string; cm: number };

const PREFIX = "fuelwell:waist-log:v1";
const CHANGE_EVENT = "fuelwell:waist-log-change";
const EMPTY = "[]";

export function waistKey(scope: string) {
  return `${PREFIX}:${scope}`;
}

export function parseWaist(raw: string | null): WaistEntry[] {
  if (!raw) return [];
  try {
    const value = JSON.parse(raw) as unknown;
    if (!Array.isArray(value)) return [];
    return value
      .filter(
        (entry): entry is WaistEntry =>
          typeof entry === "object" && entry !== null &&
          typeof (entry as WaistEntry).date === "string" &&
          /^\d{4}-\d{2}-\d{2}$/.test((entry as WaistEntry).date) &&
          Number.isFinite((entry as WaistEntry).cm) && (entry as WaistEntry).cm >= 30 && (entry as WaistEntry).cm <= 250
      )
      .sort((a, b) => a.date.localeCompare(b.date));
  } catch {
    return [];
  }
}

/** One entry per day; a second save that day replaces the first. */
export function withWaistEntry(entries: WaistEntry[], entry: WaistEntry) {
  return [...entries.filter((candidate) => candidate.date !== entry.date), entry].sort((a, b) => a.date.localeCompare(b.date));
}

function read(scope: string | null) {
  if (!scope || typeof window === "undefined") return EMPTY;
  try {
    return window.localStorage.getItem(waistKey(scope)) ?? EMPTY;
  } catch {
    return EMPTY;
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

export function useWaistLog(scope: string | null) {
  const raw = useSyncExternalStore(subscribe, () => read(scope), () => EMPTY);
  const entries = parseWaist(raw);
  const save = useCallback(
    (entry: WaistEntry) => {
      if (!scope) return false;
      try {
        window.localStorage.setItem(waistKey(scope), JSON.stringify(withWaistEntry(parseWaist(read(scope)), entry)));
      } catch {
        return false;
      }
      window.dispatchEvent(new Event(CHANGE_EVENT));
      return true;
    },
    [scope]
  );
  /** Puts back an earlier list, for Undo. */
  const restore = useCallback(
    (previous: WaistEntry[]) => {
      if (!scope) return false;
      try {
        window.localStorage.setItem(waistKey(scope), JSON.stringify(previous));
      } catch {
        return false;
      }
      window.dispatchEvent(new Event(CHANGE_EVENT));
      return true;
    },
    [scope]
  );
  return { entries, save, restore };
}
