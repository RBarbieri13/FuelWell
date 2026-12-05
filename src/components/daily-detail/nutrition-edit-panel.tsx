"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Copy, Pencil, Plus, Save, Trash2 } from "lucide-react";
import {
  Button,
  buttonBaseStyles,
  buttonSizeStyles,
  buttonVariantStyles,
} from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SectionHeader } from "@/components/ui/section-header";
import { cn } from "@/lib/utils/cn";
import { formatMealType, type MealType } from "@/lib/fuelwell-data";
import { useDayLog } from "@/lib/use-day-log";

const mealTypes: MealType[] = ["breakfast", "lunch", "dinner", "snack"];

/** One field recipe for every control in this panel (README 8.6). */
const FIELD_CLASS =
  "h-12 w-full min-w-0 rounded-full bg-surface px-4 text-base text-ink ring-1 ring-inset ring-hairline-strong outline-none transition-shadow duration-200 ease-out-soft placeholder:text-ink-subtle focus-visible:ring-2 focus-visible:ring-primary-500";

const FIELD_LABEL_CLASS = "mb-1.5 block text-[13px] font-semibold text-ink";

/** Small pill button shared by the row-level actions below. */
const ROW_ACTION_CLASS = cn(buttonBaseStyles, buttonSizeStyles.sm, "ring-1 ring-inset ring-hairline-strong");

/** Returns a number within [0, max], or null when the string is not valid. */
function parseMacro(value: string, max: number): number | null {
  if (value.trim() === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > max) return null;
  return n;
}

export function NutritionEditPanel() {
  const { meals, addMeal, duplicateMeal, updateMealItem, removeMeal } = useDayLog();
  const [mealType, setMealType] = useState<MealType>("dinner");
  const [mealName, setMealName] = useState("");
  const [itemName, setItemName] = useState("");
  const [calories, setCalories] = useState("");
  const [protein, setProtein] = useState("");
  const [carbs, setCarbs] = useState("");
  const [fat, setFat] = useState("");
  const [showLoggedItems, setShowLoggedItems] = useState(false);
  const [editingItem, setEditingItem] = useState<{ mealId: string; itemId: string } | null>(null);
  const [editValues, setEditValues] = useState({ calories: "", protein: "", carbs: "", fat: "" });

  const parsedCalories = parseMacro(calories, 10000);
  const canSubmit = itemName.trim().length > 0 || parsedCalories !== null;

  function addQuickMeal() {
    if (!canSubmit) return;
    const name = mealName.trim() || `${formatMealType(mealType)} entry`;
    const item = itemName.trim() || name;
    addMeal({
      mealType,
      name,
      items: [
        {
          name: item,
          servings: 1,
          calories: parsedCalories ?? 0,
          protein: parseMacro(protein, 1000) ?? 0,
          carbs: parseMacro(carbs, 1000) ?? 0,
          fat: parseMacro(fat, 1000) ?? 0,
        },
      ],
    });
    setMealName("");
    setItemName("");
    setCalories("");
    setProtein("");
    setCarbs("");
    setFat("");
  }

  return (
    <Card className="min-w-0 space-y-4">
      <SectionHeader
        as="h2"
        title="Add or edit meals"
        description="Correct the daily score here, or jump to the full meal logger for barcode and guided entry."
        action={
          <Link
            href="/app/log"
            className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.sm)}
          >
            Log meal page
            <ArrowRight className="size-3.5" strokeWidth={2.4} />
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-[0.8fr_1fr_repeat(4,0.52fr)_auto] xl:items-end">
        <label className="col-span-2 block min-w-0 sm:col-span-2 xl:col-span-1">
          <span className={FIELD_LABEL_CLASS}>Meal</span>
          <select
            value={mealType}
            onChange={(event) => setMealType(event.target.value as MealType)}
            className={FIELD_CLASS}
            aria-label="Meal type"
          >
            {mealTypes.map((type) => (
              <option key={type} value={type}>
                {formatMealType(type)}
              </option>
            ))}
          </select>
        </label>
        <label className="col-span-2 block min-w-0 sm:col-span-2 xl:col-span-1">
          <span className={FIELD_LABEL_CLASS}>Food</span>
          <input
            value={itemName}
            onChange={(event) => setItemName(event.target.value)}
            placeholder="Food or meal name"
            className={FIELD_CLASS}
          />
        </label>
        <MacroInput label="Calories" value={calories} onChange={setCalories} />
        <MacroInput label="Protein g" value={protein} onChange={setProtein} />
        <MacroInput label="Carbs g" value={carbs} onChange={setCarbs} />
        <MacroInput label="Fat g" value={fat} onChange={setFat} />
        <Button
          type="button"
          onClick={addQuickMeal}
          disabled={!canSubmit}
          className="col-span-2 sm:col-span-4 xl:col-span-1 xl:min-h-12"
        >
          <Plus className="size-3.5" strokeWidth={2.4} />
          Add
        </Button>
      </div>

      {/* Says why Add is unavailable instead of leaving a dead disabled button. */}
      <p
        className={cn(
          "text-xs leading-normal",
          canSubmit ? "font-semibold text-primary-700" : "text-ink-muted"
        )}
        aria-live="polite"
      >
        {canSubmit
          ? "Ready to add — this entry counts toward today's totals immediately."
          : "Add a food name or a calorie figure to enable Add."}
      </p>

      {meals.length > 0 && (
        <div className="space-y-3">
          <Button
            type="button"
            variant="secondary"
            aria-expanded={showLoggedItems}
            onClick={() => setShowLoggedItems((open) => !open)}
            className="w-full"
          >
            <Pencil className="size-3.5" strokeWidth={2.4} />
            {showLoggedItems ? "Hide logged items" : "Edit logged items"}
          </Button>
          {showLoggedItems && (
            // Rows inside the card: one hairline edge, soft dividers, no second shadow.
            <div className="min-w-0 divide-y divide-hairline-soft overflow-hidden rounded-inner border border-hairline">
              {meals.map((meal) => (
                <div key={meal.id} className="px-4 py-3.5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[15px] font-semibold leading-snug text-ink">{formatMealType(meal.mealType)}</p>
                      <p className="mt-0.5 break-words text-xs text-ink-muted">{meal.name}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => duplicateMeal(meal.id)}
                        className={cn(ROW_ACTION_CLASS, buttonVariantStyles.secondary)}
                      >
                        <Copy className="size-3.5" strokeWidth={2.4} />
                        Duplicate
                      </button>
                      <button
                        type="button"
                        onClick={() => removeMeal(meal.id)}
                        className={cn(ROW_ACTION_CLASS, buttonVariantStyles.danger)}
                      >
                        <Trash2 className="size-3.5" strokeWidth={2.4} />
                        Delete meal
                      </button>
                    </div>
                  </div>
                  <div className="grid gap-2">
                    {meal.items.map((item) => {
                      const isEditing =
                        editingItem?.mealId === meal.id && editingItem.itemId === item.id;
                      return (
                        <div
                          key={item.id}
                          className={cn(
                            "grid min-w-0 gap-2 rounded-inner bg-page px-3.5 py-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center",
                            isEditing && "ring-1 ring-inset ring-primary-300"
                          )}
                        >
                          <div className="min-w-0">
                            <p className="break-words text-sm font-semibold text-ink">{item.name}</p>
                            <p className="mt-0.5 text-xs text-ink-muted">
                              {item.calories} kcal · {item.protein}g protein · {item.carbs}g carbs · {item.fat}g fat
                            </p>
                          </div>
                          {isEditing ? (
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-[5.5rem_5.5rem_5.5rem_5.5rem_auto] sm:items-end">
                              <MacroInput label="Calories" value={editValues.calories} onChange={(value) => setEditValues((current) => ({ ...current, calories: value }))} compact />
                              <MacroInput label="Protein g" value={editValues.protein} onChange={(value) => setEditValues((current) => ({ ...current, protein: value }))} compact />
                              <MacroInput label="Carbs g" value={editValues.carbs} onChange={(value) => setEditValues((current) => ({ ...current, carbs: value }))} compact />
                              <MacroInput label="Fat g" value={editValues.fat} onChange={(value) => setEditValues((current) => ({ ...current, fat: value }))} compact />
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => {
                                  updateMealItem(meal.id, item.id, {
                                    calories: parseMacro(editValues.calories, 10000) ?? 0,
                                    protein: parseMacro(editValues.protein, 1000) ?? 0,
                                    carbs: parseMacro(editValues.carbs, 1000) ?? 0,
                                    fat: parseMacro(editValues.fat, 1000) ?? 0,
                                  });
                                  setEditingItem(null);
                                }}
                                className="col-span-2 sm:col-span-1"
                              >
                                <Save className="size-3.5" strokeWidth={2.4} />
                                Save
                              </Button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingItem({ mealId: meal.id, itemId: item.id });
                                setEditValues({
                                  calories: String(item.calories),
                                  protein: String(item.protein),
                                  carbs: String(item.carbs),
                                  fat: String(item.fat),
                                });
                              }}
                              aria-label={`Edit ${item.name}`}
                              className={cn(ROW_ACTION_CLASS, buttonVariantStyles.secondary, "justify-self-start")}
                            >
                              <Pencil className="size-3.5" strokeWidth={2.4} />
                              Edit item
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

function MacroInput({
  label,
  value,
  onChange,
  compact = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  compact?: boolean;
}) {
  return (
    <label className="block min-w-0">
      <span
        className={cn(
          "mb-1.5 block text-ink",
          compact ? "text-xs font-semibold" : "text-[13px] font-semibold"
        )}
      >
        {label}
      </span>
      <input
        type="number"
        inputMode="decimal"
        min={0}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="0"
        className={cn(FIELD_CLASS, "px-3.5", compact && "h-11")}
        aria-label={label}
      />
    </label>
  );
}
