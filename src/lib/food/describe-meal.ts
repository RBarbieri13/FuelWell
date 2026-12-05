import { FOOD_DATABASE, type FoodItem } from "@/lib/food-database";
import { normalizeSearchText } from "@/lib/search-utils";
import type { MacroTotals } from "@/lib/fuelwell-data";

export type PhotoEstimateCandidate = {
  /** Database food, so the review can offer that food's servings. */
  foodId?: string;
  name: string;
  portionLabel: string;
  totals: MacroTotals;
  source: "vision_model" | "description_search";
  sourceNote: string;
};

export type PhotoEstimateResult = {
  enabled: boolean;
  candidates: PhotoEstimateCandidate[];
  reviewRequired: true;
  sourceNote: string;
  /** Words from the description or the photo that matched no food with confidence. */
  unmatched?: string[];
};

const meaningfulWords = (text: string) =>
  normalizeSearchText(text).split(" ").filter((word) => word.length >= 3 && /[a-z]/.test(word));

// primary is what the food is, without how it was prepared: "Chicken breast, grilled" is chicken breast.
const FOODS = FOOD_DATABASE.map((food) => ({
  food,
  name: meaningfulWords(food.name),
  primary: meaningfulWords(food.name.split(/[,(]|\sw\/\s/)[0]),
}));
const byExactName = new Map(FOOD_DATABASE.map((food) => [normalizeSearchText(food.name), food]));

// Whole words only: "bread" is not "breaded" and "apples" is not "applesauce".
function sameWord(a: string, b: string) {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return long === `${short}s` || long === `${short.replace(/y$/, "i")}es`;
}

const isFoodWord = (word: string) =>
  FOODS.some(({ primary }) => primary.length === 1 && sameWord(primary[0], word));

/**
 * Name only: category and tags would let "dragon fruit" settle on any fruit. Every word of the
 * text must be in the food's name, and the text must cover what the food is, so "beef stew" is
 * not Ground beef and "sweet potatoes" is Sweet potato, baked. There is no typo correction:
 * "custard" is a real food that is not Mustard. A lone word may name a kind the database holds
 * several of ("rice", "cheese"); the pick is then returned with `kind` so it is shown as one of
 * several. A kind with a single member is not that food: "fruit" is not Passion fruit.
 */
function confidentFood(text: string): { food: FoodItem; kind?: string } | null {
  const exact = byExactName.get(normalizeSearchText(text));
  if (exact) return { food: exact };
  const terms = meaningfulWords(text);
  if (terms.length === 0) return null;
  const says = (word: string) => terms.some((term) => sameWord(term, word));
  const named = FOODS.filter(({ name }) => terms.every((term) => name.some((word) => sameWord(term, word))));
  const whole = named.find(({ primary }) => primary.length > 0 && primary.every(says));
  if (whole) return { food: whole.food };
  if (terms.length !== 1) return null;
  const kinds = named.filter(({ primary }) => primary.length > 0 && says(primary[primary.length - 1]));
  if (kinds.length < 2) return null;
  // A food named after another food is a dish or a stand-in, not a variety: "rice" is not Cauliflower rice.
  const kind = kinds.find(({ primary }) => primary.every((word) => says(word) || !isFoodWord(word))) ?? kinds[0];
  return { food: kind.food, kind: terms[0] };
}

export function candidateFromName(name: string, source: PhotoEstimateCandidate["source"]): PhotoEstimateCandidate | null {
  const match = confidentFood(name);
  if (!match) return null;
  const { food, kind } = match;
  const suggests = source === "vision_model" ? "The photo suggests" : "Your description suggests";
  const serving = food.commonServings[1] ?? food.commonServings[0] ?? { label: "100 g", amount: 100 };
  const f = serving.amount / 100;
  return {
    foodId: food.id,
    name: food.name,
    portionLabel: serving.label,
    totals: {
      calories: Math.round(food.per100.kcal * f),
      protein: Math.round(food.per100.protein * f),
      carbs: Math.round(food.per100.carbs * f),
      fat: Math.round(food.per100.fat * f),
    },
    source,
    sourceNote: kind
      ? `${suggests} ${kind}, and several foods match. This is one of them. Use Search if yours is different. Nutrition uses a FuelWell database serving. Check the assumed portion.`
      : `${suggests} this food. Nutrition uses a FuelWell database serving. Check the assumed portion.`,
  };
}

export function estimateFromDescription(description: string): PhotoEstimateCandidate[] {
  return readDescription(description).candidates;
}

/** Candidates plus the parts of the description that matched nothing, so none go missing. */
export function readDescription(description: string): { candidates: PhotoEstimateCandidate[]; unmatched: string[] } {
  // A database name is one food, even when it has a comma or an "and" in it.
  const named = byExactName.has(normalizeSearchText(description));
  const parts = (named ? [description] : description.split(/[,;\n]+/))
    .map((part) => part.trim())
    .filter((part) => part.length >= 2);
  const candidates: PhotoEstimateCandidate[] = [];
  const unmatched: string[] = [];
  for (const part of parts) {
    const whole = candidateFromName(part, "description_search");
    // "X and Y" can be one dish. It is two foods only when both halves are foods.
    const halves = whole ? [whole] : part.split(/\band\b/i)
      .map((half) => half.trim())
      .filter((half) => half.length >= 2)
      .map((half) => candidateFromName(half, "description_search"));
    if (halves.length === 0 || halves.includes(null)) {
      if (unmatched.length < 6) unmatched.push(part);
      continue;
    }
    for (const candidate of halves) {
      if (candidate && candidates.length < 4 && !candidates.some((c) => c.name === candidate.name)) {
        candidates.push(candidate);
      }
    }
    if (candidates.length === 4) break;
  }
  return { candidates, unmatched };
}
