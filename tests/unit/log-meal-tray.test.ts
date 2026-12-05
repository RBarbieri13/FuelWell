import { afterEach, describe, expect, it } from "vitest";
import { FOOD_DATABASE } from "@/lib/food-database";
import { SAMPLE_MEALS, SAMPLE_TARGETS, sumMeals } from "@/lib/fuelwell-data";
import { buildDefaultGoalPlan } from "@/lib/goal-context";
import {
  caloriesFromMacros,
  cleanServingLabel,
  formatServings,
  mealTray,
  portionLabelFor,
  standardServing,
  trayItemFromFood,
  trayMealItems,
  trayMealName,
  trayTotals,
} from "@/lib/log/meal-tray";
import { computeDayBudget } from "@/lib/use-day-log";

const food = (name: string) => {
  const found = FOOD_DATABASE.find((item) => item.name === name);
  if (!found) throw new Error(`missing ${name}`);
  return found;
};

afterEach(() => mealTray.clear());

describe("meal tray", () => {
  it("cleans bracketed serving labels", () => {
    expect(cleanServingLabel("Standard (140 g)")).toBe("Standard 140 g");
    expect(cleanServingLabel("Medium piece (150 g)")).toBe("Medium piece 150 g");
    expect(cleanServingLabel("1 bowl")).toBe("1 bowl");
  });

  it("adds the standard serving and merges a repeat of the same food and portion", () => {
    const chicken = food("Chicken breast, grilled");
    mealTray.add(trayItemFromFood(chicken));
    mealTray.add(trayItemFromFood(chicken));
    const { items } = mealTray.get();
    expect(items).toHaveLength(1);
    expect(items[0].servings).toBe(2);
    expect(items[0].amount).toBe(standardServing(chicken).amount);
    expect(trayTotals(items).calories).toBe(items[0].base.calories * 2);
  });

  it("names a plate from what each food is", () => {
    expect(trayMealName([{ name: "Chicken breast, grilled" }])).toBe("Chicken breast, grilled");
    expect(
      trayMealName([{ name: "Chicken breast, grilled" }, { name: "Brown rice, cooked" }, { name: "Broccoli, steamed" }]),
    ).toBe("Chicken breast, brown rice and broccoli");
    expect(trayMealName(["A", "B", "C", "D", "E"].map((name) => ({ name })))).toBe("A, b, c and 2 more");
  });

  it("saves clean names with the portion and grams, keeping the nutrition source", () => {
    const rice = food("Brown rice, cooked");
    const item = { ...trayItemFromFood(rice), servings: 1.5 };
    const [saved] = trayMealItems([item]);
    expect(saved.name).toBe("Brown rice, cooked");
    expect(saved.name).not.toContain("(");
    expect(saved.servings).toBe(item.amount * 1.5);
    expect(saved.portionLabel).toBe(`1½ × ${item.portionLabel}`);
    expect(saved.nutritionSource).toBe("food_database");
    expect(saved.calories).toBe(Math.round(item.base.calories * 1.5));
  });

  it("removing the last item clears the name", () => {
    const item = trayItemFromFood(food("Banana"));
    mealTray.add(item);
    mealTray.rename("Snack plate");
    mealTray.remove(mealTray.get().items[0].id);
    expect(mealTray.get()).toEqual({ items: [], name: "" });
  });
});

describe("helpers", () => {
  it("formats half steps", () => {
    expect(formatServings(1)).toBe("1");
    expect(formatServings(0.5)).toBe("½");
    expect(formatServings(1.5)).toBe("1½");
  });

  it("suggests calories from macros at 4, 4 and 9", () => {
    expect(caloriesFromMacros({ protein: 32, carbs: 30, fat: 14 })).toBe(374);
  });

  it("finds a portion label for items saved without one", () => {
    const banana = food("Banana");
    const serving = banana.commonServings[1];
    expect(portionLabelFor({ name: "Banana", servings: serving.amount })).toBe(cleanServingLabel(serving.label));
    expect(portionLabelFor({ name: "Banana", servings: 1, portionLabel: "Medium piece" })).toBe("Medium piece");
    expect(portionLabelFor({ name: "Homemade chili", servings: 1 })).toBe("");
  });
});

describe("day budget", () => {
  const totals = sumMeals(SAMPLE_MEALS);

  it("the preview default plan is the sample targets, so Log agrees with Today", () => {
    const context = computeDayBudget({
      date: "2026-12-05",
      meals: SAMPLE_MEALS,
      totals,
      targets: SAMPLE_TARGETS,
      goalPlan: buildDefaultGoalPlan({ goal: "lose", targets: SAMPLE_TARGETS }),
    });
    expect(context.targets.calories).toBe(SAMPLE_TARGETS.calories);
    expect(context.remaining.calories).toBe(SAMPLE_TARGETS.calories - totals.calories);
  });

  it("applies the macros a new sample user chose in setup, as Today does", () => {
    const context = computeDayBudget({
      date: "2026-12-05",
      meals: SAMPLE_MEALS,
      totals,
      targets: SAMPLE_TARGETS,
      goalPlan: buildDefaultGoalPlan({ goal: "lose", targets: SAMPLE_TARGETS }),
      overrideMacros: { calories: 1900, protein: 140 },
    });
    expect(context.targets.calories).toBe(1900);
    expect(context.targets.carbs).toBe(SAMPLE_TARGETS.carbs);
    expect(context.remaining.calories).toBe(1900 - totals.calories);
    expect(context.remaining.protein).toBe(140 - totals.protein);
  });
});

describe("food filters", () => {
  const all = FOOD_DATABASE;
  const mine = { likes: [] as string[], dislikes: [] as string[], recent: [] as string[] };

  it("drops generated estimates only when asked", async () => {
    const { filterFoodList } = await import("@/lib/log/food-filters");
    const base = { diets: [], group: "", mine: "all" as const, estimates: true };
    const withEstimates = filterFoodList(all, base, mine, "best");
    const without = filterFoodList(all, { ...base, estimates: false }, mine, "best");
    expect(withEstimates.some((food) => food.category === "expanded_ingredients")).toBe(true);
    expect(without.some((food) => food.category === "expanded_ingredients")).toBe(false);
  });

  it("combines diet, group and favourites, and sorts by protein", async () => {
    const { filterFoodList } = await import("@/lib/log/food-filters");
    const chicken = food("Chicken breast, grilled");
    const result = filterFoodList(
      all,
      { diets: ["high-protein"], group: chicken.category, mine: "favorites", estimates: true },
      { ...mine, likes: [chicken.id] },
      "protein",
    );
    expect(result.map((item) => item.id)).toEqual([chicken.id]);
    const sorted = filterFoodList(all.slice(0, 40), { diets: [], group: "", mine: "all", estimates: true }, mine, "protein");
    const protein = sorted.map((item) => Math.round((item.per100.protein * standardServing(item).amount) / 100));
    expect(protein).toEqual([...protein].sort((a, b) => b - a));
  });
});
