import { describe, expect, it } from "vitest";
import { buildSampleHistory, chartDayLabel, localIsoDate } from "@/components/progress/sample-history";
import { sampleHistoryTotals } from "@/components/daily-detail/sample-history";
import {
  accountDaysFrom,
  buildRangeDays,
  calendarLevel,
  daysLogged,
  leadingBlanks,
  metricReadout,
  milestones,
  sampleBody,
  sampleWeights,
  weightSummary,
  weightVerdict,
} from "@/lib/progress-view";

const zero = { calories: 0, protein: 0, carbs: 0, fat: 0 };

describe("fault 11: chart day labels come from real dates", () => {
  it("ends the 7-day chart on Today, with the real weekdays before it, whatever the day", () => {
    // 2026-12-05 is a Saturday; the old chart labelled its last bar "Sun".
    expect(buildSampleHistory(7, "2026-12-05").map((day) => day.label)).toEqual([
      "Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Today",
    ]);
    // 2026-12-09 is a Wednesday.
    expect(buildSampleHistory(7, "2026-12-09").map((day) => day.label)).toEqual([
      "Thu", "Fri", "Sat", "Sun", "Mon", "Tue", "Today",
    ]);
    expect(buildSampleHistory(7, "2026-12-09").map((day) => day.date)).toEqual([
      "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09",
    ]);
  });

  it("uses month and day labels on the longer ranges", () => {
    expect(chartDayLabel("2026-11-06", "2026-12-05", 30)).toBe("Nov 6");
    expect(chartDayLabel("2026-12-05", "2026-12-05", 30)).toBe("Today");
  });

  it("reads the local date, not the UTC one", () => {
    expect(localIsoDate(new Date(2026, 11, 5, 23, 30))).toBe("2026-12-05");
    expect(localIsoDate(new Date(2026, 0, 1, 0, 5))).toBe("2026-01-01");
  });

  it("uses the same sample totals as Nutrition for the last 29 days", () => {
    const days = buildSampleHistory(7, "2026-12-05");
    const shared = sampleHistoryTotals(1)!;
    expect(days[5]).toMatchObject({ protein: shared.protein, carbs: shared.carbs, fat: shared.fat, calories: shared.calories });
  });
});

describe("TDY-11 range days", () => {
  it("puts today's logged total on the last bar, not a 4/4/9 estimate", () => {
    const days = buildRangeDays({
      today: "2026-12-05",
      days: 7,
      todayTotals: { calories: 850, protein: 73, carbs: 88, fat: 25 },
      todayMealCount: 2,
      history: { kind: "sample" },
    });
    expect(days).toHaveLength(7);
    expect(days[6]).toMatchObject({ label: "Today", calories: 850, source: "logged", mealCount: 2 });
    expect(days[0]).toMatchObject({ source: "sample", mealCount: 4 });
    expect(calendarLevel(days[0], 2250)).toBe("full");
  });

  it("reads account days and leaves missing ones empty", () => {
    const days = buildRangeDays({
      today: "2026-12-05",
      days: 7,
      todayTotals: zero,
      todayMealCount: 0,
      history: { kind: "account", days: [{ date: "2026-12-03", calories: 1890, protein: 120, carbs: 200, fat: 60, mealCount: 3 }] },
    });
    expect(days.find((day) => day.date === "2026-12-03")).toMatchObject({ calories: 1890, mealCount: 3, source: "logged" });
    expect(days.find((day) => day.date === "2026-12-04")).toMatchObject({ calories: 0, source: "none" });
    expect(days[6]).toMatchObject({ source: "none" });
    expect(daysLogged(days)).toBe(1);
  });
});

describe("TDY-05 calendar and weight", () => {
  it("buckets days by meal count, or by completeness for sample days", () => {
    const day = (mealCount: number | null, calories: number) => ({ date: "2026-12-01", label: "", ...zero, calories, mealCount, source: "logged" as const });
    expect(calendarLevel(day(3, 2000), 2250)).toBe("full");
    expect(calendarLevel(day(1, 400), 2250)).toBe("some");
    expect(calendarLevel(day(0, 0), 2250)).toBe("none");
    expect(calendarLevel(day(null, 2100), 2250)).toBe("full");
    expect(calendarLevel(day(null, 1500), 2250)).toBe("some");
  });

  it("pads the calendar to Monday", () => {
    expect(leadingBlanks("2026-11-06")).toBe(4); // Friday
    expect(leadingBlanks("2026-11-30")).toBe(0); // Monday
  });

  it("states the change and weekly rate inside the range", () => {
    const summary = weightSummary(
      [
        { date: "2026-10-01", lb: 190 },
        { date: "2026-11-06", lb: 182.6 },
        { date: "2026-11-20", lb: 181.7 },
        { date: "2026-12-05", lb: 180.8 },
      ],
      "2026-12-05",
      30
    );
    expect(summary.points).toHaveLength(3);
    expect(summary.change).toBeCloseTo(-1.8);
    expect(weightVerdict(summary)).toBe("Down 1.8 lb, about 0.4 lb a week.");
    expect(weightVerdict(weightSummary([], "2026-12-05", 30))).toBe("No weigh-ins in this range yet.");
    expect(weightVerdict(weightSummary([{ date: "2026-12-05", lb: 181 }], "2026-12-05", 30))).toBe("One weigh-in so far, at 181.0 lb.");
  });

  it("draws sample weigh-ins ending at the sample weight today", () => {
    const points = sampleWeights("2026-12-05", 30);
    expect(points[points.length - 1]).toEqual({ date: "2026-12-05", lb: 180.8 });
    expect(points[0].lb).toBeGreaterThan(182);
  });

  it("counts milestones without streaks", () => {
    const days = buildRangeDays({ today: "2026-12-05", days: 30, todayTotals: zero, todayMealCount: 0, history: { kind: "sample" } });
    const result = milestones({ days, weights: [{ date: "2026-11-10", lb: 182 }, { date: "2026-11-06", lb: 182.6 }], proteinTarget: 175 });
    expect(result.firstWeight).toEqual({ date: "2026-11-06", lb: 182.6 });
    expect(result.meals?.count).toBeGreaterThanOrEqual(50);
    expect(result.protein.of).toBe(30);
  });
});

describe("TDY-11 readout and account rows", () => {
  it("states the gap to the chosen metric's target", () => {
    expect(metricReadout(850, 2250, "calories").text).toBe("1,400 kcal under target");
    expect(metricReadout(190, 175, "protein").text).toBe("15g over target");
    expect(metricReadout(75, 75, "fat").text).toBe("On target");
  });

  it("turns one range read into day rows", () => {
    const meal = (id: string, calories: number) => ({
      id, name: id, mealType: "lunch" as const, loggedAt: "2026-12-03T12:00:00Z",
      items: [{ id: `${id}-i`, name: id, calories, protein: 10, carbs: 10, fat: 5, servings: 1 }],
    });
    const rows = accountDaysFrom(new Map([["2026-12-03", [meal("a", 400), meal("b", 600)]]]) as never);
    expect(rows).toEqual([expect.objectContaining({ date: "2026-12-03", mealCount: 2, calories: 1000 })]);
  });

  it("keeps sample water and mood inside the range", () => {
    const body = sampleBody("2026-12-05");
    expect(body.water).toHaveLength(6);
    expect(body.water.at(-1)).toEqual({ date: "2026-12-05", value: 2 });
    expect(body.mood).toEqual([{ date: "2026-12-05", value: 4 }]);
  });
});
