import { describe, expect, it } from "vitest";
import { goalLimits, goalPlanSchema } from "@/lib/goal-target-policy";

// Macros that add up to the calories, so only the bound under test can fail.
const base = {
  id: "goal-boundary", primaryGoal: "maintain", goalReason: "Boundary check.", proteinStrategy: "standard",
  trainingPriority: "general", calorieFloor: 1500, calorieCeiling: 2500,
  macroTargets: { calories: 2000, protein: 150, carbs: 250, fat: 65 },
  adaptationPolicy: "conservative", status: "active", updatedAt: "2026-12-03T12:00:00.000Z",
};
type Macros = typeof base.macroTargets;
function plan(overrides: Partial<Omit<typeof base, "macroTargets">> & { macroTargets?: Partial<Macros> } = {}) {
  return { ...base, ...overrides, macroTargets: { ...base.macroTargets, ...overrides.macroTargets } };
}
const ok = (candidate: unknown) => goalPlanSchema.safeParse(candidate).success;

describe("macro bounds at the exact limits", () => {
  it("pins the product limits so a change has to be deliberate", () => {
    expect(goalLimits).toEqual({
      calories: [1200, 7000], floor: [1200, 5000], protein: [40, 400], carbs: [40, 800], fat: [20, 250],
    });
  });

  for (const field of ["protein", "carbs", "fat"] as const) {
    const [min, max] = goalLimits[field];
    it(`${field}: ${min - 1} fails, ${min} and ${max} pass, ${max + 1} fails`, () => {
      expect(ok(plan({ macroTargets: { [field]: min - 1 } }))).toBe(false);
      expect(ok(plan({ macroTargets: { [field]: min } }))).toBe(true);
      expect(ok(plan({ macroTargets: { [field]: max } }))).toBe(true);
      expect(ok(plan({ macroTargets: { [field]: max + 1 } }))).toBe(false);
    });
  }

  it("calories: 1199 fails, 1200 and 7000 pass, 7001 fails", () => {
    const [min, max] = goalLimits.calories;
    const low = { calorieFloor: min, calorieCeiling: 2500, macroTargets: { calories: min, protein: 90, carbs: 120, fat: 40 } };
    const high = { calorieFloor: 1500, calorieCeiling: max, macroTargets: { calories: max, protein: 300, carbs: 800, fat: 240 } };
    expect(ok(plan({ ...low, macroTargets: { ...low.macroTargets, calories: min - 1 } }))).toBe(false);
    expect(ok(plan(low))).toBe(true);
    expect(ok(plan(high))).toBe(true);
    expect(ok(plan({ ...high, calorieCeiling: max + 1, macroTargets: { ...high.macroTargets, calories: max + 1 } }))).toBe(false);
  });

  it("rejects fractional and non-numeric values at a bound", () => {
    expect(ok(plan({ macroTargets: { protein: 40.5 } }))).toBe(false);
    expect(ok(plan({ macroTargets: { fat: "20" as unknown as number } }))).toBe(false);
  });
});

describe("floor and ceiling fields at the exact limits", () => {
  const [floorMin, floorMax] = goalLimits.floor;
  const [ceilingMin, ceilingMax] = goalLimits.calories;

  it(`floor: ${floorMin - 1} fails, ${floorMin} passes`, () => {
    expect(ok(plan({ calorieFloor: floorMin - 1 }))).toBe(false);
    expect(ok(plan({ calorieFloor: floorMin }))).toBe(true);
  });

  it(`floor: ${floorMax} passes, ${floorMax + 1} fails`, () => {
    const macros = { calories: 5000, protein: 300, carbs: 600, fat: 155 };
    expect(ok(plan({ calorieFloor: floorMax, calorieCeiling: 7000, macroTargets: macros }))).toBe(true);
    expect(ok(plan({ calorieFloor: floorMax + 1, calorieCeiling: 7000, macroTargets: macros }))).toBe(false);
  });

  it(`ceiling: ${ceilingMin - 1} fails, ${ceilingMin} passes`, () => {
    const macros = { calories: ceilingMin, protein: 90, carbs: 120, fat: 40 };
    expect(ok(plan({ calorieFloor: ceilingMin, calorieCeiling: ceilingMin, macroTargets: macros }))).toBe(true);
    expect(ok(plan({ calorieFloor: ceilingMin, calorieCeiling: ceilingMin - 1, macroTargets: macros }))).toBe(false);
  });

  it(`ceiling: ${ceilingMax} passes, ${ceilingMax + 1} fails`, () => {
    expect(ok(plan({ calorieCeiling: ceilingMax }))).toBe(true);
    expect(ok(plan({ calorieCeiling: ceilingMax + 1 }))).toBe(false);
  });

  it("rejects a floor above the ceiling even when the target sits between them", () => {
    expect(ok(plan({ calorieFloor: 2600, calorieCeiling: 2400, macroTargets: { calories: 2500, protein: 180, carbs: 300, fat: 70 } }))).toBe(false);
  });

  it("accepts a target equal to the floor or the ceiling and rejects one just outside", () => {
    expect(ok(plan({ macroTargets: { calories: 1500, protein: 110, carbs: 190, fat: 55 } }))).toBe(true);
    expect(ok(plan({ macroTargets: { calories: 2500, protein: 190, carbs: 320, fat: 80 } }))).toBe(true);
    expect(ok(plan({ macroTargets: { calories: 1499, protein: 110, carbs: 190, fat: 55 } }))).toBe(false);
    expect(ok(plan({ macroTargets: { calories: 2501, protein: 190, carbs: 320, fat: 80 } }))).toBe(false);
  });
});
