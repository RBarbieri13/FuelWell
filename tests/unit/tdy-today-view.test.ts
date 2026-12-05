import { describe, expect, it } from "vitest";
import { buildWeekRings, firstName, greetingFor, longDateLabel, nextStep, shortDateLabel } from "@/lib/today-view";
import { firstDayActive, firstDaySteps, needsFirstDayStart, parseFirstDay } from "@/lib/first-day";
import { parseWaist, withWaistEntry } from "@/lib/waist-log";
import { latestPreviewEntries } from "@/lib/use-body-log";

const targets = { calories: 2250, protein: 175, carbs: 240, fat: 75 };

describe("TDY-13 greeting", () => {
  it("uses the first name from a full name, one word or an email prefix", () => {
    expect(firstName("Alex Preview")).toBe("Alex");
    expect(firstName("alex")).toBe("Alex");
    expect(firstName("alex.smith_92@example.com")).toBe("Alex");
    expect(firstName("jordan_lee")).toBe("Jordan");
    expect(firstName("   ")).toBe("there");
    expect(firstName("1234")).toBe("there");
  });

  it("labels the date in full and short form", () => {
    expect(longDateLabel("2026-12-05")).toBe("Saturday 5 December");
    expect(longDateLabel("2026-12-05", true)).toBe("Saturday 5 Dec");
    expect(shortDateLabel("2026-12-03")).toBe("Thu 3 Dec");
  });

  it("greets by the hour", () => {
    expect(greetingFor(8)).toBe("Good morning");
    expect(greetingFor(14)).toBe("Good afternoon");
    expect(greetingFor(20)).toBe("Good evening");
    expect(greetingFor(2)).toBe("Good evening");
  });
});

describe("TDY-01 next step sentence", () => {
  const base = { targets, mealCount: 2 };
  it("names the open slot and the protein left", () => {
    const step = nextStep({ ...base, slot: "dinner", totals: { calories: 850, protein: 73, carbs: 88, fat: 25 }, caloriesLeft: 1400, proteinLeft: 102 });
    expect(step.eyebrow).toBe("Next · Dinner");
    expect(step.statement).toBe("Dinner is still open, with 102g of protein left to place.");
  });

  it("says so when the day is past target", () => {
    const step = nextStep({ ...base, slot: "snack", totals: { calories: 2400, protein: 150, carbs: 250, fat: 80 }, caloriesLeft: 0, proteinLeft: 25 });
    expect(step.statement).toBe("You are 150 kcal past target, so keep snack light and protein-forward.");
  });

  it("starts an empty day with what is open", () => {
    const step = nextStep({ targets, mealCount: 0, slot: "breakfast", totals: { calories: 0, protein: 0, carbs: 0, fat: 0 }, caloriesLeft: 2250, proteinLeft: 175 });
    expect(step.statement).toBe("Start with breakfast. 2,250 kcal and 175g of protein are open today.");
  });

  it("switches to calories once protein is covered", () => {
    const step = nextStep({ ...base, slot: "dinner", totals: { calories: 1500, protein: 170, carbs: 100, fat: 40 }, caloriesLeft: 750, proteinLeft: 5 });
    expect(step.statement).toBe("Protein is covered. Dinner has 750 kcal of room.");
  });
});

describe("TDY-07 week rings", () => {
  it("runs Monday to Sunday around today, with past, today and future days", () => {
    const days = buildWeekRings({
      today: "2026-12-05",
      todayCalories: 850,
      todayMealCount: 2,
      targetCalories: 2250,
      pastDay: (_date, back) => ({ calories: back * 500, mealCount: null, sample: true }),
    });
    expect(days.map((day) => day.weekday)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
    expect(days.map((day) => day.dayOfMonth)).toEqual([30, 1, 2, 3, 4, 5, 6]);
    expect(days[5]).toMatchObject({ isToday: true, calories: 850, mealCount: 2, sample: false });
    expect(days[6]).toMatchObject({ isFuture: true, calories: 0 });
    expect(days[0]).toMatchObject({ calories: 2500, progress: 1, sample: true });
    expect(days[3].progress).toBeCloseTo(1000 / 2250);
  });
});

describe("TDY-04 first day", () => {
  it("starts once per setup run", () => {
    expect(needsFirstDayStart(null, "2026-12-05T10:00:00Z")).toBe(true);
    const record = { date: "2026-12-05", startedBy: "2026-12-05T10:00:00Z", coachAsked: false };
    expect(needsFirstDayStart(record, "2026-12-05T10:00:00Z")).toBe(false);
    expect(needsFirstDayStart(record, "2026-12-05T12:00:00Z")).toBe(true);
    expect(needsFirstDayStart(record, null)).toBe(false);
  });

  it("shows on its own day until all three steps are done", () => {
    const record = parseFirstDay(JSON.stringify({ date: "2026-12-05", startedBy: "x", coachAsked: false }));
    const open = firstDaySteps({ mealCount: 0, weighedToday: false, coachAsked: false });
    expect(firstDayActive(record, "2026-12-05", open)).toBe(true);
    expect(firstDayActive(record, "2026-12-06", open)).toBe(false);
    const done = firstDaySteps({ mealCount: 1, weighedToday: true, coachAsked: true });
    expect(firstDayActive(record, "2026-12-05", done)).toBe(false);
    expect(parseFirstDay("not json")).toBeNull();
    expect(parseFirstDay(JSON.stringify({ date: "bad" }))).toBeNull();
  });
});

describe("TDY-10 waist store", () => {
  it("keeps one valid entry per day, sorted", () => {
    const entries = parseWaist(JSON.stringify([{ date: "2026-12-04", cm: 90 }, { date: "bad", cm: 80 }, { date: "2026-12-01", cm: 1000 }]));
    expect(entries).toEqual([{ date: "2026-12-04", cm: 90 }]);
    expect(withWaistEntry(entries, { date: "2026-12-04", cm: 89 })).toEqual([{ date: "2026-12-04", cm: 89 }]);
    expect(withWaistEntry(entries, { date: "2026-12-01", cm: 91 }).map((e) => e.date)).toEqual(["2026-12-01", "2026-12-04"]);
  });
});

describe("sample body log survives a new day", () => {
  it("carries the most recent earlier day's entries forward", () => {
    const data: Record<string, string> = {
      "fuelwell-body-log-preview-v2:2026-12-01": JSON.stringify({ entries: [{ date: "2026-12-01", weightKg: 82 }] }),
      "fuelwell-body-log-preview-v2:2026-12-03": JSON.stringify({ entries: [{ date: "2026-12-01", weightKg: 82 }, { date: "2026-12-03", weightKg: 81.8 }] }),
      "fuelwell-body-log-preview-v2:2026-12-09": JSON.stringify({ entries: [] }),
      other: "x",
    };
    const keys = Object.keys(data);
    const storage = { length: keys.length, key: (i: number) => keys[i] ?? null, getItem: (k: string) => data[k] ?? null };
    expect(latestPreviewEntries(storage, "2026-12-05")).toHaveLength(2);
    expect(latestPreviewEntries(storage, "2026-12-01")).toBeNull();
  });
});
