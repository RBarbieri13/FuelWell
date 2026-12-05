"use client";

import { useSyncExternalStore } from "react";
import { todayIsoDate } from "@/lib/fuelwell-data";

/**
 * The last day this device sent a Coach message, per account ("preview" or the
 * user id). The first-day guide's Coach step counts a sent message, not a tap
 * on the Ask coach button (lead decision D). Device only, no message content.
 */
const PREFIX = "fuelwell:coach-sent:v1";
const CHANGE_EVENT = "fuelwell:coach-sent-change";

export function coachSentKey(scope: string) {
  return `${PREFIX}:${scope}`;
}

export function noteCoachMessageSent(scope: string, day = todayIsoDate()) {
  if (typeof window === "undefined" || !scope || scope === "signed-out") return;
  try {
    window.localStorage.setItem(coachSentKey(scope), day);
  } catch {
    return;
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function read(scope: string | null) {
  if (!scope || typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(coachSentKey(scope));
  } catch {
    return null;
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

/** The day of the last Coach message sent on this device, or null. */
export function useCoachSentDay(scope: string | null): string | null {
  return useSyncExternalStore(subscribe, () => read(scope), () => null);
}
