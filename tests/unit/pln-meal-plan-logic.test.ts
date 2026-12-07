import { describe, expect, it } from "vitest";
import {
  dayVerdict,
  groceryAddMessage,
  groceryItemsFromPlan,
  nextOpenSlot,
  planGroceries,
  plannedMacros,
  swapOptions,
  variantKey,
  weekCalendar,
} from "@/lib/meal-plan-logic";
import { inferGroceryCategory } from "@/lib/use-grocery-list";
import { RECIPES, type Recipe } from "@/lib/recipes-data";
import type { PlanDay, PlannedMeal, PlanSlot } from "@/lib/meal-plan-types";

const TARGETS = { calories: 2250, protein: 175, carbs: 240, fat: 75 };

function recipeFor(slot: PlanSlot, index = 0): Recipe {
  return RECIPES.filter((recipe) => recipe.meal === slot)[index];
}

function meal(recipe: Recipe, status: PlannedMeal["status"] = "planned"): PlannedMeal {
  return {
    slot: recipe.meal as PlanSlot,
    title: recipe.title,
    calories: recipe.perServing.calories,
    protein: recipe.perServing.protein,
    prep: `${recipe.minutes} min`,
    status,
    recipeId: recipe.id,
  };
}

function day(iso: string, meals: PlannedMeal[]): PlanDay {
  return { id: iso, label: "Mon", date: "Nov 30", iso, focus: "", meals };
}

describe("word-aware grocery category inference (fault 4)", () => {
  it.each([
    ["Jasmine rice", "Pantry"],
    ["Brown rice", "Pantry"],
    ["Rice vinegar", "Pantry"],
    ["Cauliflower rice", "Produce"],
    ["Ice cream", "Frozen"],
    ["Frozen broccoli", "Frozen"],
    ["Frozen mixed berries", "Frozen"],
    ["Eggplant", "Produce"],
    ["Egg whites", "Protein"],
    ["Peanut butter", "Pantry"],
    ["Blueberries", "Produce"],
    ["Black pepper", "Pantry"],
    ["Red bell pepper", "Produce"],
    ["Chickpeas", "Pantry"],
    ["Greek yogurt", "Dairy"],
    ["Almond milk", "Dairy"],
    ["Coconut milk", "Pantry"],
    ["Chicken breast", "Protein"],
    ["Chicken broth", "Pantry"],
    ["Teriyaki sauce", "Pantry"],
    ["Sweet potato", "Produce"],
    ["Crushed tomatoes, canned", "Pantry"],
    ["Salsa verde", "Pantry"],
    ["Cherry tomatoes", "Produce"],
  ])("%s is %s", (name, category) => {
    expect(inferGroceryCategory(name)).toBe(category);
  });

  it("does not match a keyword inside a longer word", () => {
    expect(inferGroceryCategory("Licorice")).not.toBe("Frozen");
    expect(inferGroceryCategory("Rice")).not.toBe("Frozen");
  });
});

describe("plannedMacros and dayVerdict (PLN-05)", () => {
  const breakfast = recipeFor("Breakfast");
  const lunch = recipeFor("Lunch");
  const dinner = recipeFor("Dinner");

  it("counts planned and logged meals only, with carbs and fat from the recipe", () => {
    const totals = plannedMacros([meal(breakfast, "logged"), meal(lunch), { ...meal(dinner), status: "open" }]);
    expect(totals.calories).toBe(breakfast.perServing.calories + lunch.perServing.calories);
    expect(totals.carbs).toBe(breakfast.perServing.carbs + lunch.perServing.carbs);
    expect(totals.fat).toBe(breakfast.perServing.fat + lunch.perServing.fat);
  });

  it("says how far short the day is and names the open slot", () => {
    const planned = day("2026-11-30", [meal(breakfast), meal(lunch), { ...meal(dinner), status: "open" }]);
    const gap = TARGETS.calories - breakfast.perServing.calories - lunch.perServing.calories;
    expect(dayVerdict(planned, TARGETS)).toBe(`${gap.toLocaleString()} kcal short of target. Dinner is open.`);
  });

  it("lands on target within five percent", () => {
    const planned = day("2026-11-30", [{ ...meal(breakfast), calories: 2200, protein: 170 }]);
    expect(dayVerdict(planned, TARGETS)).toBe("Lands on target.");
  });
});

describe("weekCalendar and nextOpenSlot", () => {
  it("returns Monday to Sunday with planned days attached", () => {
    const mon = day("2026-11-30", []);
    const week = weekCalendar("2026-11-30", [mon]);
    expect(week.map((slot) => slot.iso)).toEqual([
      "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06",
    ]);
    expect(week[0].day).toBe(mon);
    expect(week[6].label).toBe("Sun");
    expect(week[0].date).toBe("Nov 30");
    expect(week[5].day).toBeUndefined();
  });

  it("names only an open slot from today onward (lead decision A)", () => {
    const open = { ...meal(recipeFor("Dinner")), status: "open" as const };
    const past = day("2026-11-30", [open]);
    const future = day("2026-12-02", [open]);
    expect(nextOpenSlot([future, past], "2026-12-01")?.day).toBe(future);
    // Decision A replaced the fallback to a past day.
    expect(nextOpenSlot([past], "2026-12-01")).toBeUndefined();
  });
});

describe("swapOptions (PLN-02)", () => {
  const breakfast = recipeFor("Breakfast");
  const dinner = recipeFor("Dinner");
  const planned = day("2026-11-30", [meal(breakfast), meal(dinner)]);

  it("works out what the day has left without the meal being swapped", () => {
    const options = swapOptions(planned, "Dinner", TARGETS);
    expect(options.left.calories).toBe(TARGETS.calories - breakfast.perServing.calories);
    expect(options.left.protein).toBe(TARGETS.protein - breakfast.perServing.protein);
  });

  it("offers up to three distinct dinners that are not the current one", () => {
    const options = swapOptions(planned, "Dinner", TARGETS);
    expect(options.choices.map((choice) => choice.rank)).toEqual(["Best fit", "Closest calories", "Quicker"]);
    const keys = options.choices.map((choice) => variantKey(choice.recipe));
    expect(new Set(keys).size).toBe(keys.length);
    for (const choice of options.choices) {
      expect(choice.recipe.meal).toBe("Dinner");
      expect(choice.recipe.title).not.toBe(dinner.title);
    }
    expect(options.choices[0].recipe.perServing.calories).toBeLessThanOrEqual(options.left.calories);
  });

  it("treats speedy and post-workout versions of one dish as the same", () => {
    expect(variantKey({ title: "Chicken speedy stir-fry" })).toBe(variantKey({ title: "Chicken post-workout stir-fry" }));
  });
});

describe("planGroceries (PLN-03, fault 5)", () => {
  const lunch = recipeFor("Lunch");
  const dinner = recipeFor("Dinner");

  it("adds ingredients of planned meals and skips logged and open ones", () => {
    const result = planGroceries(
      [day("2026-11-30", [meal(lunch), meal(dinner, "logged")]), day("2026-12-01", [{ ...meal(dinner), status: "open" }])],
      [],
    );
    expect(result.mealCount).toBe(1);
    expect(result.additions.length).toBeGreaterThan(0);
    for (const addition of result.additions) expect(addition.sources).toEqual([lunch.title]);
  });

  it("merges the same ingredient across meals and counts what is already on the list", () => {
    const twice = planGroceries([day("2026-11-30", [meal(lunch)]), day("2026-12-01", [meal(lunch)])], []);
    const once = planGroceries([day("2026-11-30", [meal(lunch)])], []);
    expect(twice.additions.length).toBe(once.additions.length);
    expect(twice.mealCount).toBe(2);
    expect(twice.additions[0].amount).toMatch(/^2 x /);

    const first = once.additions[0];
    const withOne = planGroceries([day("2026-11-30", [meal(lunch)])], [first.name]);
    expect(withOne.alreadyOnList).toBe(1);
    expect(withOne.additions.find((addition) => addition.key === first.key)).toBeUndefined();
  });

  it("builds unchecked grocery rows sourced to the first recipe", () => {
    const { additions } = planGroceries([day("2026-11-30", [meal(lunch)])], []);
    const items = groceryItemsFromPlan(additions, 1);
    expect(items[0]).toMatchObject({ name: additions[0].name, checked: false, source: lunch.title, category: additions[0].category });
  });
});

describe("groceryAddMessage", () => {
  it("states added and already-there counts", () => {
    expect(groceryAddMessage(12, 3)).toBe("12 items added to Groceries. 3 were already on your list.");
    expect(groceryAddMessage(1, 1, { one: "ingredient", other: "ingredients" })).toBe(
      "1 ingredient added to Groceries. 1 was already on your list.",
    );
    expect(groceryAddMessage(0, 2)).toBe("Nothing new to add. 2 were already on your list.");
  });
});
