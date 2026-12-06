import { describe, expect, it } from "vitest";
import { SAMPLE_MEALS, SAMPLE_TARGETS, sumMeals } from "@/lib/fuelwell-data";
import { buildWeekView, dayHref, dayParamNeedsCleanUrl, parseDayParam, weekOf } from "@/lib/nutrition-week";
import { previewDayView } from "@/lib/nutrition-day-view";
import { scaleDraft } from "@/components/daily-detail/meal-edit-sheet";
import { buildSampleHistory, sampleHistoryTotals } from "@/components/daily-detail/sample-history";
import {
  balanceOf,
  buildToday,
  countedOutput,
  ledgerAverages,
  plannedOutput,
  signed,
  type ActivityOutputSignal,
} from "@/components/daily-detail/calorie-balance-chart";
import { whatIfScore } from "@/components/daily-detail/score-lever";
import { rankGapClosers } from "@/lib/gap-closers";

const TODAY = "2026-12-05";

describe("nutrition week and day parameter", () => {
  it("accepts a past day in the window and falls back to today otherwise", () => {
    expect(parseDayParam("2026-12-03", TODAY)).toBe("2026-12-03");
    expect(parseDayParam(["2026-12-01", "x"], TODAY)).toBe("2026-12-01");
    expect(parseDayParam(undefined, TODAY)).toBe(TODAY);
    expect(parseDayParam("2026-12-06", TODAY)).toBe(TODAY);
    expect(parseDayParam("2026-02-30", TODAY)).toBe(TODAY);
    expect(parseDayParam("2024-01-01", TODAY)).toBe(TODAY);
    expect(parseDayParam("tomorrow", TODAY)).toBe(TODAY);
  });

  it("sends any date that is not a past day in the window to today's clean URL", () => {
    expect(dayParamNeedsCleanUrl(undefined, TODAY)).toBe(false);
    expect(dayParamNeedsCleanUrl("2026-12-04", TODAY)).toBe(false);
    expect(dayParamNeedsCleanUrl("2025-12-05", TODAY)).toBe(false);
    for (const bad of ["", "abc", "2026-13-45", "2026-02-30", "2026-12-10", "2025-01-01", TODAY, ["", "2026-12-04"]]) {
      expect(dayParamNeedsCleanUrl(bad, TODAY), String(bad)).toBe(true);
    }
  });

  it("builds Monday to Sunday with future days unlinked and no next week from today", () => {
    expect(weekOf(TODAY)).toEqual([
      "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06",
    ]);
    const view = buildWeekView(TODAY, TODAY, () => "complete");
    expect(view.rangeLabel).toBe("30 Nov to 6 Dec");
    expect(view.days[6]).toMatchObject({ isFuture: true, status: "none" });
    expect(view.days[5]).toMatchObject({ isToday: true, status: "complete" });
    expect(view.next).toBeNull();
    expect(view.previous).toBe("2026-11-28");
    expect(buildWeekView("2026-11-25", TODAY, () => "none").next).toBe("2026-12-02");
  });

  it("keeps today's URL canonical", () => {
    expect(dayHref("/app/nutrition", TODAY, TODAY)).toBe("/app/nutrition");
    expect(dayHref("/app/daily-review", "2026-12-03", TODAY)).toBe("/app/daily-review?date=2026-12-03");
  });

  it("gives a past sample day the totals the ledger draws, with no meal rows", () => {
    const view = previewDayView("2026-12-03", TODAY, SAMPLE_MEALS, SAMPLE_TARGETS);
    expect(view.past).toMatchObject({ hasMeals: false, meals: [] });
    expect(view.past?.totals).toEqual(sampleHistoryTotals(2));
    expect(previewDayView(TODAY, TODAY, SAMPLE_MEALS, SAMPLE_TARGETS).past).toBeNull();
  });
});

describe("meal edit servings", () => {
  it("scales macros from the values the sheet opened with", () => {
    const draft = {
      id: "i1",
      name: "Granola",
      base: { servings: 0.5, calories: 140, protein: 8, carbs: 18, fat: 5 },
      servings: 0.5,
      calories: "140",
      protein: "8",
      carbs: "18",
      fat: "5",
    };
    const doubled = scaleDraft(draft, 1);
    expect(doubled).toMatchObject({ servings: 1, calories: "280", protein: "16", carbs: "36", fat: "10" });
    expect(scaleDraft(doubled, 0.5)).toMatchObject({ calories: "140", protein: "8" });
  });
});

describe("sample history dates", () => {
  it("labels sample days with real weekdays and ISO dates counted back from today", () => {
    const days = buildSampleHistory(buildToday([], [], TODAY), TODAY);
    const yesterday = days[days.length - 2];
    expect(yesterday).toMatchObject({ label: "Fri", dateLabel: "Fri, Dec 4", date: "2026-12-04" });
    expect(sampleHistoryTotals(0)).toBeNull();
    expect(sampleHistoryTotals(30)).toBeNull();
  });
});

describe("energy ledger figures", () => {
  const signals: ActivityOutputSignal[] = [
    { label: "Morning walk", calories: 118, tone: "steps", detail: "" },
    { label: "Zone 2 ride", calories: 310, tone: "training", detail: "", planned: true },
    { label: "Mobility reset", calories: 55, tone: "mobility", detail: "", planned: true },
  ];

  it("leaves planned activity out of the day balance", () => {
    const today = buildToday(SAMPLE_MEALS, signals, TODAY);
    expect(countedOutput(today)).toBe(1828);
    expect(plannedOutput(today)).toBe(365);
    expect(balanceOf(today)).toBe(sumMeals(SAMPLE_MEALS).calories - 1828);
    expect(signed(balanceOf(today))).toBe("−978");
  });

  it("never invents intake for an empty day and skips it in averages", () => {
    const empty = buildToday([], signals, TODAY);
    expect(empty.intake).toEqual([]);
    const days = buildSampleHistory(empty, TODAY).slice(-7);
    const averages = ledgerAverages(days);
    const logged = days.slice(0, 6);
    expect(averages?.intake).toBe(
      Math.round(logged.reduce((sum, day) => sum + day.intake.reduce((a, s) => a + s.calories, 0), 0) / 6)
    );
    expect(ledgerAverages([empty])).toBeNull();
  });
});

describe("score what-if", () => {
  it("raises the score by adding a gap closer to today's totals", () => {
    const totals = sumMeals(SAMPLE_MEALS);
    const [closer] = rankGapClosers({
      slot: "dinner",
      left: {
        calories: SAMPLE_TARGETS.calories - totals.calories,
        protein: SAMPLE_TARGETS.protein - totals.protein,
        carbs: SAMPLE_TARGETS.carbs - totals.carbs,
        fat: SAMPLE_TARGETS.fat - totals.fat,
      },
      proteinAim: 50,
      allergies: [],
    });
    const next = whatIfScore(totals, SAMPLE_TARGETS, SAMPLE_MEALS.length, closer);
    expect(next).not.toBeNull();
    expect(next!).toBeGreaterThan(39);
  });
});
