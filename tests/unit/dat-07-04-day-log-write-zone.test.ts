import { afterEach, describe, expect, it, vi } from "vitest";

// A zone that matches neither UTC nor a likely test machine, so a header that
// falls back to either one cannot pass.
const DEVICE_ZONE = "Pacific/Chatham";

vi.mock("@/lib/calendar-day", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/calendar-day")>()),
  deviceTimeZone: () => DEVICE_ZONE,
}));

const { TIME_ZONE_HEADER } = await import("@/lib/calendar-day");
const { todayIsoDate } = await import("@/lib/fuelwell-data");

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("day log writes carry the device time zone", () => {
  it("sends the device zone header on add, update and delete", async () => {
    vi.stubGlobal("window", { localStorage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined } });
    const date = todayIsoDate();
    const meal = {
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", mealType: "breakfast", name: "Eggs", loggedAt: `${date}T00:00:00.000Z`,
      items: [{ id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", name: "Eggs", servings: 1, calories: 180, protein: 14, carbs: 2, fat: 12 }],
    };
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
      jsonResponse({ signedIn: true, userId: "user-a", date, meals: init?.method === "DELETE" ? [] : [meal] }));
    vi.stubGlobal("fetch", fetchMock);

    const store = await import("@/lib/use-day-log");
    await store.initializeDayLog();
    await expect(store.addMeal({ mealType: "breakfast", name: "Eggs", items: [meal.items[0]] })).resolves.toMatchObject({ ok: true });
    await expect(store.updateMealItem(meal.id, meal.items[0].id, { calories: 200 })).resolves.toMatchObject({ ok: true });
    await expect(store.removeMeal(meal.id)).resolves.toMatchObject({ ok: true });

    const writes = fetchMock.mock.calls.slice(1).map(([, init]) => init!);
    expect(writes.map((init) => init.method)).toEqual(["POST", "PATCH", "DELETE"]);
    for (const init of writes) {
      expect((init.headers as Record<string, string>)[TIME_ZONE_HEADER]).toBe(DEVICE_ZONE);
    }
    expect(JSON.parse(writes[0].body as string).date).toBe(date);
  });
});
