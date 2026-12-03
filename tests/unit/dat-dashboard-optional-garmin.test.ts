import { describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { loadDashboardGoalContext } from "@/app/app/dashboard/dashboard-data";

type Result = { data: unknown; error: { code?: string } | null };
function fakeSupabase(results: Record<string, Result>) {
  return {
    from(table: string) {
      const chain = { select: () => chain, eq: () => chain, maybeSingle: async () => results[table] };
      return chain;
    },
  } as unknown as SupabaseClient;
}

const input = {
  userId: "user-a", date: "2026-12-03", meals: [],
  totals: { calories: 0, protein: 0, carbs: 0, fat: 0 },
  targets: { calories: 2300, protein: 150, carbs: 250, fat: 70 },
};
const noRow = { data: null, error: null };
const garminDown = { data: null, error: { code: "57P01" } };
const plan = {
  id: "goal-a", primary_goal: "lose", goal_reason: "Cut.", target_weight_kg: null, weekly_rate_kg: null,
  protein_strategy: "standard", training_priority: "general", calorie_floor: 1200, calorie_ceiling: 7000,
  macro_targets: { calories: 1800, protein: 140, carbs: 180, fat: 60 }, adaptation_policy: "conservative",
  status: "active", updated_at: "2026-12-03T12:00:00.000Z",
};
const garminRow = {
  provider: "garmin", summary_date: "2026-12-03", steps: 9000, active_calories: 800, sleep_hours: 7,
  stress_level: "low", body_battery: 70, recovery_label: null, workout_planned: null, raw_jsonb: null,
  updated_at: "2026-12-03T12:00:00.000Z",
};

describe("Today with an optional Garmin summary", () => {
  it("keeps the goal plan targets and marks Garmin unavailable when only the Garmin read errors", async () => {
    const result = await loadDashboardGoalContext(fakeSupabase({ goal_plans: { data: plan, error: null }, integration_daily_summaries: garminDown }), input);
    expect(result.unavailable).toBe(false);
    if (result.unavailable) return;
    expect(result.garmin).toBe("unavailable");
    expect(result.goalContext.targets).toEqual(plan.macro_targets);
    expect(result.goalContext.integration).toBeUndefined();
    expect(result.goalContext.dataSources).not.toContain("garmin");
  });

  it("marks Garmin available and applies its activity when the read succeeds", async () => {
    const result = await loadDashboardGoalContext(fakeSupabase({ goal_plans: { data: plan, error: null }, integration_daily_summaries: { data: garminRow, error: null } }), input);
    expect(result.unavailable).toBe(false);
    if (result.unavailable) return;
    expect(result.garmin).toBe("available");
    expect(result.goalContext.targets.calories).toBe(2100);
    expect(result.goalContext.dataSources).toContain("garmin");
  });

  it("marks Garmin available when there is simply no summary for the day", async () => {
    const result = await loadDashboardGoalContext(fakeSupabase({ goal_plans: { data: plan, error: null }, integration_daily_summaries: noRow }), input);
    expect(result).toMatchObject({ unavailable: false, garmin: "available" });
  });

  it("types the marker as either state for callers", () => {
    const states: Array<Extract<Awaited<ReturnType<typeof loadDashboardGoalContext>>, { unavailable: false }>["garmin"]> = ["available", "unavailable"];
    expect(states).toHaveLength(2);
  });

  it("works with the real supabase-js query builder", async () => {
    const reply = (status: number, body: unknown) =>
      new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    const client = (goalStatus: number) => createClient("http://127.0.0.1:9", "anon", { global: { fetch: async (url: RequestInfo | URL) =>
      String(url).includes("goal_plans")
        ? reply(goalStatus, goalStatus === 200 ? plan : { code: "57P01", message: "down" })
        : reply(503, { code: "57P01", message: "down" }) } });
    expect(await loadDashboardGoalContext(client(200), input)).toMatchObject({
      unavailable: false, garmin: "unavailable", goalContext: { targets: plan.macro_targets },
    });
    expect(await loadDashboardGoalContext(client(503), input)).toEqual({ unavailable: true });
  });

  it("still returns unavailable when the required goal_plans read errors, with or without Garmin", async () => {
    for (const garmin of [noRow, garminDown]) {
      const supabase = fakeSupabase({ goal_plans: { data: null, error: { code: "57P01" } }, integration_daily_summaries: garmin });
      expect(await loadDashboardGoalContext(supabase, input)).toEqual({ unavailable: true });
    }
  });
});
