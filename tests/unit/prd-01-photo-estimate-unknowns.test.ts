import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FOOD_DATABASE } from "@/lib/food-database";
import { estimateFromDescription, estimateFromImage } from "@/lib/food/photo-estimate";

const provider = vi.hoisted(() => ({ create: vi.fn(), rpc: vi.fn() }));
vi.mock("@/lib/coach/service-client", () => ({ createCoachServiceClient: () => ({ rpc: provider.rpc }) }));
vi.mock("@/lib/coach/provider-client", () => ({
  createCoachProviderClient: () => ({ messages: { create: provider.create } }),
  providerModelCandidates: () => ["vision-model"],
  resolveCoachProviderConfig: () => ({ apiKey: "not-a-key", baseURL: "https://provider.test", credential: "direct-anthropic" }),
}));

/** The vision path with a stubbed model reply: no network, no provider key. */
async function fromPhoto(foods: string[]) {
  provider.create.mockResolvedValueOnce({ content: [{ type: "text", text: JSON.stringify({ foods }) }], usage: { input_tokens: 10, output_tokens: 5 } });
  provider.rpc.mockResolvedValueOnce({ data: "reserved" }).mockResolvedValueOnce({ data: 1 });
  const result = await estimateFromImage({ dataUrl: "data:image/png;base64,AAAA" }, "member-a");
  expect(result.enabled).toBe(true);
  return result.candidates.map(c => c.name);
}

beforeEach(() => vi.stubEnv("PHOTO_LOGGING_ENABLED", "true"));
afterEach(() => {
  vi.unstubAllEnvs();
  provider.create.mockReset();
  provider.rpc.mockReset();
});

// A real word one letter from a food name is a different food, so typos never pick one.
const TYPO_CASES = [["custard", "Mustard"], ["toffee", "Coffee"], ["batter", "Butter"], ["bitter", "Butter"], ["chiken breast", "Chicken breast"], ["brocoli", "Broccoli"]];
// A lone word that names a kind the database holds one of: that one food is not the kind.
const SINGLE_KIND_CASES = [["fruit", "Passion fruit"], ["curry", "Chicken curry w/ rice"]];
// A lone word that names a kind the database holds several of: one is offered and labelled as one of several.
const KIND_CASES = [["meat", "Crab meat"], ["soup", "Chicken noodle soup"], ["sandwich", "Chicken sandwich, crispy"],
  ["rice", "White rice, cooked"], ["cheese", "Cottage cheese, 2%"], ["bread", "White bread"],
  ["salad", "Seaweed salad"], ["chicken", "Rotisserie chicken, mixed"]];
const ONE_OF_SEVERAL = /several foods match\. This is one of them\. Use Search if yours is different\./;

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
    ["white rice", /rice/i],
    ["broccoli", /broccoli/i],
    ["eggs", /egg/i],
    ["milk", /milk/i],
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
    ["white bread", "White bread", "Chicken tenders, breaded"],
    ["sweet potatoes", "Sweet potato, baked", "Corn, sweet"],
    ["apples", "Apple", "Applesauce, unsweetened"],
    ["cheese", "Cottage cheese, 2%", "Cheese puffs"],
    ["cottage cheese", "Cottage cheese, 2%", "Cheese puffs"],
    ["fish and chips", "Fish and chips", "Banana, dried chips"],
  ])("resolves %s to %s, not %s", (description, expected) => {
    expect(estimateFromDescription(description).map(c => c.name)).toEqual([expected]);
  });

  it.each(SINGLE_KIND_CASES)("returns no candidate for the lone kind word %s (was %s)", (word) => {
    expect(estimateFromDescription(word)).toEqual([]);
  });

  it.each(KIND_CASES)("offers one %s food, %s, and says it is one of several", (word, expected) => {
    const candidates = estimateFromDescription(word);
    expect(candidates.map(c => c.name)).toEqual([expected]);
    expect(candidates[0].sourceNote).toContain(`Your description suggests ${word}, and`);
    expect(candidates[0].sourceNote).toMatch(ONE_OF_SEVERAL);
  });

  it.each(["chicken breast", "white rice", "wine", "broccoli"])("does not call the named food %s one of several", (name) => {
    const [candidate] = estimateFromDescription(name);
    expect(candidate.sourceNote).toContain("Your description suggests this food.");
    expect(candidate.sourceNote).not.toMatch(ONE_OF_SEVERAL);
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

  it.each(TYPO_CASES)("never corrects %s into a different food (was %s)", (word) => {
    expect(estimateFromDescription(word)).toEqual([]);
  });

  it("splits on \"and\" only when both halves are foods", () => {
    expect(estimateFromDescription("chicken breast and broccoli").map(c => c.name)).toEqual(["Chicken breast, grilled", "Broccoli, steamed"]);
    expect(estimateFromDescription("mac and cheese").map(c => c.name)).toEqual(["Mac and cheese"]);
    expect(estimateFromDescription("kimchi stew and cheese")).toEqual([]);
  });

  it("matches plurals as whole words", () => {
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

  it("keeps unknown and misspelled names from the photo model unknown", async () => {
    expect(await fromPhoto(["custard", "toffee", "batter", "bitter"])).toEqual([]);
    expect(await fromPhoto(["fruit", "curry", "chiken breast", "brocoli"])).toEqual([]);
  });

  it("labels a kind word from the photo model as one of several", async () => {
    provider.create.mockResolvedValueOnce({ content: [{ type: "text", text: JSON.stringify({ foods: ["rice", "broccoli"] }) }], usage: { input_tokens: 10, output_tokens: 5 } });
    provider.rpc.mockResolvedValueOnce({ data: "reserved" }).mockResolvedValueOnce({ data: 1 });
    const { candidates } = await estimateFromImage({ dataUrl: "data:image/png;base64,AAAA" }, "member-a");
    expect(candidates.map(c => c.name)).toEqual(["White rice, cooked", "Broccoli, steamed"]);
    expect(candidates[0].sourceNote).toContain("The photo suggests rice, and");
    expect(candidates[0].sourceNote).toMatch(ONE_OF_SEVERAL);
    expect(candidates[1].sourceNote).not.toMatch(ONE_OF_SEVERAL);
  });

  it("keeps only the known food when the photo model names one known and one unknown food", async () => {
    expect(await fromPhoto(["kimchi stew", "chicken breast"])).toEqual(["Chicken breast, grilled"]);
    expect(await fromPhoto(["dragon fruit", "broccoli", "custard"])).toEqual(["Broccoli, steamed"]);
  });
});
