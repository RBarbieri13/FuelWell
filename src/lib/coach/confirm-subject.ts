import { sumMealItems } from "@/lib/fuelwell-data";
import type { MealItem } from "@/lib/fuelwell-data";
import type { CoachConfirmSubject } from "@/lib/coach/types";

/** What a confirm card can show about the record it changes, read from the target it was issued for. */
export function confirmSubjectFrom(state: unknown): CoachConfirmSubject | undefined {
  if (!state || typeof state !== "object") return undefined;
  const record = state as { name?: unknown; mealType?: unknown; items?: unknown; durationMin?: unknown };
  if (typeof record.name !== "string") return undefined;
  if (Array.isArray(record.items)) {
    return {
      kind: "meal",
      name: record.name,
      ...(typeof record.mealType === "string" ? { slot: record.mealType } : {}),
      before: sumMealItems(record.items as MealItem[]),
    };
  }
  if (typeof record.durationMin === "number") return { kind: "workout", name: record.name };
  return undefined;
}
