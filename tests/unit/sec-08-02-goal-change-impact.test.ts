import { describe, expect, it } from "vitest";
import {
  CALORIE_CHANGE_KCAL,
  CALORIE_CHANGE_SHARE,
  LOW_CALORIE_TARGET_KCAL,
  MACRO_CHANGE_SHARE,
  assessGoalChange,
  dailyTargets,
  planTargets,
  type GoalTargets,
} from "@/lib/goal-change-impact";

const stored: GoalTargets = { calories: 2000, protein: 160, carbs: 200, fat: 80, calorieFloor: 1650, calorieCeiling: 2350 };
const needs = (previous: GoalTargets | null, patch: Partial<GoalTargets>) =>
  assessGoalChange(previous, { ...(previous ?? stored), ...patch }).requiresConfirmation;

describe("high-impact goal change thresholds", () => {
  it("pins the provisional thresholds", () => {
    expect([CALORIE_CHANGE_SHARE, CALORIE_CHANGE_KCAL, LOW_CALORIE_TARGET_KCAL, MACRO_CHANGE_SHARE])
      .toEqual([0.1, 250, 1500, 0.25]);
  });

  it("flags a calorie change above 10 percent when that is the smaller limit", () => {
    expect(needs(stored, { calories: 2200 })).toBe(false);
    expect(needs(stored, { calories: 2201 })).toBe(true);
    expect(needs(stored, { calories: 1800 })).toBe(false);
    expect(needs(stored, { calories: 1799 })).toBe(true);
  });

  it("flags a calorie change above 250 kcal when that is the smaller limit", () => {
    const high = { ...stored, calories: 3000, calorieFloor: 2650, calorieCeiling: 3350 };
    expect(needs(high, { calories: 3250 })).toBe(false);
    expect(needs(high, { calories: 3251 })).toBe(true);
    expect(needs(high, { calories: 2750 })).toBe(false);
    expect(needs(high, { calories: 2749 })).toBe(true);
  });

  it("flags lowering the calorie target below 1500 kcal even by a small step", () => {
    const low = { ...stored, calories: 1550, calorieFloor: 1200, calorieCeiling: 1900 };
    expect(needs(low, { calories: 1500 })).toBe(false);
    expect(needs(low, { calories: 1499 })).toBe(true);
    const lower = { ...low, calories: 1400 };
    expect(needs(lower, { calories: 1450 })).toBe(false);
    expect(needs(lower, { calories: 1399 })).toBe(true);
  });

  it("flags any lowering of the calorie floor, and no raising of it", () => {
    expect(needs(stored, { calorieFloor: 1649 })).toBe(true);
    expect(needs(stored, { calorieFloor: 1700 })).toBe(false);
  });

  it("flags each macro change above 25 percent", () => {
    expect(needs(stored, { protein: 200 })).toBe(false);
    expect(needs(stored, { protein: 201 })).toBe(true);
    expect(needs(stored, { protein: 120 })).toBe(false);
    expect(needs(stored, { protein: 119 })).toBe(true);
    expect(needs(stored, { carbs: 250 })).toBe(false);
    expect(needs(stored, { carbs: 251 })).toBe(true);
    expect(needs(stored, { fat: 100 })).toBe(false);
    expect(needs(stored, { fat: 101 })).toBe(true);
    expect(needs(stored, { fat: 59 })).toBe(true);
  });

  it("flags removing a floor or a ceiling", () => {
    expect(needs(stored, { calorieFloor: null })).toBe(true);
    expect(needs(stored, { calorieCeiling: null })).toBe(true);
    const profileOnly = dailyTargets(stored);
    expect(needs(profileOnly, { calorieFloor: 1650, calorieCeiling: 2350 })).toBe(false);
  });

  it("does not flag an unchanged plan or the first plan of an account", () => {
    expect(needs(stored, {})).toBe(false);
    expect(assessGoalChange(null, { ...stored, calories: 1200, protein: 40, calorieFloor: 1200 }).requiresConfirmation).toBe(false);
  });

  it("states what changes in plain words", () => {
    const impact = assessGoalChange(stored, { ...stored, calories: 1700, protein: 150, calorieFloor: null });
    expect(impact.changes).toEqual([
      "Daily calories: 2,000 kcal to 1,700 kcal", "Protein: 160 g to 150 g", "Calorie floor: 1,650 kcal to none",
    ]);
    expect(impact.summary).toBe("Daily calories: 2,000 kcal to 1,700 kcal. Protein: 160 g to 150 g. Calorie floor: 1,650 kcal to none.");
    expect(impact.reasons).toEqual(["calorie target change", "calorie floor removed"]);
  });

  it("reads the six target numbers from a goal plan", () => {
    expect(planTargets({ macroTargets: { calories: 2000, protein: 160, carbs: 200, fat: 80 }, calorieFloor: 1650, calorieCeiling: 2350 }))
      .toEqual(stored);
  });
});
