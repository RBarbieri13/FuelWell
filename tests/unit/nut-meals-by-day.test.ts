import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadMealsByDay } from "@/lib/day-log-repository";
import { accountDayView } from "@/lib/nutrition-day-view";
import { SAMPLE_TARGETS, type MealRecord } from "@/lib/fuelwell-data";

type Call = { method: string; args: unknown[] };
type Response = { data: unknown; error: { message: string } | null };

function fakeSupabase(response: Response, calls: Call[]) {
  const builder: Record<string, unknown> = {};
  for (const method of ["select", "eq", "gte", "lt", "order"]) {
    builder[method] = (...args: unknown[]) => {
      calls.push({ method, args });
      return builder;
    };
  }
  builder.then = (resolve: (value: Response) => unknown) => Promise.resolve(response).then(resolve);
  return {
    from: (table: string) => {
      calls.push({ method: "from", args: [table] });
      return builder;
    },
  } as unknown as SupabaseClient;
}

function row(id: string, loggedAt: string, calories: number) {
  return {
    id,
    meal_type: "lunch",
    name: `Meal ${id}`,
    logged_at: loggedAt,
    meal_items: [{ id: `${id}-item`, custom_name: "Food", servings: 1, calories, protein: 30, carbs: 40, fat: 10 }],
  };
}

const TODAY = "2026-12-05";

describe("loadMealsByDay", () => {
  it("reads one range with the same filters as a single day and groups by Tokyo days", async () => {
    const calls: Call[] = [];
    const supabase = fakeSupabase(
      {
        data: [
          // 01:00 on 3 Dec in Tokyo, still 2 Dec in UTC.
          row("a", "2026-12-02T16:00:00.000Z", 500),
          row("b", "2026-12-03T03:00:00.000Z", 700),
          row("c", "2026-12-04T02:00:00.000Z", 400),
        ],
        error: null,
      },
      calls
    );

    const byDay = await loadMealsByDay(supabase, "user-a", "2026-11-30", TODAY, "Asia/Tokyo");

    expect(calls).toEqual(
      expect.arrayContaining([
        { method: "from", args: ["meals"] },
        { method: "eq", args: ["user_id", "user-a"] },
        { method: "gte", args: ["logged_at", "2026-11-29T15:00:00.000Z"] },
        { method: "lt", args: ["logged_at", "2026-12-05T15:00:00.000Z"] },
        { method: "order", args: ["logged_at", { ascending: true }] },
      ])
    );
    expect([...byDay.keys()]).toEqual(["2026-12-03", "2026-12-04"]);
    expect(byDay.get("2026-12-03")?.map((meal) => meal.id)).toEqual(["a", "b"]);
  });

  it("puts a Los Angeles evening meal on that local day", async () => {
    const supabase = fakeSupabase({ data: [row("late", "2026-12-04T03:00:00.000Z", 600)], error: null }, []);
    const byDay = await loadMealsByDay(supabase, "user-a", "2026-11-30", TODAY, "America/Los_Angeles");
    expect([...byDay.keys()]).toEqual(["2026-12-03"]);
  });

  it("throws when the read fails", async () => {
    const supabase = fakeSupabase({ data: null, error: { message: "boom" } }, []);
    await expect(loadMealsByDay(supabase, "user-a", "2026-11-30", TODAY)).rejects.toThrow("boom");
  });
});

describe("accountDayView", () => {
  const todayMeals: MealRecord[] = [];

  it("marks days from the account's meals and opens a past day with its rows", async () => {
    const supabase = fakeSupabase(
      {
        data: [row("full", "2026-12-03T12:00:00.000Z", SAMPLE_TARGETS.calories), row("part", "2026-12-04T12:00:00.000Z", 400)],
        error: null,
      },
      []
    );
    const view = await accountDayView(supabase, "user-a", "2026-12-03", TODAY, "UTC", todayMeals, SAMPLE_TARGETS);

    expect(view.failed).toBe(false);
    const status = Object.fromEntries(view.week.days.map((day) => [day.date, day.status]));
    expect(status["2026-12-03"]).toBe("complete");
    expect(status["2026-12-04"]).toBe("partial");
    expect(status["2026-12-02"]).toBe("none");
    expect(view.past).toMatchObject({ hasMeals: true, totals: { calories: SAMPLE_TARGETS.calories } });
    expect(view.past?.meals.map((meal) => meal.id)).toEqual(["full"]);
  });

  it("keeps the page when the read fails: no dots and no past meals", async () => {
    const supabase = fakeSupabase({ data: null, error: { message: "offline" } }, []);
    const view = await accountDayView(supabase, "user-a", "2026-12-03", TODAY, "UTC", todayMeals, SAMPLE_TARGETS);

    expect(view.failed).toBe(true);
    expect(view.week.days.filter((day) => !day.isToday).every((day) => day.status === "none")).toBe(true);
    expect(view.past).toMatchObject({ hasMeals: false, meals: [] });
  });
});
