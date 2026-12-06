import { integrationSummarySchema } from "@/lib/goal-integration-schema";
import { z } from "zod";
import { nutritionSources, sumMeals } from "@/lib/fuelwell-data";
import { buildDailyGoalContext } from "@/lib/goal-context";
import { goalPlanSchema, targetSchemas } from "@/lib/goal-target-policy";

const id = z.string().min(1).max(300);
const label = z.string().max(300);
const quantity = z.number().nonnegative().max(1_000_000);
const date = z.iso.date();
const timestamp = z.iso.datetime({ offset: true });
const names = z.array(label).max(200);
const totals = z.object({ calories: quantity, protein: quantity, carbs: quantity, fat: quantity });
const meal = z.object({
  id, name: label, mealType: z.enum(["breakfast", "lunch", "dinner", "snack"]), loggedAt: timestamp,
  items: z.array(totals.extend({ id, name: label, servings: quantity, nutritionSource: z.enum(nutritionSources).optional() })).max(100),
});
const workout = z.object({
  id, name: label, category: label, durationMin: quantity, loggedAt: timestamp,
  calories: quantity.optional(), distanceMiles: quantity.optional(), met: quantity.optional(),
  source: z.enum(["coach", "database", "manual_activity", "manual_edit"]).optional(),
  exercises: z.array(z.object({
    name: label, sets: quantity.optional(), reps: quantity.optional(), weightKg: quantity.optional(),
  })).max(100).optional(),
  notes: z.string().max(10_000).optional(),
});

export const previewSnapshotSchema = z.object({
  date, meals: z.array(meal).max(200), totals, targets: z.object(targetSchemas),
  workouts: z.array(workout).max(200),
  grocery: z.array(z.object({ id, name: label, checked: z.boolean(), quantity: label.optional(), have: z.boolean().optional() })).max(500),
  bodyLog: z.array(z.object({
    date, weightKg: quantity.optional(), mood: z.number().int().min(1).max(5).optional(), waterMl: quantity.optional(),
  })).max(2000),
  preferences: z.object({
    diets: names, allergies: names, likes: names, dislikes: names, units: z.enum(["metric", "imperial"]).optional(),
  }),
  profile: z.object({
    displayName: label.optional(), goal: label.optional(), activityLevel: label.optional(),
    dietaryPreference: label.optional(), weightKg: quantity.optional(), heightCm: quantity.optional(),
  }),
  goalPlan: goalPlanSchema.optional(), integration: integrationSummarySchema.optional(),
}).refine(snapshot => {
  const expected = sumMeals(snapshot.meals);
  return (Object.keys(expected) as (keyof typeof expected)[]).every(key => snapshot.totals[key] === expected[key]);
}, { message: "Preview totals must match the included meals." }).transform(snapshot => ({
  ...snapshot,
  // The browser's nested guidance and facts are derived again from the parsed records.
  goalContext: buildDailyGoalContext(snapshot),
}));
