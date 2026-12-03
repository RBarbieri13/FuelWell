import { describe, expect, it } from "vitest";
import { buildDefaultGoalPlan } from "@/lib/goal-context";
import { DEFAULT_TARGETS, SAMPLE_TARGETS } from "@/lib/fuelwell-data";
import { GOAL_ENERGY_TOLERANCE, goalLimits, goalPlanSchema, goalPlanWriteSchema, macroEnergy } from "@/lib/goal-target-policy";
import { previewSnapshotSchema } from "@/lib/coach/preview-snapshot";
import { makeSnapshot } from "./helpers";
import { calculateMacroTargets } from "@/lib/macros";

const base = {
  id: "goal-energy", primaryGoal: "maintain", goalReason: "Energy check.", proteinStrategy: "standard",
  trainingPriority: "general", calorieFloor: 1200, calorieCeiling: 7000,
  macroTargets: { calories: 2000, protein: 150, carbs: 250, fat: 65 },
  adaptationPolicy: "conservative", status: "active", updatedAt: "2026-12-03T12:00:00.000Z",
};
const withMacros = (macroTargets: { calories: number; protein: number; carbs: number; fat: number }) =>
  goalPlanWriteSchema.safeParse({ ...base, macroTargets });

describe("macro energy must roughly match the calorie target", () => {
  it("rejects 1200 kcal with 400 g protein, 800 g carbs and 250 g fat", () => {
    const result = withMacros({ calories: 1200, protein: 400, carbs: 800, fat: 250 });
    expect(result.success).toBe(false);
    expect(JSON.stringify(result.error?.issues)).toContain("add up to the daily calorie target");
  });

  it("rejects the opposite contradiction: 7000 kcal with the smallest allowed macros", () => {
    expect(withMacros({ calories: 7000, protein: 40, carbs: 40, fat: 20 }).success).toBe(false);
  });

  it("uses 4, 4 and 9 kcal per gram", () => {
    expect(macroEnergy({ protein: 150, carbs: 250, fat: 65 })).toBe(600 + 1000 + 585);
  });

  it("accepts a plan whose macros add up and sits either side of the tolerance edge", () => {
    expect(withMacros({ calories: 2185, protein: 150, carbs: 250, fat: 65 }).success).toBe(true);
    // Macros carrying 6330 kcal against 2000: gap 0.684, inside 0.7.
    expect(withMacros({ calories: 2000, protein: 400, carbs: 800, fat: 170 }).success).toBe(true);
    // 7050 kcal against 2000: gap 0.716, outside.
    expect(withMacros({ calories: 2000, protein: 400, carbs: 800, fat: 250 }).success).toBe(false);
    // 2180 kcal against 7000: gap 0.689, inside. 1780 kcal: gap 0.746, outside.
    expect(withMacros({ calories: 7000, protein: 100, carbs: 400, fat: 20 }).success).toBe(true);
    expect(withMacros({ calories: 7000, protein: 100, carbs: 300, fat: 20 }).success).toBe(false);
    expect(GOAL_ENERGY_TOLERANCE).toBe(0.7);
  });

  it("accepts every calculateMacroTargets output across the whole allowed calorie range", () => {
    const seen = { min: Infinity, max: -Infinity };
    let count = 0;
    for (const gender of ["male", "female", "other"] as const) {
      for (let weightKg = 30; weightKg <= 250; weightKg += 10) {
        for (let heightCm = 120; heightCm <= 230; heightCm += 10) {
          for (let age = 13; age <= 100; age += 9) {
            for (const activityLevel of ["sedentary", "light", "moderate", "active", "very_active"] as const) {
              for (const goal of ["lose", "maintain", "gain"] as const) {
                for (const goalAggressiveness of [undefined, "gentle_loss", "aggressive_loss", "strong_gain", "rapid_gain"]) {
                  const macros = calculateMacroTargets({ gender, weightKg, heightCm, age, activityLevel, goal, goalAggressiveness });
                  const result = withMacros(macros);
                  count += 1;
                  seen.min = Math.min(seen.min, macros.calories);
                  seen.max = Math.max(seen.max, macros.calories);
                  if (!result.success) throw new Error(`rejected ${JSON.stringify({ gender, weightKg, heightCm, age, activityLevel, goal, goalAggressiveness, macros })}`);
                }
              }
            }
          }
        }
      }
    }
    expect(count).toBeGreaterThan(100000);
    expect(seen).toEqual({ min: goalLimits.calories[0], max: goalLimits.calories[1] });
  });

  it("accepts the app's default, sample and derived plans", () => {
    for (const targets of [DEFAULT_TARGETS, SAMPLE_TARGETS, { calories: 2250, protein: 175, carbs: 240, fat: 75 }]) {
      expect(goalPlanWriteSchema.safeParse(buildDefaultGoalPlan({ targets })).success).toBe(true);
    }
  });
});

describe("the energy rule applies when a plan is written, not when a stored plan is read", () => {
  // Passed the floor and ceiling rule before the energy rule existed: 7000 kcal
  // with 1800 kcal of macros, the legacy preview plan from the review.
  const legacy = { ...base, macroTargets: { calories: 7000, protein: 100, carbs: 250, fat: 45 } };

  it("still reads a stored plan that breaks the energy rule", () => {
    expect(macroEnergy(legacy.macroTargets)).toBe(1805);
    expect(goalPlanSchema.safeParse(legacy).success).toBe(true);
  });

  it("rejects the same plan when it is written", () => {
    const result = goalPlanWriteSchema.safeParse(legacy);
    expect(result.success).toBe(false);
    expect(JSON.stringify(result.error?.issues)).toContain("add up to the daily calorie target");
  });

  it("keeps a preview Coach turn working when the browser holds that plan", () => {
    expect(previewSnapshotSchema.safeParse({ ...makeSnapshot(), goalPlan: legacy }).success).toBe(true);
  });

  it("still applies the shape and limit checks on read", () => {
    expect(goalPlanSchema.safeParse({ ...legacy, macroTargets: { ...legacy.macroTargets, protein: 401 } }).success).toBe(false);
    expect(goalPlanSchema.safeParse({ ...legacy, calorieCeiling: 6000 }).success).toBe(false);
  });

  it("reports only the floor and ceiling issue when both rules would fail on write", () => {
    const result = goalPlanWriteSchema.safeParse({ ...legacy, calorieCeiling: 6000 });
    expect(result.error?.issues.map(issue => issue.message)).toEqual(["Daily calories must be within the goal plan’s floor and ceiling."]);
  });
});
