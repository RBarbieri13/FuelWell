import { describe, expect, it } from "vitest";
import { toCoachGrocery, type RichGroceryItem } from "@/lib/use-grocery-list";

const rich: RichGroceryItem[] = [
  { id: "a", name: "rice", amount: "1 bag", category: "Pantry", source: "Plan", checked: false, have: true },
  { id: "b", name: "spinach", amount: "1 bag", category: "Produce", source: "Plan", checked: false },
];

describe("Coach keeps the grocery have flag", () => {
  it("passes have to Coach only where it is set", () => {
    const compact = toCoachGrocery(rich);
    expect(compact[0].have).toBe(true);
    expect("have" in compact[1]).toBe(false);
  });

});
