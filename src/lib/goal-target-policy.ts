import { z } from "zod";

// Product limits shared by calculated and manually entered daily goals.
export const goalLimits = {
  calories: [1200, 7000], floor: [1200, 5000], protein: [40, 400], carbs: [40, 800], fat: [20, 250],
} as const;

type Limit = keyof typeof goalLimits;
export function clampGoal(value: number, limit: Limit): number {
  const [min, max] = goalLimits[limit];
  return Math.max(min, Math.min(max, Math.round(value)));
}

function bounded(limit: Limit) {
  return z.number().int().min(goalLimits[limit][0]).max(goalLimits[limit][1]);
}

export const calorieFloorSchema = bounded("floor");
export const targetSchemas = {
  calories: bounded("calories"), protein: bounded("protein"), carbs: bounded("carbs"), fat: bounded("fat"),
};

// Largest allowed gap between the calorie target and the energy in its macros
// (4, 4 and 9 kcal per gram), as a share of the larger of the two. Provisional,
// pending the owner's approval of health target limits. Evidence: calculateMacroTargets
// stays within 0.28 across all inputs; the widest existing fixture, a calorie edit
// that keeps old macros (7000 kcal against 2335), is 0.667; the contradiction
// 1200 kcal with 400 g, 800 g and 250 g fat is 0.83, the most any 1200 kcal plan can reach.
export const GOAL_ENERGY_TOLERANCE = 0.7;

export function macroEnergy(macros: { protein: number; carbs: number; fat: number }) {
  return macros.protein * 4 + macros.carbs * 4 + macros.fat * 9;
}

function energyGap(calories: number, energy: number) {
  return Math.abs(energy - calories) / Math.max(energy, calories);
}

export const goalPlanSchema = z.object({
  id: z.string().min(1).max(128),
  primaryGoal: z.enum(["lose", "maintain", "gain", "perform", "recomp", "custom"]),
  goalReason: z.string().max(220),
  targetWeightKg: z.number().min(35).max(300).optional(),
  weeklyRateKg: z.number().min(0).max(1.5).optional(),
  proteinStrategy: z.enum(["standard", "high-protein", "performance", "recovery"]),
  trainingPriority: z.enum(["strength", "endurance", "hybrid", "general"]),
  calorieFloor: calorieFloorSchema,
  calorieCeiling: targetSchemas.calories,
  macroTargets: z.object(targetSchemas),
  adaptationPolicy: z.literal("conservative"),
  status: z.enum(["active", "paused", "completed"]),
  updatedAt: z.iso.datetime({ offset: true }),
}).refine(plan => plan.calorieFloor <= plan.macroTargets.calories && plan.macroTargets.calories <= plan.calorieCeiling, {
  message: "Daily calories must be within the goal plan’s floor and ceiling.",
});

// Plans already stored (in goal_plans or in a preview browser) were saved
// before the energy rule existed, so reading one must never fail on it: only
// writers call this stricter schema.
export const goalPlanWriteSchema = goalPlanSchema.superRefine((plan, context) => {
  const { calories, protein, carbs, fat } = plan.macroTargets;
  if (plan.calorieFloor > calories || calories > plan.calorieCeiling) return;
  if (energyGap(calories, macroEnergy({ protein, carbs, fat })) > GOAL_ENERGY_TOLERANCE) {
    context.addIssue({
      code: "custom", path: ["macroTargets"],
      message: "Protein, carbs and fat must roughly add up to the daily calorie target.",
    });
  }
});
