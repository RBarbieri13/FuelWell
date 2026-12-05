import { afterEach, describe, expect, it, vi } from "vitest";
import { todayIsoDate, type MealRecord } from "@/lib/fuelwell-data";

class MemoryStorage {
  private values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
  clear() { this.values.clear(); }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  get length() { return this.values.size; }
}

const today = todayIsoDate();

function meal(name: string, day: string): MealRecord {
  return {
    id: crypto.randomUUID(),
    mealType: "dinner",
    name,
    loggedAt: `${day}T18:00:00.000Z`,
    items: [{ id: crypto.randomUUID(), name, servings: 1, calories: 500, protein: 30, carbs: 40, fat: 15 }],
  };
}

function json(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("loadRecentDays (RCP-09 cooked this week)", () => {
  it("reads earlier days from the server for the signed-in user only", async () => {
    vi.stubGlobal("window", { localStorage: new MemoryStorage(), location: { host: "fuelwell.test" } });
    const requested: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), "https://fuelwell.test");
      const day = url.searchParams.get("date") ?? today;
      requested.push(day);
      if (day === today) return json({ signedIn: true, userId: "user-a", date: day, meals: [meal("Today bowl", day)] });
      if (requested.length === 3) return json({ signedIn: true, userId: "user-b", date: day, meals: [meal("Other user", day)] });
      return json({ signedIn: true, userId: "user-a", date: day, meals: [meal(`Meal ${day}`, day)] });
    }));
    const day = await import("@/lib/use-day-log");
    day.resetDayLogForIdentity({ mode: "authenticated", userId: "user-a" });
    const days = await day.loadRecentDays(4);
    expect(days[0]).toMatchObject({ date: today });
    expect(days[0].meals.map((m) => m.name)).toEqual(["Today bowl"]);
    const names = days.flatMap((d) => d.meals.map((m) => m.name));
    expect(names).not.toContain("Other user");
    expect(days.length).toBe(3);
    expect(new Set(requested).size).toBe(4);
  });

  it("reads the device cache in preview mode", async () => {
    const storage = new MemoryStorage();
    vi.stubGlobal("window", { localStorage: storage, location: { host: "fuelwell.test" } });
    vi.stubGlobal("fetch", vi.fn(async () => json({ signedIn: false, date: today, meals: [] })));
    const day = await import("@/lib/use-day-log");
    day.resetDayLogForIdentity({ mode: "preview" });
    const [y, m, d] = today.split("-").map(Number);
    const prev = new Date(y, m - 1, d - 1);
    const yesterday = `${prev.getFullYear()}-${`${prev.getMonth() + 1}`.padStart(2, "0")}-${`${prev.getDate()}`.padStart(2, "0")}`;
    storage.setItem(`fuelwell-day-log-preview-v1:${yesterday}`, JSON.stringify({ meals: [meal("Yesterday stir-fry", yesterday)] }));
    const days = await day.loadRecentDays(3);
    expect(days.map((entry) => entry.date)).toEqual([today, yesterday, expect.any(String)]);
    expect(days[1].meals.map((m) => m.name)).toEqual(["Yesterday stir-fry"]);
  });
});
