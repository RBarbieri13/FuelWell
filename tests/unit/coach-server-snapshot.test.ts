import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildDailyGoalContext } from "@/lib/goal-context";
import { makeSnapshot } from "./helpers";
import { loadCoachDaySnapshot } from "@/lib/coach/server-snapshot";

const repositories = vi.hoisted(() => ({
  meals: vi.fn(), workouts: vi.fn(), groceries: vi.fn(), body: vi.fn(), goals: vi.fn(),
}));
vi.mock("@/lib/day-log-repository", () => ({ loadDayMeals: repositories.meals }));
vi.mock("@/lib/workout-log-repository", () => ({ loadWorkoutLog: repositories.workouts }));
vi.mock("@/lib/grocery-repository", () => ({ loadGroceryList: repositories.groceries }));
vi.mock("@/lib/body-log-repository", () => ({ loadBodyLog: repositories.body }));
vi.mock("@/lib/server-goal-context", () => ({ loadServerDailyGoalContext: repositories.goals }));

describe("Coach server context", () => {
  it("scopes every repository to the session owner and derives totals and targets from saved records", async () => {
    const example = makeSnapshot();
    const date = "2026-11-18";
    const row = {
      display_name: "Saved account", preferences_jsonb: { likes: ["oats"] },
      allergies: ["peanut"], calorie_target: 2100,
    };
    const chain = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), single: async () => ({ data: row, error: null }) };
    const db = { from: vi.fn(() => chain) } as unknown as SupabaseClient;
    repositories.meals.mockResolvedValue(example.meals);
    repositories.workouts.mockResolvedValue(example.workouts);
    repositories.groceries.mockResolvedValue(example.grocery);
    repositories.body.mockResolvedValue([]);
    repositories.goals.mockImplementation(async (_db, input) => buildDailyGoalContext(input));
    const result = await loadCoachDaySnapshot(db, "owner", date);
    expect(chain.eq).toHaveBeenCalledWith("id", "owner");
    expect(repositories.meals).toHaveBeenCalledWith(db, "owner", date, "UTC");
    for (const read of [repositories.workouts, repositories.groceries]) {
      expect(read).toHaveBeenCalledWith(db, "owner", date);
    }
    expect(repositories.body).toHaveBeenCalledWith(db, "owner");
    expect(repositories.goals).toHaveBeenCalledWith(db, expect.objectContaining({ userId: "owner", date, requireSuccessfulReads: true }));
    expect(result).toMatchObject({
      date, totals: example.totals, targets: { calories: 2100 }, profile: { displayName: "Saved account" },
      preferences: { likes: ["oats"], allergies: ["peanut"] },
    });
    repositories.workouts.mockRejectedValueOnce(new Error("storage offline"));
    await expect(loadCoachDaySnapshot(db, "owner", date)).rejects.toThrow("storage offline");
  });
});
