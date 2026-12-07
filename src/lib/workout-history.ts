"use client";

import { useEffect, useMemo, useState } from "react";
import type { WorkoutEntry } from "@/lib/coach/types";
import { readWorkoutLogDays, useWorkoutLog } from "@/lib/use-workout-log";
import { workouts, type WorkoutLibraryItem } from "@/lib/workout-library";
import { formatWeekday } from "@/lib/calendar-day";

export const DO_IT_AGAIN_DAYS = 14;

function shiftDate(day: string, delta: number) {
  const value = new Date(`${day}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + delta);
  return value.toISOString().slice(0, 10);
}

export function weekDates(today: string) {
  const weekday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, index) => shiftDate(today, index - weekday));
}

export function recentDates(today: string, count: number) {
  return Array.from({ length: count }, (_, index) => shiftDate(today, index - count + 1));
}

export interface WeekDay {
  date: string;
  label: string;
  minutes: number;
  done: boolean;
  isToday: boolean;
  isFuture: boolean;
}

export function weekStrip(today: string, days: Record<string, WorkoutEntry[]>): WeekDay[] {
  return weekDates(today).map((date) => {
    const minutes = (days[date] ?? []).reduce((sum, entry) => sum + (entry.durationMin || 0), 0);
    return {
      date,
      label: formatWeekday(date, "short"),
      minutes,
      done: minutes > 0,
      isToday: date === today,
      isFuture: date > today,
    };
  });
}

/** Sample week for the default sample user; today's bar is the live log. */
const SAMPLE_WEEK = [42, 28, 0, 55, 25, 34];

/**
 * The one "this week" strip, for the Movement timeline and the Workouts hub alike
 * (cohesion audit #14). The default sample user's empty past days carry the sample week.
 * `todayMinutes` is today's done minutes from the activity source Today reads, so the
 * sample walk and an owner-checked log count the same on all three screens (re-audit B4).
 */
export function activityWeek(
  today: string,
  days: Record<string, WorkoutEntry[]>,
  includeSamples: boolean,
  todayMinutes?: number,
): WeekDay[] {
  const logged = weekStrip(today, days);
  const strip =
    todayMinutes === undefined
      ? logged
      : logged.map((day) => (day.isToday ? { ...day, minutes: todayMinutes, done: todayMinutes > 0 } : day));
  if (!includeSamples) return strip;
  const pastDays = strip.filter((day) => !day.isToday && !day.isFuture);
  return strip.map((day) => {
    const sampleIndex = pastDays.indexOf(day);
    if (sampleIndex < 0 || day.minutes > 0) return day;
    const minutes = SAMPLE_WEEK[sampleIndex % SAMPLE_WEEK.length];
    return { ...day, minutes, done: minutes > 0 };
  });
}

/** Screen reader text for one week bar: "Tuesday, 0 minutes" (re-audit B22). */
export function weekDaySpokenLabel(day: Pick<WeekDay, "date" | "minutes" | "isToday">) {
  const minutes = `${day.minutes} ${day.minutes === 1 ? "minute" : "minutes"}`;
  return `${day.isToday ? "Today, " : ""}${formatWeekday(day.date, "long")}, ${minutes}`;
}

/** "Moved 2 of 5 days so far this week." Counts today as a day so far. */
export function movedSummary(strip: readonly WeekDay[]) {
  const sofar = strip.filter((day) => !day.isFuture);
  const moved = sofar.filter((day) => day.done).length;
  return { moved, sofar: sofar.length };
}

const BY_TITLE = new Map(workouts.map((workout) => [workout.title.toLowerCase(), workout]));

/** A log entry saved from the library carries the workout's unique title. */
export function libraryWorkoutFor(entry: Pick<WorkoutEntry, "name">): WorkoutLibraryItem | undefined {
  return BY_TITLE.get(entry.name.trim().toLowerCase());
}

export interface RepeatCandidate {
  key: string;
  entry: WorkoutEntry;
  workout?: WorkoutLibraryItem;
  lastDate: string;
}

/**
 * Do it again (MOV-11): distinct sessions from the last 14 days, newest
 * first. Library workouts reopen; manual activities log again.
 */
export function repeatCandidates(
  today: string,
  days: Record<string, WorkoutEntry[]>,
  limit = 4,
): RepeatCandidate[] {
  const seen = new Set<string>();
  const out: RepeatCandidate[] = [];
  for (const date of recentDates(today, DO_IT_AGAIN_DAYS).reverse()) {
    const entries = [...(days[date] ?? [])].sort((a, b) => b.loggedAt.localeCompare(a.loggedAt));
    for (const entry of entries) {
      const key = entry.name.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push({ key, entry, workout: libraryWorkoutFor(entry), lastDate: date });
      if (out.length >= limit) return out;
    }
  }
  return out;
}

/**
 * Today's entries live from the workout log, plus earlier days read once
 * per account (the week strip and the last 14 days).
 */
export function useWorkoutHistory(today: string) {
  const { workouts: todayEntries, persistence } = useWorkoutLog();
  const [past, setPast] = useState<{ key: string; days: Record<string, WorkoutEntry[]> } | null>(null);
  const accountKey = `${persistence.mode}:${persistence.userId ?? ""}:${today}`;
  const ready = persistence.mode !== "unknown";

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const dates = Array.from(new Set([...weekDates(today), ...recentDates(today, DO_IT_AGAIN_DAYS)])).filter(
      (date) => date < today,
    );
    void readWorkoutLogDays(dates).then((days) => {
      if (!cancelled) setPast({ key: accountKey, days });
    });
    return () => {
      cancelled = true;
    };
  }, [accountKey, ready, today]);

  const loaded = past?.key === accountKey;
  const days = useMemo(
    () => ({ ...(loaded ? past.days : {}), [today]: todayEntries }),
    [loaded, past, today, todayEntries],
  );
  return { days, loaded, mode: persistence.mode };
}
