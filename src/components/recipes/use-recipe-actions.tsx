"use client";

import { useCallback, useState } from "react";
import { createPortal } from "react-dom";
import { Toast, useUndoToast } from "@/components/ui/toast";
import { formatMealType, type MealType } from "@/lib/fuelwell-data";
import { groceryAddMessage } from "@/lib/meal-plan-logic";
import { onGroceryList, scaledIngredients } from "@/lib/recipe-browse";
import { recipeNutritionSource, type Recipe } from "@/lib/recipes-data";
import { addMeal, removeMeal } from "@/lib/use-day-log";
import {
  getGrocerySnapshot,
  inferGroceryCategory,
  inferGroceryDetails,
  setGroceryItems,
} from "@/lib/use-grocery-list";
import { getMealPlanSnapshot, plannedMealFromRecipe, setPlanMeal, type PlanSlot } from "@/lib/use-meal-plan";

export type ActionResult = { ok: true } | { ok: false; error: string };

/**
 * Log, plan and add-to-groceries for a recipe, each a single tap undone from
 * one toast (DECISIONS call 5). Owned by the page, so the toast outlives the
 * sheet or card that asked for it. Render `toasts` once.
 */
export function useRecipeActions() {
  const { showUndo, undoToast } = useUndoToast();
  const [notice, setNotice] = useState<{ key: number; text: string } | null>(null);

  const note = useCallback((text: string) => setNotice({ key: Date.now(), text }), []);

  const logRecipe = useCallback(
    async (recipe: Recipe, slot: MealType): Promise<ActionResult> => {
      const result = await addMeal({
        mealType: slot,
        name: recipe.title,
        items: [
          {
            name: recipe.title,
            nutritionSource: recipeNutritionSource(recipe),
            servings: 1,
            calories: recipe.perServing.calories,
            protein: recipe.perServing.protein,
            carbs: recipe.perServing.carbs,
            fat: recipe.perServing.fat,
          },
        ],
      });
      if (!result.ok) {
        note(`Meal was not saved: ${result.error}`);
        return result;
      }
      const mealId = result.value.id;
      showUndo(`${recipe.title} added to today's ${formatMealType(slot).toLowerCase()}.`, () => {
        void removeMeal(mealId);
      });
      return { ok: true };
    },
    [note, showUndo],
  );

  const planRecipe = useCallback(
    async (recipe: Recipe, dayId: string, slot: PlanSlot): Promise<ActionResult> => {
      const day = getMealPlanSnapshot().days.find((candidate) => candidate.id === dayId);
      if (!day) return { ok: false, error: "That day is not in this week's plan." };
      const previous = day.meals.find((meal) => meal.slot === slot);
      const result = await setPlanMeal(day.id, slot, plannedMealFromRecipe(slot, recipe, "added"));
      if (!result.ok) {
        note(`Plan was not saved: ${result.error}`);
        return result;
      }
      showUndo(`${recipe.title} planned for ${day.label} ${slot.toLowerCase()}.`, () => {
        if (previous) void setPlanMeal(day.id, slot, previous);
      });
      return { ok: true };
    },
    [note, showUndo],
  );

  const addIngredients = useCallback(
    async (recipe: Recipe, servings: number): Promise<ActionResult & { added?: number }> => {
      const before = getGrocerySnapshot().items;
      const names = before.map((item) => item.name);
      const needed = scaledIngredients(recipe, servings);
      const additions = needed
        .filter((ingredient) => !onGroceryList(ingredient.item, names))
        .map((ingredient) => {
          const category = inferGroceryCategory(ingredient.item);
          return {
            // A stored id from the start: saving replaces any other kind, and Undo finds its rows by id.
            id: crypto.randomUUID(),
            name: ingredient.item,
            amount: ingredient.amount,
            category,
            source: recipe.title,
            checked: false,
            ...inferGroceryDetails(ingredient.item, ingredient.amount, category),
          };
        });
      const already = needed.length - additions.length;
      if (additions.length === 0) {
        note(`All ${already} ingredients are already on your list.`);
        return { ok: true, added: 0 };
      }
      const result = await setGroceryItems([...additions, ...before]);
      if (!result.ok) {
        note(`Groceries were not saved: ${result.error}`);
        return result;
      }
      showUndo(groceryAddMessage(additions.length, already, { one: "ingredient", other: "ingredients" }), () => {
        const added = new Set(additions.map((item) => item.id));
        void setGroceryItems(getGrocerySnapshot().items.filter((item) => !added.has(item.id)));
      });
      return { ok: true, added: additions.length };
    },
    [note, showUndo],
  );

  const toasts = (
    <>
      {undoToast}
      {notice &&
        typeof document !== "undefined" &&
        createPortal(
          <Toast key={notice.key} onDismiss={() => setNotice(null)} duration={4000}>
            {notice.text}
          </Toast>,
          document.body,
        )}
    </>
  );

  return { logRecipe, planRecipe, addIngredients, toasts };
}
