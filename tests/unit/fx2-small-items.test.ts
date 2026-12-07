import { describe, expect, it } from "vitest";
import { groceryAmountIn } from "@/components/groceries/grocery-amount";
import { loggedCaloriesForSlot } from "@/components/meal-plan/plan-bits";
import { SAMPLE_MEALS } from "@/lib/fuelwell-data";

describe("re-audit B25: grocery amounts in the member's unit", () => {
  it("prints imperial weights in metric", () => {
    expect(groceryAmountIn("1.5 lb", "metric")).toBe("680 g");
    expect(groceryAmountIn("32 oz", "metric")).toBe("910 g");
    expect(groceryAmountIn("3 lbs", "metric")).toBe("1.4 kg");
    expect(groceryAmountIn("2 oz", "metric")).toBe("57 g");
  });

  it("prints metric weights in imperial", () => {
    expect(groceryAmountIn("500 g", "imperial")).toBe("1.1 lb");
    expect(groceryAmountIn("200 g", "imperial")).toBe("7 oz");
    expect(groceryAmountIn("1 kg", "imperial")).toBe("2.2 lb");
  });

  it("leaves amounts already in the unit, counts and cups as written", () => {
    expect(groceryAmountIn("1.5 lb", "imperial")).toBe("1.5 lb");
    expect(groceryAmountIn("680 g", "metric")).toBe("680 g");
    for (const amount of ["2 portions", "3 medium", "2 cups", "1 bag", "1 large box", ""]) {
      expect(groceryAmountIn(amount, "metric")).toBe(amount);
    }
  });
});

describe("re-audit B26: a logged plan row says which figure is the plan and which was logged", () => {
  it("sums what the day log holds for the slot", () => {
    expect(loggedCaloriesForSlot(SAMPLE_MEALS, "Breakfast")).toBe(330);
    expect(loggedCaloriesForSlot(SAMPLE_MEALS, "Lunch")).toBe(520);
    expect(loggedCaloriesForSlot(SAMPLE_MEALS, "Dinner")).toBeNull();
  });
});
