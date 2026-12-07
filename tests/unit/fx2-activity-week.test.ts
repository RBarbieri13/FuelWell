import { afterEach, describe, expect, it, vi } from "vitest";
import type { WorkoutEntry } from "@/lib/coach/types";
import { todayIsoDate } from "@/lib/fuelwell-data";
import {
  buildActivityLog,
  calculateFitnessTotals,
  dayActivityInputs,
  dayWorkoutSummary,
} from "@/components/daily-detail/activity-log";
import { resolveActivitySource, type ActivitySource } from "@/components/daily-detail/activity-source";
import { activityWeek, weekDates, weekDaySpokenLabel, weekStrip } from "@/lib/workout-history";

const today = todayIsoDate();
const walk = (id: string, minutes: number, day = today): WorkoutEntry => ({
  id,
  name: "Walking",
  category: "Cardio",
  durationMin: minutes,
  calories: 100,
  loggedAt: `${day}T09:00:00.000Z`,
  source: "manual_activity",
});

const todayMinutes = (source: ActivitySource) => calculateFitnessTotals(buildActivityLog(source)).minutes;
const todayBar = (days: Record<string, WorkoutEntry[]>, source: ActivitySource) =>
  activityWeek(today, days, source.includeSamples, todayMinutes(source)).find((day) => day.isToday);

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetModules();
});

describe("re-audit B4: Today, Movement and Workouts count today from one activity source", () => {
  it("the default sample user's 24 min sample walk is today's bar, as Today's Workout line says", () => {
    const source = resolveActivitySource({
      preview: true,
      owner: null,
      persistence: { mode: "preview", userId: null },
      workouts: [],
    });
    expect(dayWorkoutSummary(source)?.text).toBe("Morning walk · 24 min");
    expect(todayBar({ [today]: [] }, source)?.minutes).toBe(24);
    expect(todayBar({ [today]: [] }, source)?.minutes).toBe(dayActivityInputs(source).minutes);
  });

  it("a new preview user's logged walk shows on all three, with no sample minutes", () => {
    const logged = walk("w-new", 30);
    const source = resolveActivitySource({
      preview: true,
      owner: null,
      persistence: { mode: "preview", userId: null },
      workouts: [logged],
      newPreviewUser: true,
    });
    expect(dayWorkoutSummary(source)).toEqual({ text: "Walking · 30 min", sample: false });
    expect(todayBar({ [today]: [logged] }, source)?.minutes).toBe(30);
    expect(dayActivityInputs(source).minutes).toBe(30);
    const pastDays = activityWeek(today, {}, source.includeSamples, todayMinutes(source)).filter((day) => !day.isToday);
    expect(pastDays.every((day) => day.minutes === 0)).toBe(true);
  });

  it("a signed-in member's today bar never counts rows loaded for another account", () => {
    const stale = walk("w-other", 45);
    const source = resolveActivitySource({
      preview: false,
      owner: "user-a",
      persistence: { mode: "authenticated", userId: "user-b" },
      workouts: [stale],
    });
    expect(todayBar({ [today]: [stale] }, source)?.minutes).toBe(0);
  });
});

class MemoryStorage {
  private values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
  clear() { this.values.clear(); }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  get length() { return this.values.size; }
}

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

describe("re-audit B4: a signed-in member's week reads their own workout log", () => {
  it("past days come from the member's own server rows and today from the owner-checked log", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-10T12:00:00"));
    const { todayIsoDate: thursday } = await import("@/lib/fuelwell-data");
    const today = thursday();
    vi.stubGlobal("window", { localStorage: new MemoryStorage() });
    const past = weekDates(today).filter((day) => day < today);
    expect(past.length).toBe(3);
    const [ownDay, foreignDay] = past;
    const todayWalk = walk("w-today", 20, today);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const day = new URL(url, "http://local").searchParams.get("date");
        if (!day || day === today) return json({ signedIn: true, userId: "user-a", date: today, workouts: [todayWalk] });
        if (day === ownDay) return json({ signedIn: true, userId: "user-a", date: day, workouts: [walk("w-own", 35, day)] });
        if (day === foreignDay) return json({ signedIn: true, userId: "user-b", date: day, workouts: [walk("w-b", 50, day)] });
        return json({ signedIn: true, userId: "user-a", date: day, workouts: [] });
      }),
    );
    const store = await import("@/lib/use-workout-log");
    await store.initializeWorkoutLog();
    const snapshot = store.getWorkoutLogSnapshot();
    expect(snapshot.persistence).toMatchObject({ mode: "authenticated", userId: "user-a" });

    const days = { ...(await store.readWorkoutLogDays(past)), [today]: snapshot.workouts };
    const source = resolveActivitySource({
      preview: false,
      owner: "user-a",
      persistence: snapshot.persistence,
      workouts: snapshot.workouts,
    });
    const week = activityWeek(today, days, source.includeSamples, todayMinutes(source));
    const minutesOn = (day: string) => week.find((entry) => entry.date === day)?.minutes;
    expect(minutesOn(today)).toBe(20);
    expect(minutesOn(ownDay)).toBe(35);
    expect(minutesOn(foreignDay)).toBe(0);
    expect(source.includeSamples).toBe(false);
  });
});

describe("re-audit B22: week bars read as full words", () => {
  it("names the weekday and spells out minutes", () => {
    const strip = weekStrip("2026-12-07", { "2026-12-07": [walk("w1", 24, "2026-12-07")], "2026-12-08": [walk("w2", 1, "2026-12-08")] });
    expect(strip.map(weekDaySpokenLabel)).toEqual([
      "Today, Monday, 24 minutes",
      "Tuesday, 1 minute",
      "Wednesday, 0 minutes",
      "Thursday, 0 minutes",
      "Friday, 0 minutes",
      "Saturday, 0 minutes",
      "Sunday, 0 minutes",
    ]);
  });
});
