import { describe, expect, it, vi } from "vitest";
import "@/lib/coach/tools";
import { getTool } from "@/lib/coach/registry";
import { coachHistorySource, macroHistory, type CoachHistorySource, type MacroHistoryDay } from "@/lib/coach/history";
import type { MealRecord } from "@/lib/fuelwell-data";
import type { CoachDaySnapshot, ToolContext } from "@/lib/coach/types";
import { makeCtx } from "./helpers";

const TODAY = "2026-12-05";

function meal(id: string, date: string, calories: number, protein: number): MealRecord {
  return {
    id,
    mealType: "lunch",
    name: id,
    loggedAt: `${date}T12:00:00.000Z`,
    items: [{ id: `${id}-item`, name: id, servings: 1, calories, protein, carbs: 10, fat: 5 }],
  };
}

/** Two members' stored meals, read only through each member's own loader. */
const STORED: Record<string, Record<string, MealRecord[]>> = {
  "member-a": {
    "2026-12-01": [meal("a-1", "2026-12-01", 1800, 120)],
    "2026-12-03": [meal("a-3", "2026-12-03", 2200, 160)],
  },
  "member-b": {
    "2026-11-29": [meal("b-1", "2026-11-29", 1500, 90)],
    "2026-11-30": [meal("b-2", "2026-11-30", 1600, 95)],
    "2026-12-02": [meal("b-3", "2026-12-02", 1700, 100), meal("b-4", "2026-12-02", 300, 20)],
    "2026-12-04": [meal("b-5", "2026-12-04", 1900, 110)],
  },
};

function memberLoader(userId: string) {
  return vi.fn(async (from: string, to: string) => {
    const days = new Map<string, MealRecord[]>();
    for (const [date, meals] of Object.entries(STORED[userId] ?? {})) {
      if (date >= from && date <= to) days.set(date, meals);
    }
    return days;
  });
}

function ctxFor(history: CoachHistorySource | undefined, overrides: Partial<CoachDaySnapshot> = {}, userId?: string) {
  const { ctx } = makeCtx({ date: TODAY, ...overrides }, userId);
  return { ...ctx, history } as ToolContext;
}

async function run(name: string, input: unknown, ctx: ToolContext) {
  const tool = getTool(name)!;
  return tool.run(tool.schema.parse(input), ctx);
}

type MacroArtifact = { series: MacroHistoryDay[]; sample: boolean };

describe("Coach history source (DECISIONS: Coach reads only the member's own logged days)", () => {
  const loadDays = async () => new Map<string, MealRecord[]>();

  it("a signed-in member reads their own days whatever the preview cookie says", () => {
    for (const previewKind of [null, "sample", "new-user"]) {
      expect(coachHistorySource({ mode: "authenticated", previewKind, loadDays }).kind).toBe("member");
    }
  });

  it("a new preview user reads none, the sample user reads the sample", () => {
    expect(coachHistorySource({ mode: "preview", previewKind: "new-user" }).kind).toBe("none");
    expect(coachHistorySource({ mode: "preview", previewKind: null }).kind).toBe("sample");
    expect(coachHistorySource({ mode: "preview", previewKind: "sample" }).kind).toBe("sample");
  });

  it("any other mode, or a member without a loader, reads none", () => {
    expect(coachHistorySource({ mode: "anonymous", previewKind: null }).kind).toBe("none");
    expect(coachHistorySource({ mode: "authenticated", previewKind: null }).kind).toBe("none");
  });
});

describe("get_macro_history", () => {
  it("two members get their own logged days, and an unlogged day is absent, not zero or sample", async () => {
    const loadA = memberLoader("member-a");
    const loadB = memberLoader("member-b");
    const a = await run("get_macro_history", { window: "7d" }, ctxFor({ kind: "member", loadDays: loadA }, {}, "member-a"));
    const b = await run("get_macro_history", { window: "7d" }, ctxFor({ kind: "member", loadDays: loadB }, {}, "member-b"));
    const seriesA = (a.artifact as unknown as MacroArtifact).series;
    const seriesB = (b.artifact as unknown as MacroArtifact).series;

    expect(loadA).toHaveBeenCalledWith("2026-11-29", "2026-12-04");
    expect(seriesA.map((d) => d.date)).toEqual(["2026-12-01", "2026-12-03", TODAY]);
    expect(seriesB.map((d) => d.date)).toEqual(["2026-11-29", "2026-11-30", "2026-12-02", "2026-12-04", TODAY]);
    for (const day of [...seriesA, ...seriesB]) {
      expect(day.source).toBe("logged");
      expect(day.calories).toBeGreaterThan(0);
    }
    expect(seriesB.find((d) => d.date === "2026-12-02")?.calories).toBe(2000);
    expect((a.artifact as unknown as MacroArtifact).sample).toBe(false);
    expect(a.modelResult).not.toEqual(b.modelResult);
  });

  it("averages count logged days only", async () => {
    const result = await run(
      "get_macro_history",
      { window: "7d" },
      ctxFor({ kind: "member", loadDays: memberLoader("member-a") }),
    );
    // 1800, 2200 and today's 910 over 3 logged days, not over 7.
    expect(result.modelResult).toMatchObject({ loggedDays: 3, avgCalories: Math.round((1800 + 2200 + 910) / 3) });
  });

  it("today comes from the snapshot, once, even if the store already has it", async () => {
    const loadDays = vi.fn(async () => new Map([[TODAY, [meal("stale", TODAY, 5000, 300)]]]));
    const result = await run("get_macro_history", { window: "7d" }, ctxFor({ kind: "member", loadDays }));
    const series = (result.artifact as unknown as MacroArtifact).series;
    expect(series.filter((d) => d.date === TODAY)).toEqual([expect.objectContaining({ calories: 910 })]);
  });

  it("a member with nothing logged has an empty series and no average", async () => {
    const result = await run(
      "get_macro_history",
      { window: "30d" },
      ctxFor({ kind: "member", loadDays: memberLoader("nobody") }, { meals: [], totals: { calories: 0, protein: 0, carbs: 0, fat: 0 } }),
    );
    expect((result.artifact as unknown as MacroArtifact).series).toEqual([]);
    expect(result.modelResult).toMatchObject({ loggedDays: 0, avgCalories: null, avgProtein: null, sample: false });
  });

  it("a failed read is not turned into zero or sample days", async () => {
    const loadDays = async () => { throw new Error("Unable to load meals."); };
    await expect(run("get_macro_history", { window: "7d" }, ctxFor({ kind: "member", loadDays }))).rejects.toThrow(
      "Unable to load meals.",
    );
  });

  it("the sample user's unlogged days are sample, labelled, and out of the averages", async () => {
    const result = await run("get_macro_history", { window: "7d" }, ctxFor({ kind: "sample" }));
    const artifact = result.artifact as unknown as MacroArtifact;
    expect(artifact.series).toHaveLength(7);
    expect(artifact.sample).toBe(true);
    expect(artifact.series.filter((d) => d.source === "sample")).toHaveLength(6);
    expect(artifact.series.at(-1)).toMatchObject({ date: TODAY, source: "logged", calories: 910 });
    expect(result.modelResult).toMatchObject({ loggedDays: 1, avgCalories: 910, sample: true });
  });

  it("a new preview user gets no sample history, only what they logged", async () => {
    const result = await run("get_macro_history", { window: "14d" }, ctxFor({ kind: "none" }));
    const artifact = result.artifact as unknown as MacroArtifact;
    expect(artifact.series).toEqual([expect.objectContaining({ date: TODAY, source: "logged" })]);
    expect(artifact.sample).toBe(false);
  });

  it("no history source reads no past days, never the sample", async () => {
    const series = await macroHistory(undefined, { date: TODAY, meals: [] }, 30);
    expect(series).toEqual([]);
  });
});

describe("get_inflows_outflows", () => {
  it("7d sums a member's logged days and counts burn for those days only", async () => {
    const result = await run(
      "get_inflows_outflows",
      { window: "7d" },
      ctxFor({ kind: "member", loadDays: memberLoader("member-a") }),
    );
    const model = result.modelResult as { days: number; inflowKcal: number; outflowKcal: number; assumptions: string[] };
    expect(model.days).toBe(3);
    expect(model.inflowKcal).toBe(1800 + 2200 + 910);
    const daily = (result.modelResult as { outflowKcal: number }).outflowKcal / 3;
    expect(Number.isInteger(daily)).toBe(true);
    expect(model.assumptions.join(" ")).toMatch(/3 of 7 days logged/);
    expect(model.assumptions.join(" ")).not.toMatch(/sample/i);
  });

  it("no weight on record means no estimate and no card", async () => {
    const result = await run(
      "get_inflows_outflows",
      { window: "today" },
      ctxFor({ kind: "member", loadDays: memberLoader("member-a") }, { profile: { activityLevel: "moderate", heightCm: 178 }, bodyLog: [] }),
    );
    expect(result.artifact).toBeUndefined();
    expect(result.modelResult).toMatchObject({ estimate: null });
  });

  it("the latest weigh-in drives the estimate over the setup weight", async () => {
    const setup = await run("get_inflows_outflows", { window: "today" }, ctxFor({ kind: "none" }));
    const weighed = await run(
      "get_inflows_outflows",
      { window: "today" },
      ctxFor({ kind: "none" }, { bodyLog: [{ date: "2026-12-01", weightKg: 70 }, { date: "2026-12-04", weightKg: 88 }] }),
    );
    const out = (r: typeof setup) => (r.modelResult as { outflowKcal: number }).outflowKcal;
    // Mifflin-St Jeor: 10 kcal per kg, times the moderate multiplier.
    expect(out(weighed) - out(setup)).toBe(Math.round((10 * 88 + 6.25 * 178 - 175 - 78) * 1.55) - Math.round((10 * 78 + 6.25 * 178 - 175 - 78) * 1.55));
  });

  it("nothing logged today means no balance, not a deficit of the whole burn", async () => {
    const result = await run(
      "get_inflows_outflows",
      { window: "today" },
      ctxFor({ kind: "none" }, { meals: [], totals: { calories: 0, protein: 0, carbs: 0, fat: 0 } }),
    );
    expect(result.artifact).toBeUndefined();
  });

  it("the sample user's 7d balance labels the sample days", async () => {
    const result = await run("get_inflows_outflows", { window: "7d" }, ctxFor({ kind: "sample" }));
    const model = result.modelResult as { days: number; assumptions: string[] };
    expect(model.days).toBe(7);
    expect(model.assumptions.join(" ")).toMatch(/6 of 7 days are sample days/);
  });
});

describe("log_weight prints in the member's unit", () => {
  it("metric members get kg on the card, imperial members lb", async () => {
    const metric = await run("log_weight", { weight: 180, unit: "lb" }, ctxFor({ kind: "none" }));
    expect(metric.artifact).toMatchObject({ unit: "kg", value: 81.6 });
    const imperial = await run(
      "log_weight",
      { weight: 80, unit: "kg" },
      ctxFor({ kind: "none" }, { preferences: { diets: [], allergies: [], likes: [], dislikes: [], units: "imperial" } }),
    );
    expect(imperial.artifact).toMatchObject({ unit: "lb", value: 176.4 });
  });
});
