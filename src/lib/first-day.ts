"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * The guided first day (TDY-04). One small record per account on this device:
 * the day setup finished and which setup run started it. The meal, weight and
 * Coach steps are read from the real logs (a Coach message sent that day).
 */
export type FirstDayRecord = {
  date: string;
  /** The setup completion that started this first day, so a second setup run starts a new one. */
  startedBy: string;
  /** Legacy: set by a tap on Ask coach. The Coach step now counts a sent message instead. */
  coachAsked: boolean;
};

const PREFIX = "fuelwell:first-day:v1";
const CHANGE_EVENT = "fuelwell:first-day-change";

export function firstDayKey(scope: string) {
  return `${PREFIX}:${scope}`;
}

export function parseFirstDay(raw: string | null): FirstDayRecord | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<FirstDayRecord>;
    if (typeof value.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value.date)) return null;
    return {
      date: value.date,
      startedBy: typeof value.startedBy === "string" ? value.startedBy : "",
      coachAsked: value.coachAsked === true,
    };
  } catch {
    return null;
  }
}

/** A setup run that has not started its first day yet. */
export function needsFirstDayStart(record: FirstDayRecord | null, completion: string | null) {
  return Boolean(completion) && record?.startedBy !== completion;
}

export type FirstDayStep = { id: "meal" | "weight" | "coach"; done: boolean };

export function firstDaySteps(input: { mealCount: number; weighedToday: boolean; coachAsked: boolean }): FirstDayStep[] {
  return [
    { id: "meal", done: input.mealCount > 0 },
    { id: "weight", done: input.weighedToday },
    { id: "coach", done: input.coachAsked },
  ];
}

/** The first step not done yet and its place in the list, so the counter names the step it asks for. */
export function nextFirstDayStep(steps: FirstDayStep[]): { step: FirstDayStep; number: number } | null {
  const index = steps.findIndex((step) => !step.done);
  return index === -1 ? null : { step: steps[index], number: index + 1 };
}

/** The guide shows on the day setup finished until all three steps are done. */
export function firstDayActive(record: FirstDayRecord | null, today: string, steps: FirstDayStep[]) {
  return Boolean(record && record.date === today && steps.some((step) => !step.done));
}

function read(scope: string | null) {
  if (!scope || typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(firstDayKey(scope));
  } catch {
    return null;
  }
}

export function writeFirstDay(scope: string, record: FirstDayRecord) {
  try {
    window.localStorage.setItem(firstDayKey(scope), JSON.stringify(record));
  } catch {
    // Without storage the guide simply does not show; nothing else depends on it.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

export function useFirstDayRecord(scope: string | null) {
  const raw = useSyncExternalStore(subscribe, () => read(scope), () => null);
  const record = parseFirstDay(raw);
  const markCoachAsked = useCallback(() => {
    if (!scope) return;
    const current = parseFirstDay(read(scope));
    if (current) writeFirstDay(scope, { ...current, coachAsked: true });
  }, [scope]);
  return { record, markCoachAsked };
}
