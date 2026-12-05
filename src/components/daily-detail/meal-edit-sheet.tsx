"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Copy, Plus, Trash2 } from "lucide-react";
import { Stepper } from "@/components/patterns/stepper";
import { Badge } from "@/components/ui/badge";
import { Button, buttonBaseStyles, buttonSizeStyles, buttonVariantStyles } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/utils/cn";
import { formatMealType, sumMealItems, type MealItem, type MealRecord, type MealType } from "@/lib/fuelwell-data";
import { MEAL_ORDER } from "@/lib/nutrition-day";
import { MacroInput, parseMacro } from "./nutrition-edit-panel";

type Draft = {
  id: string;
  name: string;
  nutritionSource?: MealItem["nutritionSource"];
  /** Servings and macros as they were when the sheet opened; scaling starts from these. */
  base: { servings: number; calories: number; protein: number; carbs: number; fat: number };
  servings: number;
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
};

function toDraft(item: MealItem): Draft {
  return {
    id: item.id,
    name: item.name,
    nutritionSource: item.nutritionSource,
    base: {
      servings: item.servings,
      calories: item.calories,
      protein: item.protein,
      carbs: item.carbs,
      fat: item.fat,
    },
    servings: item.servings,
    calories: String(item.calories),
    protein: String(item.protein),
    carbs: String(item.carbs),
    fat: String(item.fat),
  };
}

/** Macros at a new serving count, scaled from the values the sheet opened with. */
export function scaleDraft(draft: Draft, servings: number): Draft {
  const { base } = draft;
  if (base.servings <= 0) return { ...draft, servings };
  const ratio = servings / base.servings;
  const at = (value: number, places = 0) => String(Math.round(value * ratio * 10 ** places) / 10 ** places);
  return {
    ...draft,
    servings,
    calories: at(base.calories),
    protein: at(base.protein),
    carbs: at(base.carbs),
    fat: at(base.fat),
  };
}

function draftItem(draft: Draft): MealItem {
  return {
    id: draft.id,
    name: draft.name,
    ...(draft.nutritionSource ? { nutritionSource: draft.nutritionSource } : {}),
    servings: draft.servings,
    calories: parseMacro(draft.calories, 10000) ?? 0,
    protein: parseMacro(draft.protein, 1000) ?? 0,
    carbs: parseMacro(draft.carbs, 1000) ?? 0,
    fat: parseMacro(draft.fat, 1000) ?? 0,
  };
}

export type MealEditTarget = { meal: MealRecord; focusItemId?: string };

/**
 * Edit one logged meal without leaving the page (NUT-05): move it to another
 * slot, change servings (macros scale with them), correct an item's numbers,
 * or duplicate or delete it. Save writes the whole meal back in one step.
 */
export function MealEditSheet({
  target,
  onOpenChange,
  onSave,
  onDuplicate,
  onDelete,
}: {
  target: MealEditTarget | null;
  onOpenChange: (open: boolean) => void;
  onSave: (meal: MealRecord) => Promise<string | null>;
  onDuplicate: (meal: MealRecord) => void;
  onDelete: (meal: MealRecord) => void;
}) {
  // The header follows the draft, so servings changes show in its kcal.
  const [draft, setDraft] = useState<{ mealId: string; calories: number } | null>(null);
  const calories =
    target && draft?.mealId === target.meal.id ? draft.calories : target ? sumMealItems(target.meal.items).calories : 0;
  return (
    <Sheet
      open={target !== null}
      onOpenChange={onOpenChange}
      eyebrow={target ? `Edit meal · ${calories.toLocaleString()} kcal` : "Edit meal"}
      title={target?.meal.name ?? "Meal"}
      closeLabel="Close meal editor"
    >
      {target && (
        <MealEditBody
          key={`${target.meal.id}:${target.focusItemId ?? ""}`}
          target={target}
          onSave={onSave}
          onDuplicate={onDuplicate}
          onDelete={onDelete}
          onClose={() => onOpenChange(false)}
          onDraftCalories={(value) =>
            setDraft((current) =>
              current?.mealId === target.meal.id && current.calories === value
                ? current
                : { mealId: target.meal.id, calories: value }
            )
          }
        />
      )}
    </Sheet>
  );
}

function MealEditBody({
  target,
  onSave,
  onDuplicate,
  onDelete,
  onClose,
  onDraftCalories,
}: {
  target: MealEditTarget;
  onSave: (meal: MealRecord) => Promise<string | null>;
  onDuplicate: (meal: MealRecord) => void;
  onDelete: (meal: MealRecord) => void;
  onClose: () => void;
  onDraftCalories: (calories: number) => void;
}) {
  const { meal } = target;
  const [mealType, setMealType] = useState<MealType>(meal.mealType);
  const [drafts, setDrafts] = useState<Draft[]>(() => meal.items.map(toDraft));
  const [focused, setFocused] = useState<string | null>(target.focusItemId ?? meal.items[0]?.id ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const draftCalories = sumMealItems(drafts.map(draftItem)).calories;
  useEffect(() => {
    onDraftCalories(draftCalories);
  }, [draftCalories, onDraftCalories]);

  const update = (id: string, change: (draft: Draft) => Draft) =>
    setDrafts((list) => list.map((draft) => (draft.id === id ? change(draft) : draft)));

  async function save() {
    setSaving(true);
    setError(null);
    const message = await onSave({ ...meal, mealType, items: drafts.map(draftItem) });
    setSaving(false);
    if (message) setError(message);
    else onClose();
  }

  return (
    <div className="space-y-3.5">
      <div role="group" aria-label="Meal slot" className="grid grid-cols-4 gap-1.5">
        {MEAL_ORDER.map((type) => (
          <Chip key={type} selected={mealType === type} onClick={() => setMealType(type)} className="min-w-0 px-1.5">
            {formatMealType(type)}
          </Chip>
        ))}
      </div>

      <ul className="space-y-2.5">
        {drafts.map((draft) => {
          const open = focused === draft.id;
          const item = draftItem(draft);
          return (
            <li
              key={draft.id}
              className={cn(
                "rounded-card border bg-surface px-4 py-3.5",
                open ? "border-primary-300 ring-1 ring-inset ring-primary-200" : "border-hairline"
              )}
            >
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  {open ? (
                    <p className="break-words text-[15px] font-semibold leading-snug text-ink">{draft.name}</p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setFocused(draft.id)}
                      className="text-left text-[15px] font-semibold leading-snug text-ink underline-offset-2 hover:underline"
                      aria-label={`Edit numbers for ${draft.name}`}
                    >
                      {draft.name}
                    </button>
                  )}
                  {open ? (
                    <p className="mt-0.5 text-xs text-ink-muted">Servings</p>
                  ) : (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <Badge size="sm">{item.calories.toLocaleString()} kcal</Badge>
                      <Badge size="sm" variant="info">{item.protein}g P</Badge>
                    </div>
                  )}
                </div>
                <Stepper
                  label={`Servings of ${draft.name}`}
                  value={draft.servings}
                  onChange={(servings) => update(draft.id, (current) => scaleDraft(current, servings))}
                  min={0.25}
                  max={20}
                  step={0.25}
                  size="sm"
                  className="shrink-0"
                />
              </div>
              {open && (
                <div className="mt-3 grid grid-cols-4 gap-2">
                  <MacroInput compact label="kcal" value={draft.calories} onChange={(calories) => update(draft.id, (d) => ({ ...d, calories }))} inputClassName="h-11 px-2.5" />
                  <MacroInput compact label="Protein g" value={draft.protein} onChange={(protein) => update(draft.id, (d) => ({ ...d, protein }))} inputClassName="h-11 px-2.5" />
                  <MacroInput compact label="Carbs g" value={draft.carbs} onChange={(carbs) => update(draft.id, (d) => ({ ...d, carbs }))} inputClassName="h-11 px-2.5" />
                  <MacroInput compact label="Fat g" value={draft.fat} onChange={(fat) => update(draft.id, (d) => ({ ...d, fat }))} inputClassName="h-11 px-2.5" />
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <Link
        href={`/app/log?meal=${mealType}`}
        className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.lg, "w-full")}
      >
        <Plus className="size-4" strokeWidth={2.4} />
        Add an item
      </Link>

      {error && (
        <p role="alert" className="text-sm font-semibold text-accent-700">
          {error}
        </p>
      )}

      <Button type="button" size="lg" className="w-full" onClick={save} loading={saving}>
        Save changes
      </Button>

      <div className="grid grid-cols-3 items-center gap-1">
        <button
          type="button"
          onClick={() => {
            onDuplicate(meal);
            onClose();
          }}
          className={cn(buttonBaseStyles, buttonVariantStyles.ghost, buttonSizeStyles.md, "justify-self-start whitespace-nowrap px-2 sm:px-4")}
        >
          <Copy className="size-4" strokeWidth={2.2} />
          Duplicate
        </button>
        <Link href={`/app/log?meal=${mealType}`} className={cn(buttonBaseStyles, buttonVariantStyles.ghost, buttonSizeStyles.md, "justify-self-center whitespace-nowrap px-2 sm:px-4")}>
          Full logger
          <ArrowRight className="size-4" strokeWidth={2.2} />
        </Link>
        <button
          type="button"
          onClick={() => {
            onDelete(meal);
            onClose();
          }}
          className={cn(buttonBaseStyles, buttonVariantStyles.danger, buttonSizeStyles.md, "justify-self-end whitespace-nowrap px-2 sm:px-4")}
        >
          <Trash2 className="size-4" strokeWidth={2.2} />
          Delete
        </button>
      </div>
    </div>
  );
}
