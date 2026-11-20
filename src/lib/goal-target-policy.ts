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
