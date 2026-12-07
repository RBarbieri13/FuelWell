// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

globalThis.fetch = vi.fn(async () =>
  new Response(JSON.stringify({ signedIn: false, meals: [] }), { status: 200, headers: { "content-type": "application/json" } }),
) as typeof fetch;

const dayLog = await import("@/lib/use-day-log");
const { SAMPLE_MEALS, todayIsoDate } = await import("@/lib/fuelwell-data");
const { formatClockTime } = await import("@/lib/calendar-day");

const at = (day: string, time: string) => new Date(`${day}T${time}:00`);
const clock = (iso: string) => formatClockTime(iso);

afterEach(() => {
  vi.useRealTimers();
  window.localStorage.clear();
});

describe("re-audit B10: sample meal times", () => {
  it("keep their fixed time once it has passed", () => {
    const now = at("2026-12-07", "14:00");
    expect(clock(dayLog.sampleMealTime("2026-12-07", "breakfast", now))).toBe("8:00 AM");
    expect(clock(dayLog.sampleMealTime("2026-12-07", "lunch", now))).toBe("12:30 PM");
  });

  it("move a time still ahead back a whole number of hours, into the past", () => {
    const now = at("2026-12-07", "09:52");
    const lunch = new Date(dayLog.sampleMealTime("2026-12-07", "lunch", now));
    expect(clock(lunch.toISOString())).toBe("9:30 AM");
    expect(lunch.getTime()).toBeLessThanOrEqual(now.getTime());
    expect((at("2026-12-07", "12:30").getTime() - lunch.getTime()) % (60 * 60 * 1000)).toBe(0);
    expect(clock(dayLog.sampleMealTime("2026-12-07", "breakfast", now))).toBe("8:00 AM");
  });

  it("never fall before the start of their day", () => {
    const now = at("2026-12-07", "00:10");
    for (const meal of dayLog.sampleMealsFor("2026-12-07", now)) {
      const logged = new Date(meal.loggedAt);
      expect(logged.getTime()).toBeLessThanOrEqual(now.getTime());
      expect(logged.getDate()).toBe(7);
    }
  });

  it("are the same on every call within the hour, so a later load shows the first load's time", () => {
    const first = dayLog.sampleMealsFor("2026-12-07", at("2026-12-07", "09:52")).map((meal) => meal.loggedAt);
    const later = dayLog.sampleMealsFor("2026-12-07", at("2026-12-07", "10:05")).map((meal) => meal.loggedAt);
    expect(later).toEqual(first);
  });

  it("the server's sample meals, stamped with the server's load time, hydrate to the device seed's times", async () => {
    const serverMeals = SAMPLE_MEALS.map((meal) => ({ ...meal, loggedAt: new Date(Date.now() + 5 * 60 * 1000).toISOString() }));
    dayLog.resetDayLogForIdentity({ mode: "preview" }, true);
    dayLog.hydrateDayLog(serverMeals);
    await dayLog.initializeDayLog();
    const meals = dayLog.getDayLogSnapshot().meals;
    expect(meals.length).toBe(SAMPLE_MEALS.length);
    const today = todayIsoDate();
    for (const meal of meals) {
      expect(meal.loggedAt).toBe(dayLog.sampleMealTime(today, meal.mealType));
      expect(new Date(meal.loggedAt).getTime()).toBeLessThanOrEqual(Date.now());
    }
  });

  it("a later load hours on, with the server seed, keeps the times the first load stored", async () => {
    const today = todayIsoDate();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(at(today, "09:50"));
    dayLog.resetDayLogForIdentity({ mode: "preview" }, true);
    await dayLog.initializeDayLog();
    const first = dayLog.getDayLogSnapshot().meals.map((meal) => [meal.id, meal.loggedAt]);
    expect(first.length).toBe(SAMPLE_MEALS.length);

    vi.setSystemTime(at(today, "11:50"));
    dayLog.resetDayLogForIdentity({ mode: "preview" }, true);
    dayLog.hydrateDayLog(SAMPLE_MEALS.map((meal) => ({ ...meal, loggedAt: new Date().toISOString() })));
    expect(dayLog.getDayLogSnapshot().meals.map((meal) => [meal.id, meal.loggedAt])).toEqual(first);
    await dayLog.initializeDayLog();
    expect(dayLog.getDayLogSnapshot().meals.map((meal) => [meal.id, meal.loggedAt])).toEqual(first);
  });
});
