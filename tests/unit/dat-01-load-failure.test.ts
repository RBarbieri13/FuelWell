import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadDashboardGoalContext, resolveDashboardInputs } from "@/app/app/dashboard/dashboard-data";
import { mealPlanView, type MealPlanPersistence } from "@/lib/use-meal-plan";

class MemoryStorage {
  private values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  get length() { return this.values.size; }
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetModules();
});

describe("meal plan load failure is not an empty plan", () => {
  for (const identity of [{ mode: "authenticated", userId: "user-a" }, { mode: "preview" }] as const) {
    for (const [label, fetchMock] of [
      ["a rejected request", () => vi.fn().mockRejectedValue(new TypeError("network down"))],
      ["an HTTP 500", () => vi.fn().mockResolvedValue(new Response("{}", { status: 500 }))],
    ] as const) {
      it(`${identity.mode} identity with ${label} ends unavailable, empty and unseeded`, async () => {
        vi.stubGlobal("window", { localStorage: new MemoryStorage() });
        vi.stubGlobal("fetch", fetchMock());
        const store = await import("@/lib/use-meal-plan");
        store.resetMealPlanForIdentity(identity);
        expect(await store.initializeMealPlan()).toBe(false);
        const { days, persistence } = store.getMealPlanSnapshot();
        expect(days).toEqual([]);
        expect(persistence).toMatchObject({ status: "error", mode: "unknown" });
        expect(persistence.error).toBeTruthy();
        expect(store.mealPlanView(days, persistence)).toBe("unavailable");
      });
    }
  }

  it("keeps a genuinely empty authenticated account distinct from a failure", async () => {
    vi.stubGlobal("window", { localStorage: new MemoryStorage() });
    const store = await import("@/lib/use-meal-plan");
    store.resetMealPlanForIdentity({ mode: "authenticated", userId: "user-a" });
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => new Response(JSON.stringify({
      signedIn: true, userId: "user-a", weekStart: store.getMealPlanSnapshot().persistence.weekStart, days: [],
    }), { status: 200, headers: { "content-type": "application/json" } })));
    expect(await store.initializeMealPlan()).toBe(true);
    const { days, persistence } = store.getMealPlanSnapshot();
    expect(days).toEqual([]);
    expect(store.mealPlanView(days, persistence)).not.toBe("unavailable");
  });

  it("recovers when the retry succeeds", async () => {
    vi.stubGlobal("window", { localStorage: new MemoryStorage() });
    const fetchMock = vi.fn().mockRejectedValueOnce(new TypeError("offline"));
    vi.stubGlobal("fetch", fetchMock);
    const store = await import("@/lib/use-meal-plan");
    store.resetMealPlanForIdentity({ mode: "preview" });
    expect(await store.initializeMealPlan()).toBe(false);
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ signedIn: false, days: [] }), {
      status: 200, headers: { "content-type": "application/json" },
    }));
    expect(await store.initializeMealPlan()).toBe(true);
    const { days, persistence } = store.getMealPlanSnapshot();
    expect(store.mealPlanView(days, persistence)).not.toBe("unavailable");
  });
});

describe("meal plan view never offers a plan-writing control before a load succeeds", () => {
  const persistence = (patch: Partial<MealPlanPersistence>): MealPlanPersistence => ({
    mode: "unknown", status: "idle", userId: null, weekStart: "2026-11-30", error: null, ...patch,
  });
  const day = { id: "mon", label: "Mon", date: "Nov 30", iso: "2026-11-30", focus: "Training", meals: [] };

  it("decides each load state", () => {
    expect(mealPlanView([], persistence({ status: "idle" }))).toBe("loading");
    expect(mealPlanView([], persistence({ status: "loading" }))).toBe("loading");
    // A retry after a failure: the error is cleared and the mode is still unknown.
    expect(mealPlanView([], persistence({ status: "loading", error: null }))).toBe("loading");
    expect(mealPlanView([], persistence({ status: "error", error: "offline" }))).toBe("unavailable");
    expect(mealPlanView([], persistence({ mode: "authenticated", status: "saved", userId: "user-a" }))).toBe("empty");
    expect(mealPlanView([], persistence({ mode: "preview", status: "saved" }))).toBe("empty");
    expect(mealPlanView([day], persistence({ mode: "authenticated", status: "saved", userId: "user-a" }))).toBe("plan");
  });

  it("shows the retry state, not the Start button, while a retry is loading", async () => {
    vi.stubGlobal("window", { localStorage: new MemoryStorage() });
    let finish!: (response: Response) => void;
    vi.stubGlobal("fetch", vi.fn()
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockReturnValueOnce(new Promise<Response>(resolve => { finish = resolve; })));
    const store = await import("@/lib/use-meal-plan");
    store.resetMealPlanForIdentity({ mode: "authenticated", userId: "user-a" });
    expect(await store.initializeMealPlan()).toBe(false);
    const retry = store.initializeMealPlan();
    const { days, persistence: during } = store.getMealPlanSnapshot();
    expect(store.mealPlanView(days, during)).toBe("loading");
    finish(new Response("{}", { status: 500 }));
    expect(await retry).toBe(false);
  });
});

describe("the meal plan store never saves over a load that failed or has not finished", () => {
  const saved = (weekStart: string) => [{
    id: "mon", label: "Mon", date: "Nov 30", iso: weekStart, focus: "Saved week",
    meals: [{ slot: "Breakfast" as const, title: "Saved oats", calories: 420, protein: 31, prep: "10 min", status: "planned" as const }],
  }];

  it("refuses a starter plan while the load is in flight, then shows the saved week", async () => {
    vi.stubGlobal("window", { localStorage: new MemoryStorage() });
    let finish!: (response: Response) => void;
    const fetchMock = vi.fn().mockReturnValueOnce(new Promise<Response>(resolve => { finish = resolve; }));
    vi.stubGlobal("fetch", fetchMock);
    const store = await import("@/lib/use-meal-plan");
    store.resetMealPlanForIdentity({ mode: "authenticated", userId: "user-a" });
    const loading = store.initializeMealPlan();
    const write = store.createStarterMealPlan();
    const { weekStart } = store.getMealPlanSnapshot().persistence;
    finish(new Response(JSON.stringify({ signedIn: true, userId: "user-a", weekStart, days: saved(weekStart) }), {
      status: 200, headers: { "content-type": "application/json" },
    }));
    expect(await loading).toBe(true);
    expect((await write).ok).toBe(false);
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "PUT")).toEqual([]);
    expect(store.getMealPlanSnapshot().days[0].focus).toBe("Saved week");
  });

  it("refuses any plan write after a failed load", async () => {
    vi.stubGlobal("window", { localStorage: new MemoryStorage() });
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("offline"));
    vi.stubGlobal("fetch", fetchMock);
    const store = await import("@/lib/use-meal-plan");
    store.resetMealPlanForIdentity({ mode: "authenticated", userId: "user-a" });
    expect(await store.initializeMealPlan()).toBe(false);
    fetchMock.mockClear();
    expect((await store.createStarterMealPlan()).ok).toBe(false);
    expect((await store.setPlanMeal("mon", "Breakfast", saved("2026-11-30")[0].meals[0])).ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("dashboard data loader", () => {
  const log = { data: { calories_consumed: 500, protein_consumed: 30, carbs_consumed: 40, fat_consumed: 10 }, error: null };
  const profile = { data: { calorie_target: 2100, protein_target: 150, carbs_target: 200, fat_target: 70 }, error: null };

  it("returns unavailable instead of default targets when the profile read errors", () => {
    expect(resolveDashboardInputs({ data: null, error: { code: "57P01" } }, log)).toEqual({ unavailable: true });
  });
  it("returns unavailable instead of zero totals when the daily log read errors", () => {
    expect(resolveDashboardInputs(profile, { data: null, error: { code: "57P01" } })).toEqual({ unavailable: true });
  });
  it("uses the stored targets and totals when both reads succeed", () => {
    expect(resolveDashboardInputs(profile, log)).toMatchObject({
      unavailable: false,
      profileTargets: { calories: 2100, protein: 150, carbs: 200, fat: 70 },
      fallbackTotals: { calories: 500, protein: 30, carbs: 40, fat: 10 },
    });
  });
  it("still treats an account with no profile row and no log as new, not failed", () => {
    expect(resolveDashboardInputs({ data: null, error: { code: "PGRST116" } }, { data: null, error: null }))
      .toMatchObject({ unavailable: false, fallbackTotals: { calories: 0 } });
  });
});

describe("dashboard goal plan read", () => {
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
  const plan = {
    id: "goal-a", primary_goal: "lose", goal_reason: "Cut.", target_weight_kg: null, weekly_rate_kg: null,
    protein_strategy: "standard", training_priority: "general", calorie_floor: 1200, calorie_ceiling: 7000,
    macro_targets: { calories: 1800, protein: 140, carbs: 180, fat: 60 }, adaptation_policy: "conservative",
    status: "active", updated_at: "2026-12-03T12:00:00.000Z",
  };

  it("returns unavailable instead of profile targets when the goal_plans read errors", async () => {
    const supabase = fakeSupabase({ goal_plans: { data: null, error: { code: "57P01" } }, integration_daily_summaries: noRow });
    expect(await loadDashboardGoalContext(supabase, input)).toEqual({ unavailable: true });
  });

  it("uses the profile targets when the account has no active goal plan", async () => {
    const result = await loadDashboardGoalContext(fakeSupabase({ goal_plans: noRow, integration_daily_summaries: noRow }), input);
    expect(result.unavailable).toBe(false);
    if (!result.unavailable) expect(result.goalContext.targets).toEqual(input.targets);
  });

  it("uses the active goal plan targets when the read succeeds", async () => {
    const result = await loadDashboardGoalContext(fakeSupabase({ goal_plans: { data: plan, error: null }, integration_daily_summaries: noRow }), input);
    expect(result.unavailable).toBe(false);
    if (!result.unavailable) expect(result.goalContext.targets.calories).toBe(1800);
  });

  it("keeps the plan targets and marks only Garmin unavailable when the integration summary read errors", async () => {
    const supabase = fakeSupabase({ goal_plans: { data: plan, error: null }, integration_daily_summaries: { data: null, error: { code: "57P01" } } });
    expect(await loadDashboardGoalContext(supabase, input)).toMatchObject({
      unavailable: false, garmin: "unavailable", goalContext: { targets: plan.macro_targets, integration: undefined },
    });
  });
});
