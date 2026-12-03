import { describe, expect, it } from "vitest";
import "@/lib/coach/tools";
import { getTool } from "@/lib/coach/registry";
import { buildDailyGoalContext, buildDefaultGoalPlan, buildPreviewGarminSummary } from "@/lib/goal-context";
import { goalPlanSchema } from "@/lib/goal-target-policy";
import { calculateCalorieTarget } from "@/lib/macros";
import { makeCtx, makeSnapshot } from "./helpers";

describe("daily goal targets", () => {
  const update = getTool("update_goal_plan")!;
  it("shares inclusive calorie limits between calculated goals and writes", () => {
    for (const [input, expected] of [[900, 1200], [8000, 7000]]) {
      expect(calculateCalorieTarget(input, "maintain")).toBe(expected);
      const targets = { ...makeSnapshot().targets, calories: input };
      const plan = buildDefaultGoalPlan({ targets });
      expect(goalPlanSchema.parse(plan).macroTargets.calories).toBe(expected);
      expect(update.schema.safeParse({ target_calories: input }).success).toBe(false);
    }
  });

  it("checks a partial change against the current plan before both review and execution", async () => {
    const { ctx } = makeCtx();
    const input = { target_calories: 1300 };
    // Both refuse with the plan's range instead of throwing, so the turn can explain it.
    const refused = update.confirmationTarget?.(input, ctx) as { refusal: string };
    expect(refused).toEqual({
      refusal: expect.stringMatching(/^Not saved, because a daily calorie target of 1300 kcal is outside this plan's range of \d+ to \d+ kcal\. No target was changed\./),
    });
    const ran = await update.run(input, ctx);
    expect(ran).toMatchObject({ persisted: false, modelResult: { error: refused.refusal } });
    expect(ran.mutations ?? []).toEqual([]);
    expect(update.destructive).toBe(true);
    const proposal = update.confirmationTarget?.({ ...input, calorie_floor: 1200 }, ctx);
    expect(proposal && "label" in proposal ? proposal.label : undefined).toContain("1300");
  });

  it("keeps the saved base target separate from the daily activity adjustment", () => {
    const snapshot = makeSnapshot();
    const goalPlan = { ...buildDefaultGoalPlan({ targets: snapshot.targets }), calorieCeiling: snapshot.targets.calories + 50 };
    const context = buildDailyGoalContext({ ...snapshot, goalPlan, integration: buildPreviewGarminSummary(snapshot.date) });
    expect(context.targets.calories).toBe(goalPlan.calorieCeiling);
    expect(context.goalPlan.macroTargets).toEqual(snapshot.targets);
  });
});
