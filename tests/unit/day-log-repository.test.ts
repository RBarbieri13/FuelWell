import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadDayMeals, saveMeal } from "@/lib/day-log-repository";
import type { MealRecord } from "@/lib/fuelwell-data";

type ResponseValue = { data: unknown; error: { message: string } | null };
type Call = { table: string; method: string; args: unknown[] };

function makeSupabase(responses: Record<string, ResponseValue[]>, calls: Call[]) {
  function chain(table: string) {
    let operation = "select";
    const result = () => {
      const queue = responses[`${table}.${operation}`] ?? [];
      return queue.shift() ?? { data: null, error: null };
    };
    const builder: Record<string, unknown> = {};
    for (const method of ["select", "eq", "gte", "lt", "order", "upsert", "update", "delete", "in"]) {
      builder[method] = (...args: unknown[]) => {
        if (["upsert", "update", "delete"].includes(method)) operation = method;
        calls.push({ table, method, args });
        return builder;
      };
    }
    builder.single = () => Promise.resolve(result());
    builder.maybeSingle = () => Promise.resolve(result());
    builder.then = (resolve: (value: ResponseValue) => unknown) => Promise.resolve(result()).then(resolve);
    return builder;
  }
  return { from: (table: string) => chain(table) } as unknown as SupabaseClient;
}

const meal: MealRecord = {
  id: "11111111-1111-4111-8111-111111111111",
  mealType: "lunch",
  name: "Chicken bowl",
  loggedAt: "2026-07-12T18:00:00.000Z",
  items: [
    {
      id: "22222222-2222-4222-8222-222222222222",
      name: "Chicken and rice",
      servings: 1,
      calories: 500,
      protein: 42,
      carbs: 55,
      fat: 10,
    },
  ],
};

const mealRow = {
  id: meal.id,
  meal_type: meal.mealType,
  name: meal.name,
  logged_at: meal.loggedAt,
  meal_items: [
    {
      id: meal.items[0].id,
      custom_name: meal.items[0].name,
      servings: 1,
      calories: 500,
      protein: 42,
      carbs: 55,
      fat: 10,
    },
  ],
};

describe("day log repository", () => {
  it("loads only the requested user's UTC day", async () => {
    const calls: Call[] = [];
    const supabase = makeSupabase(
      { "meals.select": [{ data: [mealRow], error: null }] },
      calls,
    );

    await expect(loadDayMeals(supabase, "user-a", "2026-07-12")).resolves.toEqual([meal]);
    expect(calls).toEqual(expect.arrayContaining([
      { table: "meals", method: "eq", args: ["user_id", "user-a"] },
      { table: "meals", method: "gte", args: ["logged_at", "2026-07-12T00:00:00.000Z"] },
      { table: "meals", method: "lt", args: ["logged_at", "2026-07-13T00:00:00.000Z"] },
    ]));
  });

  it("submits one atomic write with an expected version and returns authoritative rows", async () => {
    const calls: Call[] = [];
    const db = makeSupabase({ "meals.select": [{ data: [mealRow], error: null }] }, calls);
    const rpc = vi.fn().mockResolvedValue({ data: "next-version", error: null });
    Object.assign(db, { rpc });
    const write = { expected: "old-version", key: crypto.randomUUID() };
    const result = await saveMeal(db, "user-a", "2026-07-12", meal, "America/Chicago", write);
    expect(result).toHaveLength(1);
    expect(rpc).toHaveBeenCalledWith("apply_log_change", expect.objectContaining({
      p_kind: "save_meal", p_owner: "user-a", p_day: "2026-07-12", p_request: write.key, p_revision: write.expected, p_value: meal,
    }));
    expect(write).toHaveProperty("committed", "next-version");
    expect(calls.every((call) => !["upsert","update","delete"].includes(call.method))).toBe(true);
  });

  it("reports stale writes without issuing a compensating write", async () => {
    const calls: Call[] = [];
    const db = makeSupabase({}, calls);
    Object.assign(db, { rpc: vi.fn().mockResolvedValue({ data: null, error: { code: "40001" } }) });
    const write = { expected: "old-version", key: crypto.randomUUID() };
    await expect(saveMeal(db, "user-a", "2026-07-12", meal, "America/Chicago", write)).rejects.toThrow("Refresh");
    expect(calls).toEqual([]);
  });

});
