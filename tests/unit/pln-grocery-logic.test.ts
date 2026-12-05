import { describe, expect, it } from "vitest";
import {
  addSuggestions,
  manualItem,
  matchesQuery,
  sectionCountLabel,
  sectionGroups,
  shareText,
  stepAmount,
  tripCounts,
  withRecentAdd,
} from "@/lib/grocery-logic";
import type { PlanGroceryAddition } from "@/lib/meal-plan-logic";
import type { GroceryCategory, RichGroceryItem } from "@/lib/use-grocery-list";

function item(name: string, category: GroceryCategory, extra: Partial<RichGroceryItem> = {}): RichGroceryItem {
  return { id: name, name, amount: "1 item", category, source: "Recipe", checked: false, ...extra };
}

const LIST = [
  item("Sweet potatoes", "Produce", { amount: "3 medium" }),
  item("Baby spinach", "Produce", { have: true }),
  item("Blueberries", "Produce", { checked: true, amount: "2 cups" }),
  item("Salmon fillets", "Protein", { amount: "2 portions" }),
];

describe("trip counts with items at home (PLN-11)", () => {
  it("keeps items at home out of the trip", () => {
    expect(tripCounts(LIST)).toEqual({ trip: 3, bought: 1, left: 2, have: 1 });
  });

  it("orders sections by store walk and settles bought items under the open ones", () => {
    const groups = sectionGroups(LIST);
    expect(groups.map((group) => group.category)).toEqual(["Protein", "Produce"]);
    const produce = groups[1];
    expect(produce.open.map((row) => row.name)).toEqual(["Sweet potatoes"]);
    expect(produce.home.map((row) => row.name)).toEqual(["Baby spinach"]);
    expect(produce.cart.map((row) => row.name)).toEqual(["Blueberries"]);
    expect(sectionCountLabel(produce.count)).toBe("1 bought · 1 at home · 1 to buy");
    expect(sectionCountLabel(groups[0].count)).toBe("0 of 1");
  });
});

describe("stepAmount", () => {
  it("steps the leading number and keeps the unit", () => {
    expect(stepAmount("2 portions", 1)).toBe("3 portions");
    expect(stepAmount("1.5 lb", -1)).toBe("0.5 lb");
    expect(stepAmount("0 item", -1)).toBe("0 item");
    expect(stepAmount("a handful", 1)).toBe("2 a handful");
  });
});

describe("shareText (PLN-13)", () => {
  it("lists items left by section", () => {
    expect(shareText(LIST, "left")).toBe("Protein\nSalmon fillets, 2 portions\n\nProduce\nSweet potatoes, 3 medium");
  });

  it("marks bought and at-home items on the whole list", () => {
    const text = shareText(LIST, "all");
    expect(text).toContain("Blueberries, 2 cups (bought)");
    expect(text).toContain("Baby spinach, 1 item (at home)");
  });
});

describe("add suggestions (PLN-08)", () => {
  const plan: PlanGroceryAddition[] = [
    { key: "chicken breast", name: "Chicken breast", amount: "300 g", category: "Protein", sources: ["Chicken quinoa bowl"] },
    { key: "chia seeds", name: "Chia seeds", amount: "1 tbsp", category: "Pantry", sources: ["Greek yogurt power bowl"] },
    { key: "zucchini", name: "Zucchini", amount: "1", category: "Produce", sources: ["Shrimp zucchini noodles"] },
  ];
  const past = [
    { items: [item("Chickpeas, canned", "Pantry"), item("Chicken breast", "Protein")] },
    { items: [item("Chickpeas, canned", "Pantry")] },
  ];

  it("matches the start of a word, not the middle", () => {
    expect(matchesQuery("Chicken breast", "chi")).toBe(true);
    expect(matchesQuery("Zucchini", "chi")).toBe(false);
    expect(matchesQuery("Greek yogurt", "yog")).toBe(true);
  });

  it("offers planned ingredients with amounts, then past items with list counts", () => {
    const result = addSuggestions("chi", plan, past, []);
    expect(result.planned.map((entry) => [entry.name, entry.amount, entry.source])).toEqual([
      ["Chicken breast", "300 g", "Chicken quinoa bowl"],
      ["Chia seeds", "1 tbsp", "Greek yogurt power bowl"],
    ]);
    expect(result.past).toEqual([{ kind: "past", name: "Chickpeas, canned", amount: "1 item", category: "Pantry", lists: 2 }]);
  });

  it("leaves out what is already on the list", () => {
    const result = addSuggestions("chi", plan, past, [item("chicken breast", "Protein")]);
    expect(result.planned.map((entry) => entry.name)).toEqual(["Chia seeds"]);
  });
});

describe("manual adds", () => {
  it("files the item by the words in its name (fault 4)", () => {
    expect(manualItem("Jasmine rice", "").category).toBe("Pantry");
    expect(manualItem("Jasmine rice", "").amount).toBe("1 item");
  });

  it("keeps recent adds newest first without duplicates", () => {
    expect(withRecentAdd(["Bananas", "Skim milk"], "bananas")).toEqual(["bananas", "Skim milk"]);
    expect(withRecentAdd(["a", "b", "c", "d", "e", "f"], "g")).toHaveLength(6);
  });
});
