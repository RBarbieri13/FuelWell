import { FOOD_DATABASE, type FoodItem } from "@/lib/food-database";
import { normalizeSearchText } from "@/lib/search-utils";
import type { MacroTotals } from "@/lib/fuelwell-data";
import {
  createCoachProviderClient,
  providerModelCandidates,
  resolveCoachProviderConfig,
} from "@/lib/coach/provider-client";
import { MeteringError, meteredProviderCall, providerAttemptIds } from "@/lib/coach/paid-usage";

export type PhotoEstimateCandidate = {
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

function oneEditApart(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let same = 0;
  while (same < a.length && same < b.length && a[same] === b[same]) same += 1;
  return a.slice(same + (a.length >= b.length ? 1 : 0)) === b.slice(same + (b.length >= a.length ? 1 : 0));
}

// Whole words only: "bread" is not "breaded" and "apples" is not "applesauce".
// A typo needs six letters, so "green" is not "greek".
function sameWord(a: string, b: string, allowTypo: boolean) {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (long === `${short}s` || long === `${short.replace(/y$/, "i")}es`) return true;
  return allowTypo && short.length >= 6 && oneEditApart(short, long);
}

const isFoodWord = (word: string) =>
  FOODS.some(({ primary }) => primary.length === 1 && sameWord(primary[0], word, false));

/**
 * Name only: category and tags would let "dragon fruit" settle on any fruit. Every word of the
 * text must be in the food's name, and the text must cover what the food is, so "beef stew" is
 * not Ground beef and "sweet potatoes" is Sweet potato, baked. A lone word may instead name a
 * kind of food by its head word: "rice" is a rice, never Rice noodles, and "cheese" is a cheese,
 * never Cheese puffs. Typos are tried only when nothing matches as spelled.
 */
function confidentFood(text: string): FoodItem | null {
  const exact = byExactName.get(normalizeSearchText(text));
  if (exact) return exact;
  const terms = meaningfulWords(text);
  if (terms.length === 0) return null;
  for (const allowTypo of [false, true]) {
    const says = (word: string) => terms.some((term) => sameWord(term, word, allowTypo));
    const named = FOODS.filter(({ name }) => terms.every((term) => name.some((word) => sameWord(term, word, allowTypo))));
    const whole = named.find(({ primary }) => primary.length > 0 && primary.every(says));
    if (whole) return whole.food;
    const kinds = terms.length === 1
      ? named.filter(({ primary }) => primary.length > 0 && says(primary[primary.length - 1]))
      : [];
    // A food named after another food is a dish or a stand-in, not a variety: "rice" is not Cauliflower rice.
    const kind = kinds.find(({ primary }) => primary.every((word) => says(word) || !isFoodWord(word))) ?? kinds[0];
    if (kind) return kind.food;
  }
  return null;
}

function candidateFromName(name: string, source: PhotoEstimateCandidate["source"]): PhotoEstimateCandidate | null {
  const food = confidentFood(name);
  if (!food) return null;
  const serving = food.commonServings[1] ?? food.commonServings[0] ?? { label: "100 g", amount: 100 };
  const f = serving.amount / 100;
  return {
    name: food.name,
    portionLabel: serving.label,
    totals: {
      calories: Math.round(food.per100.kcal * f),
      protein: Math.round(food.per100.protein * f),
      carbs: Math.round(food.per100.carbs * f),
      fat: Math.round(food.per100.fat * f),
    },
    source,
    sourceNote:
      source === "vision_model"
        ? "The photo suggests this food. Nutrition uses a FuelWell database serving. Check the assumed portion."
        : "Your description suggests this food. Nutrition uses a FuelWell database serving. Check the assumed portion.",
  };
}

export function estimateFromDescription(description: string): PhotoEstimateCandidate[] {
  // A database name is one food, even when it has a comma or an "and" in it.
  const named = byExactName.has(normalizeSearchText(description));
  const parts = (named ? [description] : description.split(/[,;\n]+/))
    .map((part) => part.trim())
    .filter((part) => part.length >= 2);
  const candidates: PhotoEstimateCandidate[] = [];
  for (const part of parts) {
    const whole = candidateFromName(part, "description_search");
    // "X and Y" can be one dish. It is two foods only when both halves are foods.
    const halves = whole ? [whole] : part.split(/\band\b/i)
      .map((half) => half.trim())
      .filter((half) => half.length >= 2)
      .map((half) => candidateFromName(half, "description_search"));
    if (halves.length === 0 || halves.includes(null)) continue;
    for (const candidate of halves) {
      if (candidate && candidates.length < 4 && !candidates.some((c) => c.name === candidate.name)) {
        candidates.push(candidate);
      }
    }
    if (candidates.length === 4) break;
  }
  return candidates;
}

export async function estimateFromImage(input: {
  dataUrl: string;
  description?: string;
}, userId: string, requestKey: string | null = null): Promise<PhotoEstimateResult> {
  const enabled = process.env.PHOTO_LOGGING_ENABLED === "true";
  if (!enabled) {
    return {
      enabled: false,
      candidates: input.description ? estimateFromDescription(input.description) : [],
      reviewRequired: true,
      sourceNote:
        "Photo AI is behind a kill switch. Draft candidates can come from your description, but the photo itself was not analyzed.",
    };
  }

  const providerConfig = resolveCoachProviderConfig();
  if (!providerConfig) {
    return {
      enabled: false,
      candidates: input.description ? estimateFromDescription(input.description) : [],
      reviewRequired: true,
      sourceNote:
        "Photo AI is enabled but no approved server provider is configured. No image analysis ran.",
    };
  }

  const match = input.dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if (!match) {
    return {
      enabled: false,
      candidates: input.description ? estimateFromDescription(input.description) : [],
      reviewRequired: true,
      sourceNote: "Unsupported image format. Use JPG, PNG, or WebP.",
    };
  }

  const anthropic = createCoachProviderClient(providerConfig);
  const models = providerModelCandidates(
    providerConfig,
    process.env.PHOTO_LOGGING_MODEL ?? "claude-haiku-4-5",
  );
  let message: Awaited<ReturnType<typeof anthropic.messages.create>> | null = null;
  const nextAttemptId = providerAttemptIds(userId, "photo", requestKey);
  for (const model of models) {
    try {
      const result = await meteredProviderCall(userId, "photo", model, 500, 0, (requestOptions) => anthropic.messages.create({
        model,
        max_tokens: 500,
        system:
          "Identify likely foods in the meal photo. Return only JSON: {\"foods\":[\"short food name\"]}. Do not estimate calories.",
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image",
                source: { type: "base64", media_type: match[1] as "image/jpeg" | "image/png" | "image/webp", data: match[2] },
              },
              {
                type: "text",
                text: input.description
                  ? `User note: ${input.description}`
                  : "List the likely foods in this meal photo.",
              },
            ],
          },
        ],
      }, requestOptions), nextAttemptId());
      message = result.message;
      break;
    } catch (error) {
      if (error instanceof MeteringError) throw error;
      // Try the next approved vision-capable Gateway model.
    }
  }
  if (!message) {
    return {
      enabled: false,
      candidates: input.description ? estimateFromDescription(input.description) : [],
      reviewRequired: true,
      sourceNote:
        "Photo analysis is temporarily unavailable. Any draft comes from your description and must be reviewed before saving.",
    };
  }
  const text = message.content.find((block) => block.type === "text")?.text ?? "{}";
  let names: string[] = [];
  try {
    const parsed = JSON.parse(text) as { foods?: string[] };
    names = Array.isArray(parsed.foods) ? parsed.foods.filter((food): food is string => typeof food === "string" && food.length <= 200).slice(0, 4) : [];
  } catch {
    names = [];
  }
  const candidates = names
    .map((name) => candidateFromName(name, "vision_model"))
    .filter((candidate): candidate is PhotoEstimateCandidate => candidate !== null);
  return {
    enabled: true,
    candidates,
    reviewRequired: true,
    sourceNote: "AI photo estimate. Review every item before saving; no meal is auto-logged.",
  };
}
