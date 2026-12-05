// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { FOOD_DATABASE } from "@/lib/food-database";
import { mealTray, mealTrayKey, trayItemFromFood } from "@/lib/log/meal-tray";
import { sampleMealsFor, sampleYesterday } from "@/lib/use-day-log";

const apple = FOOD_DATABASE.find((food) => food.name.toLowerCase().startsWith("apple"))!;

afterEach(() => {
  mealTray.bind("test:reset");
  mealTray.clear();
  window.localStorage.clear();
});

describe("meal tray on this device", () => {
  it("survives a reload for the same owner, day and meal", () => {
    const key = mealTrayKey("preview", "2026-12-05", "snack");
    mealTray.bind(key);
    mealTray.add(trayItemFromFood(apple));
    mealTray.rename("Afternoon apple");
    expect(JSON.parse(window.localStorage.getItem(key)!).items).toHaveLength(1);

    // A reload starts with an empty module store and binds the same key again.
    mealTray.bind("test:other");
    expect(mealTray.get().items).toHaveLength(0);
    mealTray.bind(key);
    expect(mealTray.get().items[0].name).toBe(apple.name);
    expect(mealTray.get().name).toBe("Afternoon apple");
  });

  it("keeps each meal's tray apart and forgets a tray once it is cleared", () => {
    const snack = mealTrayKey("preview", "2026-12-05", "snack");
    const dinner = mealTrayKey("preview", "2026-12-05", "dinner");
    mealTray.bind(snack);
    mealTray.add(trayItemFromFood(apple));
    mealTray.bind(dinner);
    expect(mealTray.get().items).toHaveLength(0);
    mealTray.bind(snack);
    mealTray.clear();
    expect(window.localStorage.getItem(snack)).toBeNull();
  });

  it("starts empty when the stored tray is unreadable", () => {
    const key = mealTrayKey("preview", "2026-12-05", "lunch");
    window.localStorage.setItem(key, "{not json");
    mealTray.bind(key);
    expect(mealTray.get().items).toEqual([]);
  });
});

describe("sample meals", () => {
  it("carry fixed local times on their day, not the load time", () => {
    const hours = Object.fromEntries(sampleMealsFor("2026-12-05").map((meal) => [meal.mealType, new Date(meal.loggedAt).getHours()]));
    expect(hours.breakfast).toBe(8);
    if (hours.lunch !== undefined) expect(hours.lunch).toBe(12);
    for (const meal of sampleMealsFor("2026-12-05")) {
      const at = new Date(meal.loggedAt);
      expect([at.getFullYear(), at.getMonth() + 1, at.getDate()]).toEqual([2026, 12, 5]);
    }
  });

  it("give the sample user a full yesterday to repeat", () => {
    const yesterday = sampleYesterday("2026-12-04");
    expect(yesterday.map((meal) => meal.mealType)).toEqual(["breakfast", "lunch", "snack", "dinner"]);
    expect(new Date(yesterday[1].loggedAt).getHours()).toBe(12);
  });
});
