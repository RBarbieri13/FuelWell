import type { NutritionSource } from "@/lib/fuelwell-data";
import type { DataSource, MealConfidence } from "@/lib/goal-context";

export type MealMacroSource = "database" | "user_stated" | "description_estimate" | "photo_estimate";

/** What the server saw in the request, as opposed to what the model says about it. */
export type CoachTurnFacts = { hasImage: boolean; userText: string };

const MACRO_SOURCES: Record<MealMacroSource, {
  nutritionSource: NutritionSource;
  confidence: MealConfidence;
  dataSource: DataSource;
  note: string;
}> = {
  database: {
    nutritionSource: "food_database",
    confidence: "database",
    dataSource: "database",
    note: "Macro source: FuelWell food database.",
  },
  user_stated: {
    nutritionSource: "manual",
    confidence: "manual",
    dataSource: "user_entered",
    note: "Macro source: user-entered.",
  },
  description_estimate: {
    nutritionSource: "description_estimate",
    confidence: "estimate",
    dataSource: "estimate",
    note: "Macro source: estimate from your description; review before relying on it.",
  },
  photo_estimate: {
    nutritionSource: "photo_estimate",
    confidence: "estimate",
    dataSource: "estimate",
    note: "Macro source: estimate from your photo; review before relying on it.",
  },
};

/**
 * The stored item label, the card badge and the source sentence for a
 * Coach-logged meal all come from one row here, so they cannot disagree.
 */
export function describeMealMacroSource(source: MealMacroSource) {
  return { source, ...MACRO_SOURCES[source] };
}

function statesEveryNumber(text: string, values: number[]): boolean {
  const withoutThousandsSeparators = text.replace(/(\d),(?=\d{3}(?!\d))/g, "$1");
  const stated = new Set((withoutThousandsSeparators.match(/\d+(?:\.\d+)?/g) ?? []).map(Number));
  return values.every((value) => stated.has(value));
}

/**
 * The model's macros_source is a claim, not a fact. A turn that carried an
 * image is a photo estimate whatever the model says, and "user stated" stands
 * only when every number is in the user's own message for that turn.
 */
export function resolveCustomMealMacroSource(input: {
  declared?: "user_stated" | "estimate" | "photo_estimate";
  macros: { kcal: number; protein: number; carbs: number; fat: number };
  turn?: CoachTurnFacts;
}): MealMacroSource {
  if (input.turn?.hasImage || input.declared === "photo_estimate") return "photo_estimate";
  if (
    input.declared === "user_stated" &&
    input.turn &&
    statesEveryNumber(input.turn.userText, Object.values(input.macros))
  ) {
    return "user_stated";
  }
  return "description_estimate";
}
