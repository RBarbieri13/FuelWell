"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Small JSON values kept on this device (DECISIONS call 10): workout kit
 * checks and move swaps. Callers put the account scope in the key.
 */
const listeners = new Set<() => void>();
const cache = new Map<string, string | null>();

function raw(key: string) {
  if (!cache.has(key)) {
    let value: string | null = null;
    try {
      value = typeof window === "undefined" ? null : window.localStorage.getItem(key);
    } catch {
      value = null;
    }
    cache.set(key, value);
  }
  return cache.get(key) ?? null;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function writeDeviceState(key: string, value: unknown) {
  const text = value === undefined ? null : JSON.stringify(value);
  cache.set(key, text);
  try {
    if (text === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, text);
  } catch {
    // Held in memory for this visit when storage is blocked.
  }
  listeners.forEach((listener) => listener());
}

/** Drops remembered values whose key matches, so a later sign-in on this tab reads storage afresh. */
export function forgetDeviceState(matches: (key: string) => boolean) {
  for (const key of [...cache.keys()]) {
    if (matches(key)) cache.delete(key);
  }
  listeners.forEach((listener) => listener());
}

export function readDeviceState<T>(key: string, fallback: T): T {
  const text = raw(key);
  if (text === null) return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

export function useDeviceState<T>(key: string | null, fallback: T): [T, (next: T) => void] {
  const text = useSyncExternalStore(subscribe, () => (key ? raw(key) : null), () => null);
  let value = fallback;
  if (text !== null) {
    try {
      value = JSON.parse(text) as T;
    } catch {
      value = fallback;
    }
  }
  const set = useCallback((next: T) => {
    if (key) writeDeviceState(key, next);
  }, [key]);
  return [value, set];
}

export function deviceScope(preview: boolean, owner: string | null) {
  return preview ? "preview" : owner;
}
