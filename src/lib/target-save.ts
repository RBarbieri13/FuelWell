import type { MacroTargets } from "@/lib/fuelwell-data";
import { assessGoalChange, dailyTargets, type GoalChangeImpact } from "@/lib/goal-change-impact";
import {
  GOAL_AGGRESSIVENESS_OPTIONS,
  calculateAge,
  calculateMacroTargets,
  normalizeGoalAggressiveness,
  type ActivityLevel,
  type Gender,
  type Goal,
} from "@/lib/macros";

/** Everything the daily targets are worked out from, in the units the Targets form edits. */
export type TargetDrivers = {
  gender: Gender;
  weightLb: number;
  heightIn: number;
  dateOfBirth: string;
  activityLevel: ActivityLevel;
  goal: Goal;
  /** The intake answer "Goal aggressiveness" (setup's "How hard should the plan push?"). */
  intensity: string;
};

const DRIVER_FIELDS = ["gender", "weightLb", "heightIn", "dateOfBirth", "activityLevel", "goal", "intensity"] as const;

function fitsGoal(goal: Goal, pct: number) {
  if (goal === "lose") return pct < 0;
  if (goal === "gain") return pct > 0;
  return pct === 0;
}

/** The intensity choices that point the same way as the goal: a cut for losing, a surplus for gaining. */
export function intensityOptionsForGoal(goal: Goal) {
  return GOAL_AGGRESSIVENESS_OPTIONS.filter((option) => fitsGoal(goal, option.calorieAdjustmentPct));
}

/** Keeps an intensity that fits the goal; otherwise the goal's default, so "Gain weight" never runs on a cut. */
export function intensityForGoal(goal: Goal, intensity: string | undefined): string {
  return intensityOptionsForGoal(goal).some((option) => option.value === intensity)
    ? (intensity as string)
    : normalizeGoalAggressiveness(goal);
}

// One decimal, the precision setup stores, so Settings and setup work from the same body figures.
export function targetWeightKg(weightLb: number) {
  return Math.round(weightLb * 0.45359237 * 10) / 10;
}

export function targetHeightCm(heightIn: number) {
  return Math.round(heightIn * 2.54 * 10) / 10;
}

export function computeTargets(drivers: TargetDrivers): MacroTargets {
  return calculateMacroTargets({
    gender: drivers.gender,
    weightKg: targetWeightKg(drivers.weightLb),
    heightCm: targetHeightCm(drivers.heightIn),
    age: calculateAge(drivers.dateOfBirth),
    activityLevel: drivers.activityLevel,
    goal: drivers.goal,
    goalAggressiveness: intensityForGoal(drivers.goal, drivers.intensity),
  });
}

function sameDriver(field: (typeof DRIVER_FIELDS)[number], a: TargetDrivers, b: TargetDrivers) {
  if (field === "weightLb" || field === "heightIn") return Math.abs(Number(a[field]) - Number(b[field])) < 0.05;
  if (field === "intensity") return intensityForGoal(a.goal, a.intensity) === intensityForGoal(b.goal, b.intensity);
  return a[field] === b[field];
}

/** The driving inputs that differ between what the stored targets came from and the form. */
export function changedDrivers(basis: TargetDrivers, current: TargetDrivers): string[] {
  return DRIVER_FIELDS.filter((field) => !sameDriver(field, basis, current));
}

export type TargetSavePlan =
  | { kind: "keep" }
  | { kind: "change"; targets: MacroTargets; impact: GoalChangeImpact; changed: string[] };

/**
 * Decides what a Targets save does to the daily targets. Stored targets stay as
 * they are unless an input that drives them changed: the formula, today's age or
 * a rounding difference between setup and Settings never moves them on its own.
 * `stored` null is a first plan; `basis` null means the inputs behind the stored
 * targets are unknown, so the form's inputs are worked out afresh.
 */
export function planTargetSave(input: {
  stored: MacroTargets | null;
  basis: TargetDrivers | null;
  current: TargetDrivers;
}): TargetSavePlan {
  const changed = input.basis ? changedDrivers(input.basis, input.current) : [...DRIVER_FIELDS];
  if (input.stored && changed.length === 0) return { kind: "keep" };
  const targets = computeTargets(input.current);
  const impact = assessGoalChange(input.stored ? dailyTargets(input.stored) : null, dailyTargets(targets));
  if (impact.changes.length === 0) return { kind: "keep" };
  return { kind: "change", targets, impact, changed };
}
