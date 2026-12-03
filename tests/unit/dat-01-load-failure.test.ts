import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveDashboardInputs } from "@/app/app/dashboard/dashboard-data";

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
        expect(store.isMealPlanUnavailable(days, persistence)).toBe(true);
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
    expect(store.isMealPlanUnavailable(days, persistence)).toBe(false);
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
    expect(store.isMealPlanUnavailable(days, persistence)).toBe(false);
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
