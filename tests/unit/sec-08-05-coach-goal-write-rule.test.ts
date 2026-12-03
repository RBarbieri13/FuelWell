import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import "@/lib/coach/tools";
import { getTool } from "@/lib/coach/registry";
import { persistGoalPlan } from "@/lib/coach/persistence";
import type { ToolRunResult } from "@/lib/coach/types";
import type { GoalPlan } from "@/lib/goal-context";
import { goalPlanSchema } from "@/lib/goal-target-policy";
import { makeCtx } from "./helpers";

vi.mock("@/lib/coach/service-client", () => ({ createCoachServiceClient: () => ({}) }));

type Macros = GoalPlan["macroTargets"];

const plan = (macroTargets: Macros, id = "stored-plan"): GoalPlan => ({
  id, primaryGoal: "maintain", goalReason: "Stored before the energy rule.", proteinStrategy: "standard",
  trainingPriority: "general", calorieFloor: 1200, calorieCeiling: 7000, macroTargets,
  adaptationPolicy: "conservative", status: "active", updatedAt: "2026-11-01T12:00:00.000Z",
});

// 2000 kcal against 2185 kcal of macros.
const consistent = plan({ calories: 2000, protein: 150, carbs: 250, fat: 65 });
// Saved before the rule: 7000 kcal against 1805 kcal of macros, a gap of 0.742.
const legacy = plan({ calories: 7000, protein: 100, carbs: 250, fat: 45 }, "legacy-plan");
// The contradiction named in the gap: 1200 kcal against 7050 kcal of macros.
const contradiction = { target_calories: 1200, target_protein: 400, target_carbs: 800, target_fat: 250 };

const update = getTool("update_goal_plan")!;
const propose = getTool("propose_target_change")!;
const errorOf = (result: ToolRunResult) => (result.modelResult as { error?: string }).error;
const savedPlan = (result: ToolRunResult) => {
  const mutation = result.mutations?.[0];
  return mutation?.kind === "set_goal_plan" ? mutation.plan : undefined;
};

function expectExplained(message: string | undefined, numbers: number[]) {
  expect(message).toBeTypeOf("string");
  for (const value of numbers) expect(message).toContain(String(value));
  expect(message).toMatch(/kcal/);
  expect(message).toMatch(/together/);
  // Arithmetic only: no database text and no health claim.
  expect(message).not.toMatch(/constraint|violat|sqlstate|goal_plans|\[\{|unsafe|dangerous|unhealthy|medical|diagnos|risk/i);
}

describe("update_goal_plan checks the merged plan against the energy rule", () => {
  const propose1 = (stored: GoalPlan, input: Record<string, unknown>) =>
    update.confirmationTarget?.(update.schema.parse(input), makeCtx({ goalPlan: stored }).ctx);
  type Proposal = ReturnType<typeof propose1>;
  const labelOf = (proposal: Proposal) => (proposal && "label" in proposal ? proposal.label : undefined);
  const refusalOf = (proposal: Proposal) => (proposal && "refusal" in proposal ? proposal.refusal : undefined);
  const run = async (stored: GoalPlan, input: Record<string, unknown>) =>
    update.run(update.schema.parse(input), makeCtx({ goalPlan: stored }).ctx);

  it("accepts a consistent plan for review and for saving", async () => {
    const input = { target_calories: 2400, target_protein: 180, target_carbs: 260, target_fat: 80 };
    expect(labelOf(propose1(consistent, input))).toContain("Apply goal changes?");
    const result = await run(consistent, input);
    expect(result.persisted).toBe(true);
    expect(savedPlan(result)?.macroTargets).toEqual({ calories: 2400, protein: 180, carbs: 260, fat: 80 });
  });

  it("refuses a contradictory full plan with the numbers, before review and before saving", async () => {
    expectExplained(refusalOf(propose1(consistent, contradiction)), [400, 800, 250, 7050, 1200, 5850]);
    const result = await run(consistent, contradiction);
    expect(result.persisted).toBe(false);
    expect(result.mutations).toBeUndefined();
    expect(result.artifact).toBeUndefined();
    expectExplained(errorOf(result), [400, 800, 250, 7050, 1200, 5850]);
  });

  // A refused review carries the numbers itself. The description still names
  // the tool that takes all four targets, which is how the model repairs them.
  it("tells the model where a refused review gets its numbers", () => {
    expect(update.description).toMatch(/propose_target_change with all four targets/);
  });

  it("refuses a partial edit that leaves an older inconsistent plan inconsistent", async () => {
    for (const input of [{ target_protein: 120 }, { goal_reason: "Only the reason changes." }]) {
      expect(refusalOf(propose1(legacy, input))).toContain("Not saved, because these targets do not agree.");
      const result = await run(legacy, input);
      expect(result.persisted).toBe(false);
      expect(result.mutations).toBeUndefined();
      const protein = "target_protein" in input ? 120 : 100;
      const energy = protein * 4 + 250 * 4 + 45 * 9;
      expectExplained(errorOf(result), [protein, 250, 45, energy, 7000, 7000 - energy]);
    }
  });

  it("accepts a partial edit that makes the merged plan consistent and leaves the other targets alone", async () => {
    expect(labelOf(propose1(legacy, { target_calories: 2000 }))).toContain("2000");
    const calories = await run(legacy, { target_calories: 2000 });
    expect(calories.persisted).toBe(true);
    expect(savedPlan(calories)?.macroTargets).toEqual({ calories: 2000, protein: 100, carbs: 250, fat: 45 });

    // Protein alone can be enough: 2205 kcal against 7000 is a gap of 0.685.
    expect(labelOf(propose1(legacy, { target_protein: 200 }))).toContain("200");
    const protein = await run(legacy, { target_protein: 200 });
    expect(savedPlan(protein)?.macroTargets).toEqual({ calories: 7000, protein: 200, carbs: 250, fat: 45 });
  });

  it("still loads an older inconsistent plan for reading", async () => {
    const { ctx } = makeCtx({ goalPlan: legacy });
    for (const name of ["get_goal_plan", "explain_goal_progress", "get_weekly_goal_review"]) {
      const result = await getTool(name)!.run({}, ctx);
      expect(errorOf(result)).toBeUndefined();
      expect(result.artifact).toBeDefined();
    }
    const shown = await getTool("get_goal_plan")!.run({}, ctx);
    expect((shown.modelResult as { goalPlan: GoalPlan }).goalPlan.macroTargets).toEqual(legacy.macroTargets);
  });

  it("keeps the floor and ceiling refusal ahead of the energy rule", async () => {
    const stored = { ...consistent, calorieFloor: 1500 };
    const input = { ...contradiction, target_calories: 1300 };
    // A throw here ended the whole Coach turn, so the range rule now answers with its numbers.
    const refusal = refusalOf(propose1(stored, input));
    expect(refusal).toMatch(/^Not saved, because a daily calorie target of 1300 kcal is outside this plan's range of 1500 to 7000 kcal\./);
    expect(refusal).toContain("No target was changed.");
    expect(refusal).not.toMatch(/do not agree|constraint|violat|sqlstate|goal_plans|\[\{|unsafe|dangerous|unhealthy|medical|diagnos|risk/i);
    const result = await run(stored, input);
    expect(errorOf(result)).toBe(refusal);
    expect(result.persisted).toBe(false);
    expect(result.mutations).toBeUndefined();
  });

  it("refuses a value outside the accepted limits without throwing", async () => {
    const outOfBounds = { ...consistent, calorieFloor: 1000 };
    const refusal = refusalOf(propose1(outOfBounds, { goal_reason: "Rename only" }));
    expect(refusal).toBe("Not saved, because one of these goal values is outside what FuelWell accepts. No target was changed.");
    expect(errorOf(await run(outOfBounds, { goal_reason: "Rename only" }))).toBe(refusal);
  });
});

describe("propose_target_change checks the proposed plan against the energy rule", () => {
  const evidence = { reason: "Several training days need more fuel.", evidence: ["Seven logged days."] };
  const run = async (stored: GoalPlan, targets: Record<string, number>) =>
    propose.run(propose.schema.parse({ ...targets, ...evidence }), makeCtx({ goalPlan: stored }).ctx);

  it("accepts a consistent proposal", async () => {
    const result = await run(consistent, { target_calories: 2400, target_protein: 180, target_carbs: 260, target_fat: 80 });
    expect(errorOf(result)).toBeUndefined();
    expect(result.artifact?.type).toBe("target_change_proposal");
  });

  it("refuses a contradictory proposal with the numbers and shows no approval card", async () => {
    const result = await run(consistent, contradiction);
    expect(result.persisted).toBe(false);
    expect(result.mutations).toBeUndefined();
    expect(result.artifact).toBeUndefined();
    expectExplained(errorOf(result), [400, 800, 250, 7050, 1200, 5850]);
  });

  it("always takes all four targets, so an older inconsistent plan is judged on the proposal alone", async () => {
    expect(propose.schema.safeParse({ target_protein: 120, ...evidence }).success).toBe(false);

    const stillInconsistent = await run(legacy, { target_calories: 7000, target_protein: 120, target_carbs: 250, target_fat: 45 });
    expect(stillInconsistent.artifact).toBeUndefined();
    expectExplained(errorOf(stillInconsistent), [120, 250, 45, 1885, 7000, 5115]);

    const repaired = await run(legacy, { target_calories: 2000, target_protein: 100, target_carbs: 250, target_fat: 45 });
    expect(errorOf(repaired)).toBeUndefined();
    expect(repaired.artifact?.type).toBe("target_change_proposal");
  });

  it("still reads an older inconsistent plan as the current targets", async () => {
    const result = await run(legacy, { target_calories: 2400, target_protein: 180, target_carbs: 260, target_fat: 80 });
    expect((result.artifact as unknown as { currentTargets: Macros }).currentTargets).toEqual(legacy.macroTargets);
  });
});

describe("persistGoalPlan checks the plan it is about to write against the energy rule", () => {
  const client = () => {
    const rpc = vi.fn().mockResolvedValue({ data: "saved-id", error: null });
    return { rpc, supabase: { rpc } as unknown as SupabaseClient };
  };
  const before = {
    profile: { calories: 2000, protein: 150, carbs: 250, fat: 65 }, onboardingComplete: true, plan: null, firstTargetWrite: false,
  };
  const write = (key: string) => ({ before, confirmed: false, key });

  it("writes a consistent plan", async () => {
    const { rpc, supabase } = client();
    await expect(persistGoalPlan(supabase, "user-1", consistent, "test", write("key-1"))).resolves.toEqual({ ...consistent, id: "saved-id" });
    expect(rpc).toHaveBeenCalledWith("save_goal_with_history", expect.objectContaining({ p_owner: "user-1", p_goal: consistent }));
    expect(rpc).toHaveBeenCalledWith("save_goal_with_history", {
      p_owner: "user-1", p_goal: consistent, p_before: before, p_confirmed: false, p_reason: "test", p_key: "key-1",
    });
  });

  it("reports the database's two refusals as such, and any other failure as before", async () => {
    const refusing = (code?: string) => {
      const rpc = vi.fn().mockResolvedValue({ data: null, error: { code, message: "refused" } });
      return { rpc } as unknown as SupabaseClient;
    };
    await expect(persistGoalPlan(refusing("FWG01"), "user-1", consistent, "test", write("key-1")))
      .rejects.toMatchObject({ name: "GoalWriteRefusedError", refusal: "changed" });
    await expect(persistGoalPlan(refusing("FWG02"), "user-1", consistent, "test", { before, confirmed: true, key: "key-1" }))
      .rejects.toMatchObject({ name: "GoalWriteRefusedError", refusal: "used" });
    await expect(persistGoalPlan(refusing("42501"), "user-1", consistent, "test", write("key-1")))
      .rejects.toThrow("Unable to save the goal and its history.");
  });

  it("refuses a contradictory plan with the rule's own message and makes no database call", async () => {
    const { rpc, supabase } = client();
    const contradictory = plan({ calories: 1200, protein: 400, carbs: 800, fat: 250 });
    await expect(persistGoalPlan(supabase, "user-1", contradictory, "test", write("key-1")))
      .rejects.toThrow(/add up to the daily calorie target/);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses an older plan resubmitted with one field changed until its targets agree", async () => {
    const { rpc, supabase } = client();
    const stillInconsistent = { ...legacy, macroTargets: { ...legacy.macroTargets, protein: 120 } };
    await expect(persistGoalPlan(supabase, "user-1", stillInconsistent, "test", write("key-1")))
      .rejects.toThrow(/add up to the daily calorie target/);
    expect(rpc).not.toHaveBeenCalled();

    const repaired = { ...legacy, macroTargets: { ...legacy.macroTargets, calories: 2000 } };
    await expect(persistGoalPlan(supabase, "user-1", repaired, "test", write("key-2"))).resolves.toMatchObject({ id: "saved-id" });
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("leaves the read schema able to load an older inconsistent plan", () => {
    expect(goalPlanSchema.safeParse(legacy).success).toBe(true);
  });
});
