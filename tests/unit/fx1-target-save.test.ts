import { afterEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_TARGETS } from "@/lib/fuelwell-data";
import { assessGoalChange, dailyTargets } from "@/lib/goal-change-impact";
import {
  changedDrivers,
  computeTargets,
  intensityForGoal,
  intensityOptionsForGoal,
  planTargetSave,
  type TargetDrivers,
} from "@/lib/target-save";

// The inputs the Settings page gives the default sample user (src/app/app/settings/page.tsx).
const sampleInputs: TargetDrivers = {
  gender: "other", weightLb: 180.8, heightIn: 71, dateOfBirth: "1988-05-01",
  activityLevel: "moderate", goal: "lose", intensity: "steady_loss",
};

afterEach(() => vi.useRealTimers());

describe("B2: a save with nothing changed keeps the stored targets", () => {
  it("the sample user's stored 2,250 is a fixed sample figure, not what the formula gives for the shown inputs", () => {
    vi.useFakeTimers({ now: new Date("2026-12-07T12:00:00Z") });
    expect(SAMPLE_TARGETS.calories).toBe(2250);
    expect(computeTargets(sampleInputs).calories).not.toBe(2250);
  });

  it("keeps 2,250 for the sample user when no input changed", () => {
    vi.useFakeTimers({ now: new Date("2026-12-07T12:00:00Z") });
    expect(planTargetSave({ stored: SAMPLE_TARGETS, basis: sampleInputs, current: { ...sampleInputs } })).toEqual({ kind: "keep" });
  });

  it("keeps a signed-in member's setup targets after a birthday changes their age", () => {
    const member: TargetDrivers = {
      gender: "female", weightLb: 165.3, heightIn: 65.5, dateOfBirth: "1990-03-01",
      activityLevel: "light", goal: "lose", intensity: "gentle_loss",
    };
    vi.useFakeTimers({ now: new Date("2026-02-15T12:00:00Z") });
    const atSetup = computeTargets(member);
    vi.setSystemTime(new Date("2026-12-07T12:00:00Z"));
    expect(computeTargets(member)).not.toEqual(atSetup);
    expect(planTargetSave({ stored: atSetup, basis: member, current: { ...member } })).toEqual({ kind: "keep" });
  });

  it("keeps a member's targets when Settings shows a rounded height but the member did not touch it", () => {
    vi.useFakeTimers({ now: new Date("2026-12-07T12:00:00Z") });
    const loaded: TargetDrivers = { ...sampleInputs, gender: "male", heightIn: 70.5 };
    const stored = computeTargets(loaded);
    expect(changedDrivers(loaded, { ...loaded, heightIn: 70.51 })).toEqual([]);
    expect(planTargetSave({ stored, basis: loaded, current: { ...loaded, heightIn: 70.51 } })).toEqual({ kind: "keep" });
  });

  it("a first plan with nothing stored is worked out", () => {
    vi.useFakeTimers({ now: new Date("2026-12-07T12:00:00Z") });
    const plan = planTargetSave({ stored: null, basis: null, current: sampleInputs });
    expect(plan.kind).toBe("change");
  });
});

describe("B3: a changed weight drives the targets", () => {
  it("works the targets out from the new weight and lists the change", () => {
    vi.useFakeTimers({ now: new Date("2026-12-07T12:00:00Z") });
    const current = { ...sampleInputs, weightLb: 264.6, activityLevel: "very_active" as const };
    const plan = planTargetSave({ stored: SAMPLE_TARGETS, basis: sampleInputs, current });
    expect(plan.kind).toBe("change");
    if (plan.kind !== "change") return;
    expect(plan.changed).toEqual(["weightLb", "activityLevel"]);
    expect(plan.targets).toEqual(computeTargets(current));
    expect(plan.impact.changes[0]).toBe(`Daily calories: 2,250 kcal to ${plan.targets.calories.toLocaleString("en-US")} kcal`);
  });

  it("a small weight change still goes through the confirm, because the targets move", () => {
    vi.useFakeTimers({ now: new Date("2026-12-07T12:00:00Z") });
    const stored = computeTargets(sampleInputs);
    const plan = planTargetSave({ stored, basis: sampleInputs, current: { ...sampleInputs, weightLb: 178.2 } });
    expect(plan.kind).toBe("change");
    if (plan.kind === "change") {
      expect(plan.impact.requiresConfirmation).toBe(false);
      expect(plan.impact.changes.length).toBeGreaterThan(0);
    }
  });
});

describe("B11: goal and intensity stay in step", () => {
  it("offers only the intensities that point the goal's way", () => {
    expect(intensityOptionsForGoal("lose").map((o) => o.value)).toEqual(["gentle_loss", "steady_loss", "aggressive_loss"]);
    expect(intensityOptionsForGoal("maintain").map((o) => o.value)).toEqual(["maintain"]);
    expect(intensityOptionsForGoal("gain").map((o) => o.value)).toEqual(["lean_gain", "strong_gain", "rapid_gain"]);
  });

  it("resets an intensity that contradicts the goal and keeps one that fits", () => {
    expect(intensityForGoal("gain", "steady_loss")).toBe("lean_gain");
    expect(intensityForGoal("maintain", "aggressive_loss")).toBe("maintain");
    expect(intensityForGoal("lose", "lean_gain")).toBe("steady_loss");
    expect(intensityForGoal("gain", "rapid_gain")).toBe("rapid_gain");
  });

  it("choosing Gain weight raises the targets instead of saving a cut, and the change is listed", () => {
    vi.useFakeTimers({ now: new Date("2026-12-07T12:00:00Z") });
    const stored = computeTargets(sampleInputs);
    const plan = planTargetSave({ stored, basis: sampleInputs, current: { ...sampleInputs, goal: "gain", intensity: "steady_loss" } });
    expect(plan.kind).toBe("change");
    if (plan.kind !== "change") return;
    expect(plan.targets.calories).toBeGreaterThan(stored.calories);
    expect(plan.impact.changes.some((line) => line.startsWith("Daily calories"))).toBe(true);
  });

  it("a stored contradictory pair is not changed by a save that touches nothing", () => {
    vi.useFakeTimers({ now: new Date("2026-12-07T12:00:00Z") });
    const contradictory = { ...sampleInputs, goal: "gain" as const, intensity: "steady_loss" };
    const fitted = { ...contradictory, intensity: intensityForGoal("gain", "steady_loss") };
    expect(planTargetSave({ stored: SAMPLE_TARGETS, basis: contradictory, current: fitted })).toEqual({ kind: "keep" });
  });
});

describe("B14: confirm amounts carry thousands separators", () => {
  it("prints 2,209 kcal to 3,322 kcal", () => {
    const impact = assessGoalChange(
      dailyTargets({ calories: 2209, protein: 163, carbs: 234, fat: 69 }),
      dailyTargets({ calories: 3322, protein: 238, carbs: 361, fat: 103 }),
    );
    expect(impact.changes[0]).toBe("Daily calories: 2,209 kcal to 3,322 kcal");
  });
});
