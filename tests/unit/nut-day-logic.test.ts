import { describe, expect, it } from "vitest";
import {
  SAMPLE_MEALS,
  SAMPLE_TARGETS,
  calculateNutritionScore,
  nutritionScoreParts,
  sumMeals,
  type MealRecord,
} from "@/lib/fuelwell-data";
import {
  dayCompleteness,
  mealShare,
  nutritionVerdict,
  openSlotsFrom,
  pastDayVerdict,
  slotProteinTarget,
  sortMealsBySlot,
} from "@/lib/nutrition-day";
import { allergiesScreenable, foodBlockedByAllergies, rankGapClosers } from "@/lib/gap-closers";
import { buildDailyStory, dayBalance, foodAfterActivity, BASE_BURN_KCAL } from "@/lib/daily-story";

const meal = (id: string, mealType: MealRecord["mealType"], calories: number, protein: number, loggedAt = "2026-12-05T12:00:00Z"): MealRecord => ({
  id,
  mealType,
  name: id,
  loggedAt,
  items: [{ id: `${id}-item`, name: id, servings: 1, calories, protein, carbs: 10, fat: 5 }],
});

describe("nutrition score parts", () => {
  it("splits the sample day's 39 into 13, 15, 6 and 5 points", () => {
    const totals = sumMeals(SAMPLE_MEALS);
    const parts = nutritionScoreParts(totals, SAMPLE_TARGETS)!;
    expect(calculateNutritionScore(totals, SAMPLE_TARGETS)).toBe(39);
    expect(parts.map((part) => [part.key, part.points, part.maxPoints])).toEqual([
      ["calories", 13, 35],
      ["protein", 15, 35],
      ["carbs", 6, 15],
      ["fat", 5, 15],
    ]);
  });

  it("always sums to the score", () => {
    for (let calories = 100; calories <= 3500; calories += 137) {
      const totals = { calories, protein: calories / 20, carbs: calories / 9, fat: calories / 31 };
      const parts = nutritionScoreParts(totals, SAMPLE_TARGETS)!;
      expect(parts.reduce((sum, part) => sum + part.points, 0)).toBe(calculateNutritionScore(totals, SAMPLE_TARGETS));
    }
  });

  it("is null with nothing eaten", () => {
    expect(nutritionScoreParts({ calories: 0, protein: 0, carbs: 0, fat: 0 }, SAMPLE_TARGETS)).toBeNull();
  });
});

describe("nutrition day helpers", () => {
  it("orders meals by slot then time, so an undone delete goes back in place", () => {
    const sorted = sortMealsBySlot([meal("snack", "snack", 100, 5), meal("lunch", "lunch", 500, 40), meal("breakfast", "breakfast", 300, 30)]);
    expect(sorted.map((m) => m.id)).toEqual(["breakfast", "lunch", "snack"]);
  });

  it("states each meal's share of the calorie target", () => {
    const share = mealShare(SAMPLE_MEALS[0], SAMPLE_TARGETS);
    expect(share.percent).toBe(15);
    expect(share.split.protein + share.split.carbs + share.split.fat).toBeCloseTo(100);
  });

  it("writes the verdict line", () => {
    expect(nutritionVerdict(sumMeals(SAMPLE_MEALS), SAMPLE_TARGETS, 2)).toBe("1,400 kcal left. Protein is the gap.");
    expect(nutritionVerdict({ calories: 0, protein: 0, carbs: 0, fat: 0 }, SAMPLE_TARGETS, 0)).toBe("Nothing logged yet today.");
    expect(nutritionVerdict({ calories: 2400, protein: 170, carbs: 200, fat: 90 }, SAMPLE_TARGETS, 3)).toBe("150 kcal over target. Fat is past target.");
    expect(nutritionVerdict({ calories: 2000, protein: 165, carbs: 200, fat: 60 }, SAMPLE_TARGETS, 3)).toBe("250 kcal left. Macros are on pace.");
    expect(pastDayVerdict("Thursday", { calories: 1853, protein: 133, carbs: 211, fat: 53 }, SAMPLE_TARGETS, true)).toBe(
      "Thursday closed at 1,853 kcal, 42g protein short."
    );
  });

  it("calls a day complete at 90% of the calorie target", () => {
    expect(dayCompleteness(0, 2250)).toBe("none");
    expect(dayCompleteness(2024, 2250)).toBe("partial");
    expect(dayCompleteness(2025, 2250)).toBe("complete");
    expect(dayCompleteness(2900, 2250)).toBe("complete");
  });

  it("splits the protein gap over the open slots", () => {
    expect(openSlotsFrom("dinner", SAMPLE_MEALS)).toEqual(["dinner", "snack"]);
    expect(slotProteinTarget(102, 2)).toBe(50);
    expect(slotProteinTarget(0, 2)).toBe(0);
  });
});

describe("gap closers", () => {
  const left = { calories: 1400, protein: 102, carbs: 152, fat: 50 };

  it("offers two dinner recipes and one food, each within the calories left", () => {
    const closers = rankGapClosers({ slot: "dinner", left, proteinAim: 50, allergies: ["Shellfish"] });
    expect(closers.map((c) => c.kind)).toEqual(["recipe", "recipe", "food"]);
    for (const closer of closers) {
      expect(closer.item.calories).toBeLessThanOrEqual(left.calories);
      expect(closer.leaves.calories).toBe(left.calories - closer.item.calories);
      expect(closer.leaves.protein).toBe(Math.max(0, left.protein - closer.item.protein));
      expect(closer.title).not.toMatch(/shrimp|prawn|crab|lobster/i);
    }
    expect(Math.abs(closers[0].item.protein - 50)).toBeLessThanOrEqual(15);
  });

  it("is deterministic", () => {
    expect(rankGapClosers({ slot: "dinner", left, proteinAim: 50 })).toEqual(rankGapClosers({ slot: "dinner", left, proteinAim: 50 }));
  });

  it("offers foods only for a snack, and nothing with no calories left", () => {
    const snack = rankGapClosers({ slot: "snack", left: { calories: 400, protein: 50, carbs: 90, fat: 30 }, proteinAim: 25 });
    expect(snack.length).toBe(2);
    expect(snack.every((c) => c.kind === "food" && c.item.calories <= 400)).toBe(true);
    expect(rankGapClosers({ slot: "dinner", left: { ...left, calories: 0 }, proteinAim: 50 })).toEqual([]);
  });

  it("screens foods by allergy words", () => {
    expect(foodBlockedByAllergies("Shrimp, cooked", ["Shellfish"])).toBe(true);
    expect(foodBlockedByAllergies("Turkey breast", ["Shellfish"])).toBe(false);
    expect(allergiesScreenable(["Shellfish", "Peanuts"])).toBe(true);
    expect(allergiesScreenable(["Kiwi"])).toBe(false);
  });
});

describe("daily story", () => {
  const walk = [{ title: "Morning walk", calories: 118 }];
  const planned = [{ title: "Zone 2 ride", calories: 310 }, { title: "Mobility reset", calories: 55 }];

  it("tells the open sample day", () => {
    const story = buildDailyStory({ meals: SAMPLE_MEALS, targets: SAMPLE_TARGETS, nextSlot: "dinner", activityDone: walk, activityPlanned: planned, activityKnown: true });
    expect(story.state).toBe("open");
    expect(story.verdict).toBe("Breakfast and lunch are in, and protein is the one to watch.");
    expect(story.wentWell[0].text).toBe("Breakfast and lunch logged, both above 30g protein.");
    expect(story.wentWell[1]).toEqual({ text: "Morning walk counted, 118 kcal.", detail: "Zone 2 ride and mobility reset are still planned" });
    expect(story.fix).toBe("Protein is 102g short with dinner and a snack still open.");
    expect(story.next.eyebrow).toBe("Next move · Tonight");
    expect(story.next.statement).toBe("Log a dinner with about 50g protein.");
    expect(story.next.action.label).toBe("See dinner ideas");
  });

  it("closes once dinner is logged and looks to tomorrow", () => {
    const meals = [...SAMPLE_MEALS, meal("dinner", "dinner", 610, 52)];
    const story = buildDailyStory({ meals, targets: SAMPLE_TARGETS, nextSlot: "snack", activityDone: walk, activityPlanned: planned, activityKnown: true });
    expect(story.state).toBe("closed");
    expect(story.verdict).toBe("Three meals in, and protein ended 50g short of target.");
    expect(story.wentWell[0].text).toBe("All three meals logged, each above 30g protein.");
    expect(story.fix).toBe("Protein closed 50g short, mostly from a light breakfast.");
    expect(story.next.eyebrow).toBe("Tomorrow's first move");
    expect(story.next.action.href).toBe("/app/meal-plan");
  });

  it("starts an empty day with one first move", () => {
    const story = buildDailyStory({ meals: [], targets: SAMPLE_TARGETS, nextSlot: "breakfast", activityDone: walk, activityPlanned: [], activityKnown: true });
    expect(story.state).toBe("empty");
    expect(story.next.action).toEqual({ label: "Log breakfast", href: "/app/log?meal=breakfast", icon: "log" });
  });

  it("leaves activity out while the activity log is unknown", () => {
    const story = buildDailyStory({ meals: SAMPLE_MEALS, targets: SAMPLE_TARGETS, nextSlot: "dinner", activityDone: walk, activityPlanned: planned, activityKnown: false });
    expect(story.wentWell).toHaveLength(1);
  });

  it("gives each net figure one meaning", () => {
    const energy = { eaten: 850, activityDone: 118, activityPlanned: 365, baseBurn: BASE_BURN_KCAL };
    expect(foodAfterActivity(energy)).toBe(732);
    expect(dayBalance(energy)).toBe(-978);
  });
});
