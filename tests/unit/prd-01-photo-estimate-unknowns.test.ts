import { describe, expect, it } from "vitest";
import { FOOD_DATABASE } from "@/lib/food-database";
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

  // The reviewer's 14 false accepts: a food that only shares a word with the description.
  it.each([
    ["beef stew", "Ground beef 90/10, cooked"],
    ["coffee beans", "Black bean burger patty"],
    ["salmon fillet", "Filet mignon"],
    ["Kraft mac and cheese", "Cheese puffs"],
    ["the", "Corn on the cob"],
    ["food", "Cheeseburger, fast food"],
    ["meal", "Chicken breast, meal prep"],
    ["100 g", "Tortilla, flour (per 100g)"],
    ["mixed plate", "Rotisserie chicken, mixed"],
  ])("returns no candidate for %s (was %s)", (description) => {
    expect(estimateFromDescription(description)).toEqual([]);
  });

  it.each([
    ["bread", "White bread", "Chicken tenders, breaded"],
    ["sweet potatoes", "Sweet potato, baked", "Corn, sweet"],
    ["apples", "Apple", "Applesauce, unsweetened"],
    ["cheese", "Cottage cheese, 2%", "Cheese puffs"],
    ["fish and chips", "Fish and chips", "Banana, dried chips"],
  ])("resolves %s to %s, not %s", (description, expected) => {
    expect(estimateFromDescription(description).map(c => c.name)).toEqual([expected]);
  });

  it("resolves a one-word kind of food to that kind, never to a food that only starts with the word", () => {
    expect(estimateFromDescription("rice").map(c => c.name)).toEqual(["White rice, cooked"]);
    expect(estimateFromDescription("fish")).toEqual([]);
    expect(estimateFromDescription("stew")).toEqual([]);
  });

  it("lets only a lone word name a kind: a dish does not settle on another dish with the same words", () => {
    expect(estimateFromDescription("chicken salad")).toEqual([]);
    expect(estimateFromDescription("turkey sandwich")).toEqual([]);
    expect(estimateFromDescription("salad").map(c => c.name)).toEqual(["Seaweed salad"]);
  });

  it("splits on \"and\" only when both halves are foods", () => {
    expect(estimateFromDescription("chicken breast and broccoli").map(c => c.name)).toEqual(["Chicken breast, grilled", "Broccoli, steamed"]);
    expect(estimateFromDescription("mac and cheese").map(c => c.name)).toEqual(["Mac and cheese"]);
    expect(estimateFromDescription("kimchi stew and cheese")).toEqual([]);
  });

  it("matches plurals as whole words and keeps typo tolerance to longer words", () => {
    expect(estimateFromDescription("tomatoes").map(c => c.name)).toEqual(["Tomato"]);
    expect(estimateFromDescription("strawberry").map(c => c.name)).toEqual(["Strawberries"]);
    expect(estimateFromDescription("green salad")).toEqual([]);
  });

  it("resolves every database name, and its case variants, to itself alone", () => {
    expect(FOOD_DATABASE.length).toBeGreaterThanOrEqual(1094);
    const wrong: string[] = [];
    for (const food of FOOD_DATABASE) {
      for (const text of [food.name, food.name.toUpperCase(), food.name.toLowerCase()]) {
        const names = estimateFromDescription(text).map(c => c.name);
        if (names.length !== 1 || names[0] !== food.name) wrong.push(`${text} => ${JSON.stringify(names)}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});
