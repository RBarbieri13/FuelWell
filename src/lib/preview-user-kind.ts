"use client";

import { createContext, createElement, useContext, useSyncExternalStore, type ReactNode } from "react";
import { writePreviewKindCookie } from "@/lib/preview-kind-cookie";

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

// The device value is the source; a device set before the cookie existed, or
// changed in another tab, brings the cookie in line for the next server frame.
if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
  writePreviewKindCookie(readPreviewKind());
  window.addEventListener("storage", () => writePreviewKindCookie(readPreviewKind()));
}

/**
 * Lead decision A: a new preview user is never given sample data, on any day
 * or screen. Sample meals, weights and history belong to the default sample user.
 */
export function isNewPreviewUser(): boolean {
  return readPreviewKind() === "new-user";
}

/**
 * Device copies of seeded preview stores are kept apart per user kind, so a new user on a
 * device that was the sample user first never reads the sample user's seeded copy.
 * Empty for the sample user, so the keys that already exist stay where they are.
 */
export function previewKeySegment(): string {
  return isNewPreviewUser() ? ":new-user" : "";
}

/** The identity key a preview store compares, so a change of user kind loads the store again. */
export function previewIdentityKey(): "preview" | "preview-new" {
  return isNewPreviewUser() ? "preview-new" : "preview";
}

/** What a preview store starts from: the sample for the sample user, `empty` for a new user. */
export function previewSeed<T>(sample: () => T, empty: T): T {
  return isNewPreviewUser() ? empty : sample();
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

/**
 * What the server frame knows from the preview cookie: true only for a new
 * preview user. Hydration reads the same value, so both frames agree.
 */
const ServerNewPreviewUser = createContext(false);

export function PreviewKindServerProvider({ newPreviewUser, children }: { newPreviewUser: boolean; children: ReactNode }) {
  return createElement(ServerNewPreviewUser.Provider, { value: newPreviewUser }, children);
}

/**
 * On the server and during hydration: "new-user" when the preview cookie says
 * so, otherwise null, so first paint never commits to the sample user's data.
 */
export function usePreviewKind(): "new-user" | "sample" | null {
  const serverNewUser = useContext(ServerNewPreviewUser);
  return useSyncExternalStore(
    subscribe,
    () => (isNewPreviewUser() ? "new-user" : "sample"),
    () => (serverNewUser ? "new-user" : null),
  );
}

export function useIsNewPreviewUser(): boolean {
  const serverNewUser = useContext(ServerNewPreviewUser);
  return useSyncExternalStore(subscribe, isNewPreviewUser, () => serverNewUser);
}
