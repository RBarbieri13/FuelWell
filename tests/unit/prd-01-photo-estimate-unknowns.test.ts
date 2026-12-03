import { describe, expect, it } from "vitest";
import { estimateFromDescription } from "@/lib/food/photo-estimate";

describe("PRD-01.05 estimates keep unknown foods unknown", () => {
  it.each(["kimchi stew", "dragon fruit", "xyzzy plugh"])("returns no candidate for %s", (name) => {
    expect(estimateFromDescription(name)).toEqual([]);
  });

  it("drops the unknown part of a mixed description and keeps the known foods", () => {
    const names = estimateFromDescription("kimchi stew, chicken breast, rice").map(c => c.name);
    expect(names.length).toBeGreaterThanOrEqual(2);
    expect(names.some(n => /ribeye|apple/i.test(n))).toBe(false);
    expect(names.some(n => /chicken/i.test(n))).toBe(true);
  });

  it.each([
    ["chicken breast", /chicken/i],
    ["CHICKEN BREAST", /chicken/i],
    ["Chicken Breast", /chicken/i],
    ["rice", /rice/i],
    ["broccoli", /broccoli/i],
    ["chiken breast", /chicken/i],
    ["brocoli", /broccoli/i],
  ])("still matches known food %s", (name, expected) => {
    const [candidate] = estimateFromDescription(name);
    expect(candidate?.name).toMatch(expected);
  });
});
