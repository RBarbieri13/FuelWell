import { nutritionSourceLabel, type NutritionSource } from "@/lib/fuelwell-data";
import type { DataSource, MealConfidence } from "@/lib/goal-context";

export type MealMacroSource = "database" | "generated_estimate" | "user_stated" | "description_estimate" | "photo_estimate";

/**
 * What the server saw, as opposed to what the model says about it. hasImage covers an
 * image on this request and one on the user's previous turn of the conversation.
 */
export type CoachTurnFacts = { hasImage: boolean; userText: string };

export type StatedMacros = Partial<Record<"kcal" | "protein" | "carbs" | "fat", number>>;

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
  generated_estimate: {
    nutritionSource: "generated_food_estimate",
    confidence: "estimate",
    dataSource: "estimate",
    note: "Macro source: FuelWell estimate for this food; review before relying on it.",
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

/**
 * The label for a source that is already stored, for a change that leaves the numbers
 * alone. A stored source outside the table keeps its own name.
 */
export function describeStoredMacroSource(stored: NutritionSource | undefined) {
  const known = (Object.keys(MACRO_SOURCES) as MealMacroSource[]).find((source) => MACRO_SOURCES[source].nutritionSource === stored);
  if (known) return describeMealMacroSource(known);
  const database = stored === "restaurant_database" || stored === "barcode_sample";
  return {
    source: stored ?? "not_recorded",
    nutritionSource: stored,
    confidence: (database ? "database" : "estimate") as MealConfidence,
    dataSource: (database ? "database" : "estimate") as DataSource,
    note: stored ? `Macro source: ${nutritionSourceLabel[stored]}.` : "Macro source: not recorded.",
  };
}

const MACRO_WORD = {
  kcal: "(?:kcal|cals?|calories?)",
  protein: "protein",
  carbs: "(?:carbs?|carbohydrates?)",
  fat: "fats?",
};
const ANY_MACRO_WORD = `(?:${Object.values(MACRO_WORD).join("|")})`;
const AMOUNT = "(\\d+(?:\\.\\d+)?)";

/**
 * A number counts as stated for a macro only when the user wrote it next to that macro's
 * word: "620 calories", "32g protein", "protein: 32". A bare number, or one that reads as
 * belonging to the next macro word, does not.
 */
function statesMacro(text: string, macro: keyof typeof MACRO_WORD, value: number): boolean {
  // Only spaces join a number to its word: a line break, comma or full stop ends the pairing,
  // so a list with one macro per line reads line by line.
  const grams = macro === "kcal" ? "" : "(?:[ \\t]*(?:g|grams?))?";
  const forms = [
    new RegExp(`(?<![\\d.])${AMOUNT}${grams}[ \\t-]*(?:of[ \\t]+)?${MACRO_WORD[macro]}\\b`, "gi"),
    new RegExp(`\\b${MACRO_WORD[macro]}[ \\t]*(?:[:=]|is|was|of)?[ \\t]*${AMOUNT}(?![\\d.])(?![ \\t]*(?:g|grams?)?[ \\t-]*(?:of[ \\t]+)?${ANY_MACRO_WORD}\\b)`, "gi"),
  ];
  return forms.some((form) => [...text.matchAll(form)].some((match) => Number(match[1]) === value));
}

function statesEveryMacro(text: string, macros: StatedMacros): boolean {
  const withoutThousandsSeparators = text.replace(/(\d),(?=\d{3}(?!\d))/g, "$1");
  const entries = Object.entries(macros) as Array<[keyof typeof MACRO_WORD, number]>;
  return entries.length > 0 && entries.every(([macro, value]) => statesMacro(withoutThousandsSeparators, macro, value));
}

/**
 * The model's macros_source is a claim, not a fact. A turn that carried an
 * image is a photo estimate whatever the model says, and "user stated" stands
 * only when the user's own message for that turn states each number for its macro.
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
    statesEveryMacro(input.turn.userText, input.macros)
  ) {
    return "user_stated";
  }
  return "description_estimate";
}

/**
 * The source of numbers a meal edit changes. An image decides first; the user's own
 * message decides next, and only for the numbers that change.
 */
export function resolveEditedMealMacroSource(input: { changed: StatedMacros; turn?: CoachTurnFacts }): MealMacroSource {
  if (input.turn?.hasImage) return "photo_estimate";
  return input.turn && statesEveryMacro(input.turn.userText, input.changed) ? "user_stated" : "description_estimate";
}
