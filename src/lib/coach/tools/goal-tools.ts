import {
  calorieFloorSchema, GOAL_ENERGY_TOLERANCE, goalPlanSchema, goalPlanWriteSchema, macroEnergy, targetSchemas,
} from "@/lib/goal-target-policy";
import { z } from "zod";
import { registerTools } from "../registry";
import type { CoachToolDef } from "../types";
import {
  buildDailyGoalContext,
  buildDefaultGoalPlan,
  adaptTargetsForIntegration,
  type GoalPlan,
} from "@/lib/goal-context";

function tool<S extends z.ZodTypeAny>(def: CoachToolDef<S>): CoachToolDef {
  return def as unknown as CoachToolDef;
}

const primaryGoal = z.enum(["lose", "maintain", "gain", "perform", "recomp", "custom"]);
const proteinStrategy = z.enum(["standard", "high-protein", "performance", "recovery"]);
const trainingPriority = z.enum(["strength", "endurance", "hybrid", "general"]);

function activeGoal(ctx: { snapshot: { goalPlan?: GoalPlan; profile?: { goal?: string }; targets: GoalPlan["macroTargets"] } }) {
  return ctx.snapshot.goalPlan ?? buildDefaultGoalPlan({
    goal: ctx.snapshot.profile?.goal,
    targets: ctx.snapshot.targets,
  });
}

function contextFor(ctx: Parameters<CoachToolDef["run"]>[1]) {
  return buildDailyGoalContext({
    date: ctx.snapshot.date,
    meals: ctx.snapshot.meals,
    totals: ctx.snapshot.totals,
    targets: ctx.snapshot.targets,
    profile: ctx.snapshot.profile,
    goalPlan: ctx.snapshot.goalPlan,
    integration: ctx.snapshot.integration,
  });
}

const goalUpdateSchema = z.object({
  primary_goal: primaryGoal.optional(),
  goal_reason: z.string().max(220).optional(),
  target_weight_kg: z.number().min(35).max(300).optional(),
  weekly_rate_kg: z.number().min(0).max(1.5).optional(),
  protein_strategy: proteinStrategy.optional(),
  training_priority: trainingPriority.optional(),
  calorie_floor: calorieFloorSchema.optional(),
  calorie_ceiling: targetSchemas.calories.optional(),
  target_calories: targetSchemas.calories.optional(),
  target_protein: targetSchemas.protein.optional(),
  target_carbs: targetSchemas.carbs.optional(),
  target_fat: targetSchemas.fat.optional(),
});

function proposedGoal(current: GoalPlan, input: z.infer<typeof goalUpdateSchema>): GoalPlan {
  return {
    ...current,
    primaryGoal: input.primary_goal ?? current.primaryGoal,
    goalReason: input.goal_reason ?? current.goalReason,
    targetWeightKg: input.target_weight_kg ?? current.targetWeightKg,
    weeklyRateKg: input.weekly_rate_kg ?? current.weeklyRateKg,
    proteinStrategy: input.protein_strategy ?? current.proteinStrategy,
    trainingPriority: input.training_priority ?? current.trainingPriority,
    calorieFloor: input.calorie_floor ?? current.calorieFloor,
    calorieCeiling: input.calorie_ceiling ?? current.calorieCeiling,
    macroTargets: {
      calories: input.target_calories ?? current.macroTargets.calories,
      protein: input.target_protein ?? current.macroTargets.protein,
      carbs: input.target_carbs ?? current.macroTargets.carbs,
      fat: input.target_fat ?? current.macroTargets.fat,
    },
  };
}

// A change the plan's own rules reject is answered with the numbers, never thrown:
// a throw here would end the whole Coach turn with nothing said to the member.
function rangeRefusal(plan: GoalPlan): string | null {
  const { calories } = plan.macroTargets;
  if (plan.calorieFloor <= calories && calories <= plan.calorieCeiling) return null;
  return "Not saved, because a daily calorie target of " + calories + " kcal is outside this plan's range of "
    + plan.calorieFloor + " to " + plan.calorieCeiling + " kcal. No target was changed. "
    + "Change the calorie floor or ceiling in the same request, or choose a target inside the range.";
}

function goalChange(current: GoalPlan, input: z.infer<typeof goalUpdateSchema>): { plan: GoalPlan } | { refusal: string } {
  const proposed = proposedGoal(current, input);
  const refusal = rangeRefusal(proposed);
  if (refusal) return { refusal };
  const parsed = goalPlanSchema.safeParse(proposed);
  if (!parsed.success) {
    return { refusal: "Not saved, because one of these goal values is outside what FuelWell accepts. No target was changed." };
  }
  const energy = energyRefusal(parsed.data);
  return energy ? { refusal: energy } : { plan: parsed.data };
}

// The energy rule is applied to the whole plan a tool would save or propose,
// never to the stored plan it starts from: a plan saved before the rule must
// still load, and a change is refused only while the result still breaks it.
// Refusing with the numbers lets the next request set every target together;
// the other targets are never adjusted to make a partial change fit.
function energyRefusal(plan: GoalPlan): string | null {
  if (goalPlanWriteSchema.safeParse(plan).success) return null;
  const { calories, protein, carbs, fat } = plan.macroTargets;
  const energy = macroEnergy({ protein, carbs, fat });
  return "Not saved, because these targets do not agree. Protein " + protein + " g, carbs " + carbs + " g and fat " + fat
    + " g add up to " + energy + " kcal at 4, 4 and 9 kcal per gram, but the daily calorie target is " + calories
    + " kcal. They are " + Math.abs(energy - calories) + " kcal apart, and the most allowed is "
    + Math.round(GOAL_ENERGY_TOLERANCE * 100) + "% of the larger number. No target was changed. "
    + "Set calories, protein, carbs and fat together so they agree.";
}

registerTools([
  tool({
    name: "get_goal_plan",
    description:
      "Read the user's active goal plan, current targets, today's logged progress, and connected platform context before making goal-based recommendations.",
    schema: z.object({}),
    run: (_input, ctx) => {
      const daily = contextFor(ctx);
      return {
        persisted: false,
        modelResult: daily,
        artifact: {
          id: ctx.newArtifactId(),
          type: "goal_progress",
          goalPlan: daily.goalPlan,
          remaining: daily.remaining,
          guidance: daily.guidance,
          dataSources: daily.dataSources,
          integration: daily.integration,
        },
      };
    },
  }),
  tool({
    name: "update_goal_plan",
    destructive: true,
    confirmationTarget: (input, ctx) => {
      const goal = activeGoal(ctx);
      const change = goalChange(goal, input);
      if ("refusal" in change) return change;
      const updated = change.plan;
      const changes = Object.entries(input).map(([field, value]) => field.replaceAll("_", " ") + " → " + String(value));
      if (!changes.length) return null;
      const state = goal.id.startsWith("goal-default") ? { ...goal, updatedAt: undefined } : goal;
      return { state, label: "Apply goal changes? " + changes.join(", ") + ". Daily range " + updated.calorieFloor + "–" + updated.calorieCeiling + " kcal." };
    },
    description:
      "Update the active goal plan after the user explicitly asks to change their goal. Use conservative bounds; do not change targets as a hidden side effect. The plan as it would be saved, including targets this call leaves alone, must keep protein, carbs and fat (4, 4 and 9 kcal per gram) roughly in line with calories. If a change is refused without a reason, call propose_target_change with all four targets to get the numbers that disagree.",
    schema: goalUpdateSchema,
    run: (input, ctx) => {
      const change = goalChange(activeGoal(ctx), input);
      if ("refusal" in change) return { persisted: false, modelResult: { error: change.refusal } };
      const next = change.plan;
      if (next.id.startsWith("goal-default")) next.id = crypto.randomUUID();
      next.updatedAt = new Date().toISOString();
      return {
        persisted: true,
        modelResult: { goalPlan: next, audit: "goal_plan_updated" },
        mutations: [{ kind: "set_goal_plan", plan: next }],
        artifact: {
          id: ctx.newArtifactId(),
          type: "goal_progress",
          goalPlan: next,
          remaining: contextFor({ ...ctx, snapshot: { ...ctx.snapshot, goalPlan: next } }).remaining,
          guidance: {
            headline: "Goal updated.",
            nextMeal: "Future meal guidance will use this goal plan.",
            sourceNote: "Target changes are auditable goal events for signed-in users.",
          },
          dataSources: ctx.snapshot.goalContext?.dataSources ?? ["user_entered", "database"],
          integration: ctx.snapshot.integration,
        },
      };
    },
  }),
  tool({
    name: "explain_goal_progress",
    description:
      "Explain how today's meals and platform context map to the active goal. Use source notes and avoid shame phrasing.",
    schema: z.object({ detail: z.boolean().optional() }),
    run: (input, ctx) => {
      const daily = contextFor(ctx);
      return {
        persisted: false,
        modelResult: {
          goal: daily.goalPlan.primaryGoal,
          remaining: daily.remaining,
          targets: daily.targets,
          totals: daily.totals,
          guidance: daily.guidance,
          detail: input.detail ? daily : undefined,
        },
        artifact: {
          id: ctx.newArtifactId(),
          type: "goal_progress",
          goalPlan: daily.goalPlan,
          remaining: daily.remaining,
          guidance: daily.guidance,
          dataSources: daily.dataSources,
          integration: daily.integration,
        },
      };
    },
  }),
  tool({
    name: "adapt_today_target",
    description:
      "Preview today's target adaptation from connected activity/recovery context. This proposes guidance only; persistent target changes require user approval through update_goal_plan.",
    schema: z.object({ reason: z.string().max(220).optional() }),
    run: (input, ctx) => {
      const daily = contextFor(ctx);
      const hasPlatform =
        daily.integration?.status === "connected" || daily.integration?.status === "preview_sample";
      return {
        persisted: false,
        modelResult: {
          proposed: hasPlatform,
          reason:
            input.reason ??
            (hasPlatform
              ? daily.guidance.sourceNote
              : "No connected activity platform is available, so targets remain profile-based."),
          targets: daily.targets,
          remaining: daily.remaining,
        },
        artifact: {
          id: ctx.newArtifactId(),
          type: "goal_progress",
          goalPlan: daily.goalPlan,
          remaining: daily.remaining,
          guidance: {
            headline: hasPlatform ? "Today's target is adapted." : "Today's target is profile-based.",
            nextMeal: daily.guidance.nextMeal,
            sourceNote: daily.guidance.sourceNote,
          },
          dataSources: daily.dataSources,
          integration: daily.integration,
        },
      };
    },
  }),
  tool({
    name: "get_weekly_goal_review",
    description:
      "Create a weekly goal review card from current targets, logged trend evidence, and platform context. This does not change targets.",
    schema: z.object({}),
    run: (_input, ctx) => {
      const daily = contextFor(ctx);
      const mealDays = ctx.snapshot.totals.calories > 0 ? 1 : 0;
      const platform =
        daily.integration?.status === "connected" || daily.integration?.status === "preview_sample"
          ? `${daily.integration.sourceLabel}: ${daily.integration.activeCalories ?? 0} active calories, ${daily.integration.recoveryLabel ?? "recovery unknown"}`
          : "No connected platform data this week.";
      const evidence = [
        `${ctx.snapshot.meals.length} meal${ctx.snapshot.meals.length === 1 ? "" : "s"} logged today; ${mealDays} logged day in this local review window.`,
        `${daily.remaining.calories} kcal and ${daily.remaining.protein}g protein remain against today's target.`,
        platform,
      ];
      return {
        persisted: false,
        modelResult: {
          summary: "Weekly review is ready; no target change has been applied.",
          targets: daily.targets,
          evidence,
        },
        artifact: {
          id: ctx.newArtifactId(),
          type: "weekly_goal_review",
          summary: "Review the week before changing targets.",
          targets: daily.targets,
          evidence,
          recommendation:
            "Keep targets steady unless several days show the same pattern. One unusual day should not change the plan.",
        },
      };
    },
  }),
  tool({
    name: "propose_target_change",
    description:
      "Propose a target change with evidence. This only renders an accept/decline card; accepted changes call update_goal_plan.",
    schema: z.object({
      target_calories: targetSchemas.calories,
      target_protein: targetSchemas.protein,
      target_carbs: targetSchemas.carbs,
      target_fat: targetSchemas.fat,
      reason: z.string().min(8).max(220),
      evidence: z.array(z.string().min(4).max(160)).min(1).max(4),
    }),
    run: (input, ctx) => {
      const current = activeGoal(ctx);
      const currentTargets = adaptTargetsForIntegration(current.macroTargets, ctx.snapshot.integration, current.calorieCeiling);
      const proposedTargets = {
        calories: input.target_calories,
        protein: input.target_protein,
        carbs: input.target_carbs,
        fat: input.target_fat,
      };
      const refusal = energyRefusal(goalPlanSchema.parse({ ...current, macroTargets: proposedTargets }));
      if (refusal) return { persisted: false, modelResult: { error: refusal } };
      return {
        persisted: false,
        modelResult: {
          proposedTargets,
          reason: input.reason,
          requiresUserApproval: true,
          noChangeApplied: true,
        },
        artifact: {
          id: ctx.newArtifactId(),
          type: "target_change_proposal",
          currentTargets,
          proposedTargets,
          reason: input.reason,
          evidence: input.evidence,
        },
      };
    },
  }),
]);
