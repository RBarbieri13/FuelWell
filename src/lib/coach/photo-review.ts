import type { MealRecord } from "@/lib/fuelwell-data";
import type { CoachTurnFacts } from "@/lib/coach/meal-macro-source";

/**
 * A meal the Coach model proposes, or one whose foods, portions or numbers come from an
 * image, is never saved by the turn that proposed it. The turn shows a review card and the
 * save happens on the user's tap.
 */

const amount = (value: number) => String(Math.round(value * 10) / 10);

/**
 * What the user approves on a review card. Ids and the clock are left out because a tool
 * run makes new ones every time; everything that is stored or shown is in.
 */
export function photoReviewTarget(date: string, meal: MealRecord) {
  return {
    date,
    review: "photo",
    state: {
      slot: meal.mealType,
      name: meal.name,
      items: meal.items.map((item) => ({
        name: item.name, servings: item.servings, source: item.nutritionSource ?? null,
        calories: item.calories, protein: item.protein, carbs: item.carbs, fat: item.fat,
      })),
    },
  };
}

export function isPhotoEstimate(meal: MealRecord): boolean {
  return meal.items.some((item) => item.nutritionSource === "photo_estimate");
}

export function photoReviewPrompt(meal: MealRecord): string {
  const foods = meal.items.map((item) => {
    const servings = item.servings === 1 ? "" : ` (${amount(item.servings)} servings)`;
    return `${item.name}${servings}: ${amount(item.calories)} kcal, ${amount(item.protein)} g protein, ${amount(item.carbs)} g carbs, ${amount(item.fat)} g fat`;
  });
  return isPhotoEstimate(meal)
    ? `Save this photo estimate to ${meal.mealType}? ${foods.join("; ")}. These numbers are estimated from your photo, so check them before you save.`
    : `Save this meal to ${meal.mealType}? ${foods.join("; ")}.`;
}

/**
 * The input the card shows and sends back. A custom meal carries the source its numbers
 * were given on the turn that proposed it, so the tap stores the same, and a meal from a
 * photo never shows a claim of typed numbers.
 */
export function photoReviewCardInput(toolName: string, input: unknown, meal: MealRecord): unknown {
  if (toolName !== "log_custom_meal" || !input || typeof input !== "object") return input;
  const source = meal.items[0]?.nutritionSource;
  return { ...input, macros_source: source === "photo_estimate" ? "photo_estimate" : source === "manual" ? "user_stated" : "estimate" };
}

/** Signed into a card whose meal comes from a photo. */
export const PHOTO_REVIEW_SUBJECT = "photo";

/**
 * The facts of the turn that proposed a card, as its tap gives them to the tool again. The
 * tap's own text is "yes", so numbers the user typed are restated from the signed input.
 */
export function photoReviewTurn(photo: boolean, input: unknown): CoachTurnFacts {
  const meal = input as { macros_source?: string; kcal?: number; protein?: number; carbs?: number; fat?: number };
  return {
    hasImage: photo,
    userText: meal?.macros_source === "user_stated"
      ? `${meal.kcal} kcal, ${meal.protein} g protein, ${meal.carbs} g carbs, ${meal.fat} g fat`
      : "",
  };
}

/** The receipt key of the one save a review card can make, so a second tap finds the first. */
export function photoReviewRequestKey(nonceHash: string): string {
  return `coach-photo-review:${nonceHash}`;
}

export const PHOTO_REVIEW = {
  paused:
    "Paused: nothing was saved. These numbers come from a photo, so a review card was shown. Tell the user to check the numbers on the card and confirm or cancel it, then stop. Do not say the meal was logged.",
  pausedMeal:
    "Paused: nothing was saved. A review card was shown so the user can check this meal. Tell the user to confirm or cancel it, then stop. Do not say the meal was logged.",
  oneAtATime:
    "Not saved. A review card for another meal is already waiting. Tell the user to confirm or cancel that card first, then ask for this meal again. Do not say this meal was logged.",
  signIn: "Not saved. Sign in to save a meal estimated from a photo.",
  unavailable: "Not saved. The review card could not be prepared, so nothing was changed. The user can ask again.",
  replyCard: "Nothing is saved yet. These numbers are estimated from your photo, so check the card, then confirm or cancel it.",
  saved: "Saved as a photo estimate. Today's totals are updated.",
  savedMeal: "Saved. Today's totals are updated.",
  alreadySaved: "That meal was already saved from this card, so nothing was saved twice.",
  cancelled: "Cancelled. Nothing was saved.",
  cancelAfterSave: "That meal was already saved from this card, so there is nothing to cancel. Ask me to delete it if you want it removed.",
  stale: "That card no longer matches, so nothing was saved. Ask me again for a fresh card.",
} as const;
