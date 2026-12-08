import { describe, expect, it } from "vitest";
import { isMealType, nextOpenMeal } from "@/lib/next-open-meal";
import { isNavHiddenRoute, isTabBarHiddenRoute } from "@/components/layout/nav-visibility";
import { SEARCH_GROUP_LIMIT, searchEverything } from "@/lib/global-search";

function at(hour: number) {
  return new Date(2026, 11, 5, hour, 30);
}

describe("nextOpenMeal", () => {
  it("offers the meal of the hour when nothing is logged", () => {
    expect(nextOpenMeal([], at(8))).toBe("breakfast");
    expect(nextOpenMeal([], at(13))).toBe("lunch");
    expect(nextOpenMeal([], at(19))).toBe("dinner");
  });

  it("skips a logged meal to the next open one", () => {
    expect(nextOpenMeal(["breakfast"], at(9))).toBe("lunch");
    expect(nextOpenMeal(["breakfast", "lunch"], at(13))).toBe("dinner");
  });

  it("does not offer a main meal whose window has passed", () => {
    expect(nextOpenMeal([], at(15))).toBe("lunch");
    expect(nextOpenMeal(["lunch"], at(15))).toBe("dinner");
  });

  it("falls back to a snack once the remaining main meals are logged", () => {
    expect(nextOpenMeal(["dinner"], at(20))).toBe("snack");
    expect(nextOpenMeal(["breakfast", "lunch", "dinner"], at(9))).toBe("snack");
  });

  it("ignores snacks when choosing a main meal", () => {
    expect(nextOpenMeal(["snack", "snack"], at(13))).toBe("lunch");
  });

  it("validates meal names read from a URL", () => {
    expect(isMealType("dinner")).toBe(true);
    expect(isMealType("Dinner")).toBe(false);
    expect(isMealType(null)).toBe(false);
  });
});

describe("navigation hide contract", () => {
  it("hides the navigation on setup and the phone tab bar in a live workout session", () => {
    expect(isNavHiddenRoute("/app/onboarding")).toBe(true);
    expect(isNavHiddenRoute("/app/onboarding/step")).toBe(true);
    expect(isTabBarHiddenRoute("/app/onboarding")).toBe(true);
    expect(isTabBarHiddenRoute("/app/workouts/low-impact-strength/live")).toBe(true);
    expect(isNavHiddenRoute("/app/workouts/low-impact-strength/live")).toBe(false);
  });

  it("keeps the navigation everywhere else", () => {
    for (const route of [
      "/app/dashboard",
      "/app/workouts",
      "/app/workouts/low-impact-strength",
      "/app/onboarding-tips",
      "/app/grocery-list",
      "/app/daily-review",
    ]) {
      expect(isNavHiddenRoute(route), route).toBe(false);
      expect(isTabBarHiddenRoute(route), route).toBe(false);
    }
    expect(isNavHiddenRoute(null)).toBe(false);
  });
});

describe("top bar search", () => {
  it("needs two characters", () => {
    expect(searchEverything("")).toEqual([]);
    expect(searchEverything("c")).toEqual([]);
  });

  it("finds pages by name and by the word people use", () => {
    expect(searchEverything("groceries").find((r) => r.group === "Pages")?.href).toBe("/app/grocery-list");
    expect(searchEverything("shopping").find((r) => r.group === "Pages")?.href).toBe("/app/grocery-list");
    expect(searchEverything("review").find((r) => r.group === "Pages")?.href).toBe("/app/daily-review");
  });

  it("combines foods, recipes and workouts with deep links, capped per group", () => {
    const chicken = searchEverything("chicken");
    const groups = new Set(chicken.map((result) => result.group));
    expect(groups.has("Foods")).toBe(true);
    expect(groups.has("Recipes")).toBe(true);
    for (const group of ["Pages", "Foods", "Recipes", "Workouts"]) {
      expect(chicken.filter((result) => result.group === group).length).toBeLessThanOrEqual(SEARCH_GROUP_LIMIT);
    }
    expect(chicken.find((r) => r.group === "Foods")?.href).toMatch(/^\/app\/log\?mode=search&food=/);
    expect(chicken.find((r) => r.group === "Recipes")?.href).toMatch(/^\/app\/recipes\?recipe=/);

    const squat = searchEverything("squat");
    expect(squat.find((r) => r.group === "Workouts")?.href).toMatch(/^\/app\/workouts\/[^/?]+$/);
  });

  it("tolerates case and a minor typo", () => {
    expect(searchEverything("CHICKEN").length).toBeGreaterThan(0);
    expect(searchEverything("chiken").some((r) => r.group === "Foods")).toBe(true);
  });

  it("returns ids that are unique, so result rows key cleanly", () => {
    const results = searchEverything("protein");
    expect(new Set(results.map((r) => r.id)).size).toBe(results.length);
  });
});
