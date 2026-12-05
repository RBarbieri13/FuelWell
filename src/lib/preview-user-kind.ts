"use client";

import { useSyncExternalStore } from "react";

/** Set by preview signup and setup; "new-user" is someone who started from nothing. */
export const PREVIEW_KIND_STORAGE_KEY = "fuelwell:preview-user-kind";

export function readPreviewKind(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(PREVIEW_KIND_STORAGE_KEY);
  } catch {
    return null;
  }
}

/**
 * Lead decision A: a new preview user is never given sample data, on any day
 * or screen. Sample meals, weights and history belong to the default sample user.
 */
export function isNewPreviewUser(): boolean {
  return readPreviewKind() === "new-user";
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

export function useIsNewPreviewUser(): boolean {
  return useSyncExternalStore(subscribe, isNewPreviewUser, () => false);
}
