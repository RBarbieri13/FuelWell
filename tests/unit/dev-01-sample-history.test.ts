import { describe, expect, it } from "vitest";
import {
  buildChartDays,
  buildSampleHistory,
  macroSegmentsForTotals,
  type BalanceDay,
} from "@/components/daily-detail/sample-history";

const today: BalanceDay = {
  id: "today",
  label: "Today",
  dateLabel: "Current day",
  intake: macroSegmentsForTotals({ protein: 100, carbs: 200, fat: 50 }),
  output: [{ label: "Base burn", calories: 1710, tone: "bmr", detail: "Resting metabolic estimate" }],
  note: "",
};

const total = (segments: { calories: number }[]) => segments.reduce((sum, s) => sum + s.calories, 0);

describe("daily review sample history generator", () => {
  it("returns 29 synthetic days followed by today, deterministically", () => {
    const days = buildSampleHistory(today);
    expect(days).toHaveLength(30);
    expect(days[29]).toBe(today);
    expect(days.slice(0, 29).map((d) => d.id)).toEqual(
      Array.from({ length: 29 }, (_, i) => `history-${i + 1}`)
    );
    expect(buildSampleHistory(today)).toEqual(days);
  });

  it("pins the generator output so a move cannot change the chart", () => {
    const days = buildSampleHistory(today);
    expect(days[0].dateLabel).toBe("Day 1");
    expect(days[0].label).toBe("Mon");
    expect(total(days[0].intake)).toBe(4 * 112 + 4 * 158 + 9 * 42);
    expect(total(days[0].output)).toBe(1710 + 225 + 360 + 65);
    expect(days[1].output.map((s) => s.label)).toEqual(["Base burn", "Steps", "Mobility"]);
    expect(days.map((d) => total(d.intake) + total(d.output)).reduce((a, b) => a + b, 0)).toMatchInlineSnapshot(`120608`);
  });

  it("macro segments convert grams to calories", () => {
    expect(macroSegmentsForTotals({ protein: 10, carbs: 20, fat: 5 }).map((s) => s.calories)).toEqual([40, 80, 45]);
  });
});

describe("chart day selection", () => {
  it("includes the samples only when asked", () => {
    expect(buildChartDays(today, true)).toHaveLength(30);
    expect(buildChartDays(today, false)).toEqual([today]);
  });
});
