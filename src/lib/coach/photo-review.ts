import type { MealRecord } from "@/lib/fuelwell-data";
import { actionId } from "@/lib/coach/action-id";

/**
 * A meal whose foods, portions or numbers come from an image is never saved by the turn
 * that proposed it. The turn shows a review card and the save happens on the user's tap.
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

export function photoReviewPrompt(meal: MealRecord): string {
  const foods = meal.items.map((item) => {
    const servings = item.servings === 1 ? "" : ` (${amount(item.servings)} servings)`;
    return `${item.name}${servings}: ${amount(item.calories)} kcal, ${amount(item.protein)} g protein, ${amount(item.carbs)} g carbs, ${amount(item.fat)} g fat`;
  });
  return `Save this photo estimate to ${meal.mealType}? ${foods.join("; ")}. These numbers are estimated from your photo, so check them before you save.`;
}

/** The input the card shows and sends back. A custom meal never shows a claim of typed numbers. */
export function photoReviewCardInput(toolName: string, input: unknown): unknown {
  return toolName === "log_custom_meal" && input && typeof input === "object"
    ? { ...input, macros_source: "photo_estimate" }
    : input;
}

/**
 * The photo a meal the model proposes would come from: the newest in the history the model
 * is given, found on the turn that carried the image or on a later row that carries the
 * photo. A saved card does not release it, because any further meal could still be read from
 * it; it holds until every such row has left that history. Null when none.
 */
export function openPhotoReview(
  history: ReadonlyArray<{ role: string; id?: string; image?: boolean; photo?: string }>,
): string | null {
  for (const message of history.toReversed()) {
    if (message.photo) return message.photo;
    if (message.role === "user" && message.image === true && message.id) return message.id;
  }
  return null;
}

/**
 * The one save a photo allows for one meal: a second card for the same meal from the same
 * photo saves nothing, a card for any other meal from it saves its own.
 */
export function photoMealUse(photoId: string, meal: MealRecord): string {
  return actionId(photoId, "photo-meal", JSON.stringify(photoReviewTarget("", meal).state));
}

/** The receipt key of the one save a review card can make, so a second tap finds the first. */
export function photoReviewRequestKey(nonceHash: string): string {
  return `coach-photo-review:${nonceHash}`;
}

export const PHOTO_REVIEW = {
  paused:
    "Paused: nothing was saved. These numbers come from a photo, so a review card was shown. Tell the user to check the numbers on the card and confirm or cancel it, then stop. Do not say the meal was logged.",
  oneAtATime:
    "Not saved. A review card for another meal from this photo is already waiting. Tell the user to confirm or cancel that card first, then ask for this meal again. Do not say this meal was logged.",
  signIn: "Not saved. Sign in to save a meal estimated from a photo.",
  unavailable: "Not saved. The review card could not be prepared, so nothing was changed. The user can ask again.",
  replyCard: "Nothing is saved yet. These numbers are estimated from your photo, so check the card, then confirm or cancel it.",
  saved: "Saved as a photo estimate. Today's totals are updated.",
  alreadySaved: "That meal was already saved from this card, so nothing was saved twice.",
  cancelled: "Cancelled. Nothing was saved.",
  cancelAfterSave: "That meal was already saved from this card, so there is nothing to cancel. Ask me to delete it if you want it removed.",
  stale: "That card no longer matches, so nothing was saved. Ask me again for a fresh card.",
  otherCardSaved: "A meal from that photo was already saved from another card, so nothing was saved again.",
} as const;
