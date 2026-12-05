"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { ArrowRight, Pencil, Plus, Repeat2, Trash2 } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Timeline, TimelineItem, TimelineNow } from "@/components/ui/timeline";
import { Stepper } from "@/components/patterns/stepper";
import { MacroSplit, MEAL_ICONS, MEAL_TYPES, mealWord } from "@/components/log/log-parts";
import { cn } from "@/lib/utils/cn";
import {
  formatMealType,
  nutritionSourceLabel,
  sumMealItems,
  type MacroTotals,
  type MealItem,
  type MealRecord,
  type MealType,
} from "@/lib/fuelwell-data";
import { formatServings, portionLabelFor } from "@/lib/log/meal-tray";

type FieldKey = "calories" | "protein" | "carbs" | "fat";
type ItemPatch = Partial<Omit<MealItem, "id">>;

const FIELDS: { key: FieldKey; label: string; color: string }[] = [
  { key: "calories", label: "Calories", color: "var(--color-macro-calories)" },
  { key: "protein", label: "Protein g", color: "var(--color-macro-protein)" },
  { key: "carbs", label: "Carbs g", color: "var(--color-macro-carbs)" },
  { key: "fat", label: "Fat g", color: "var(--color-macro-fat)" },
];

const TIME = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

function timeOf(meal: MealRecord) {
  const date = new Date(meal.loggedAt);
  return Number.isNaN(date.getTime()) ? "" : TIME.format(date).replace(/\s?[AP]M$/i, "");
}

function itemLine(item: MealItem) {
  return `${item.name} ${Math.round(item.calories)}`;
}

export type LoggedMealsActions = {
  onSaveItem: (meal: MealRecord, itemId: string, patch: ItemPatch, mealType: MealType) => void;
  onRemoveItem: (meal: MealRecord, item: MealItem) => void;
  onRemoveMeal: (meal: MealRecord) => void;
  onAddToSlot: (type: MealType, how: "search" | "repeat") => void;
};

/**
 * Today's meals on a day timeline by slot (LOG-05). The first open main meal carries the next
 * action; edits happen in a sheet; removals undo from a toast.
 */
export function LoggedMeals({
  meals,
  left,
  compact = false,
  ...actions
}: {
  meals: MealRecord[];
  /** Calories and protein left today, or null before targets load. */
  left: Pick<MacroTotals, "calories" | "protein"> | null;
  compact?: boolean;
} & LoggedMealsActions) {
  const [editing, setEditing] = useState<{ mealId: string; itemId: string } | null>(null);
  const editingMeal = editing ? meals.find((meal) => meal.id === editing.mealId) ?? null : null;
  const totals = sumMealItems(meals.flatMap((meal) => meal.items));
  const itemCount = meals.reduce((sum, meal) => sum + meal.items.length, 0);
  const openEdit = (meal: MealRecord, itemId = meal.items[0]?.id) => itemId && setEditing({ mealId: meal.id, itemId });

  const sheet = (
    <EditItemSheet
      meal={editingMeal}
      itemId={editing?.itemId ?? null}
      onPickItem={(itemId) => editing && setEditing({ ...editing, itemId })}
      onClose={() => setEditing(null)}
      {...actions}
    />
  );

  if (compact) {
    return (
      <section aria-labelledby="logged-today-compact" className="rounded-card border border-hairline bg-surface shadow-e2">
        <div className="flex items-baseline justify-between gap-3 px-5 pb-2 pt-4">
          <h2 id="logged-today-compact" className="type-card-title text-[20px] text-ink">
            Logged today
          </h2>
          <span className="text-sm text-ink-muted">{totals.calories.toLocaleString()} kcal</span>
        </div>
        {meals.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-ink-muted">Nothing logged yet. Your meals land here as you log them.</p>
        ) : (
          <ul>
            {meals.map((meal) => {
              const Icon = MEAL_ICONS[meal.mealType];
              const mealTotals = sumMealItems(meal.items);
              return (
                <li key={meal.id} className="border-t border-hairline-soft first:border-t-0">
                  <button
                    type="button"
                    onClick={() => openEdit(meal)}
                    aria-label={`Edit ${meal.name}, ${formatMealType(meal.mealType)}, ${mealTotals.calories} kcal`}
                    className="flex w-full min-w-0 items-center gap-3 px-5 py-3 text-left hover:bg-page"
                  >
                    <Icon className="size-[18px] shrink-0 text-primary-700" strokeWidth={2} aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold text-ink">{meal.name}</span>
                      <MacroSplit totals={mealTotals} className="mt-1.5 w-28" />
                    </span>
                    <span className="type-figure text-[20px] text-ink">{mealTotals.calories.toLocaleString()}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {sheet}
      </section>
    );
  }

  const openSlot = MEAL_TYPES.slice(0, 3).find((type) => !meals.some((meal) => meal.mealType === type));
  type Slot = { kind: "meal"; type: MealType; meal: MealRecord } | { kind: "open"; type: MealType };
  const slots = MEAL_TYPES.flatMap((type): Slot[] => {
    const logged = meals.filter((meal) => meal.mealType === type);
    if (logged.length > 0) return logged.map((meal) => ({ kind: "meal" as const, type, meal }));
    return [{ kind: "open" as const, type }];
  });
  const nowIndex = slots.findIndex((slot) => slot.kind === "open");

  return (
    <section aria-labelledby="logged-today" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="logged-today" className="type-display text-[30px] leading-tight text-ink md:text-[32px]">
            Logged today
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            {meals.length} {meals.length === 1 ? "meal" : "meals"} · {itemCount} {itemCount === 1 ? "item" : "items"} ·{" "}
            {totals.calories.toLocaleString()} kcal
          </p>
        </div>
        <Link
          href="/app/nutrition"
          className="fw-press inline-flex min-h-11 items-center gap-1.5 rounded-full bg-surface px-4 text-[14px] font-bold text-primary-800 ring-1 ring-inset ring-hairline-strong transition-colors hover:bg-primary-50"
        >
          Nutrition detail
          <ArrowRight className="size-4" strokeWidth={2.4} aria-hidden="true" />
        </Link>
      </div>

      <Timeline>
        {slots.map((slot, index) => (
          <Fragment key={slot.kind === "meal" ? slot.meal.id : `open-${slot.type}`}>
            {index === nowIndex && left && (
              <TimelineNow status={`${left.calories.toLocaleString()} kcal · ${left.protein}g protein left`} />
            )}
            {slot.kind === "meal" ? (
              <TimelineItem state="done">
                <MealCard meal={slot.meal} onEdit={(itemId) => openEdit(slot.meal, itemId)} />
              </TimelineItem>
            ) : (
              <TimelineItem state={slot.type === openSlot ? "open" : "later"} nodeClassName={slot.type === openSlot ? undefined : "top-3"}>
                <OpenSlot type={slot.type} lead={slot.type === openSlot} onAdd={actions.onAddToSlot} />
              </TimelineItem>
            )}
          </Fragment>
        ))}
      </Timeline>
      {sheet}
    </section>
  );
}

function MealCard({ meal, onEdit }: { meal: MealRecord; onEdit: (itemId?: string) => void }) {
  const totals = sumMealItems(meal.items);
  const time = timeOf(meal);
  return (
    <article className="rounded-card border border-hairline bg-surface p-4 shadow-e2">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p className="type-eyebrow text-primary-700">
              {formatMealType(meal.mealType)}
              {time && ` · ${time}`}
            </p>
            <h3 className="mt-1 break-words type-card-title text-[20px] text-ink">{meal.name}</h3>
            <MacroSplit totals={totals} className="mt-2.5 w-40 max-w-full" />
          </div>
          <p className="shrink-0 text-center">
            <span className="block type-figure text-[26px] leading-none text-ink">{totals.calories.toLocaleString()}</span>
            <span className="text-xs text-ink-muted">kcal</span>
          </p>
          <button
            type="button"
            onClick={() => onEdit()}
            aria-label={`Edit ${meal.name}`}
            className="fw-press -mr-2 -mt-1 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-primary-50 hover:text-primary-700"
          >
            <Pencil className="size-[18px]" strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-1 border-t border-hairline-soft pt-2 text-[14px] text-ink-muted">
          {meal.items.map((item, index) => (
            <li key={item.id} className="inline-flex items-center">
              {index > 0 && <span aria-hidden="true">·&nbsp;</span>}
              <button
                type="button"
                onClick={() => onEdit(item.id)}
                className="min-h-8 rounded-full text-left hover:text-ink hover:underline"
                aria-label={`Edit ${item.name}`}
              >
                {meal.items.length === 1 && item.name === meal.name
                  ? [portionLabelFor(item), `P${Math.round(item.protein)} · C${Math.round(item.carbs)} · F${Math.round(item.fat)}`].filter(Boolean).join(" · ")
                  : itemLine(item)}
              </button>
              {item.nutritionSource && <span className="sr-only">, {nutritionSourceLabel[item.nutritionSource]}</span>}
            </li>
          ))}
        </ul>
        {meal.items.some((item) => item.nutritionSource) && (
          <p className="mt-1 text-xs text-ink-subtle">
            {[...new Set(meal.items.map((item) => item.nutritionSource).filter(Boolean))].map((source) => nutritionSourceLabel[source!]).join(" · ")}
          </p>
        )}
      </article>
  );
}

function OpenSlot({ type, lead, onAdd }: { type: MealType; lead: boolean; onAdd: LoggedMealsActions["onAddToSlot"] }) {
  const word = mealWord(type);
  if (!lead) {
    return (
        <button
          type="button"
          onClick={() => onAdd(type, "search")}
          className="flex min-h-14 w-full flex-col justify-center rounded-inner pt-3.5 text-left"
        >
          <span className="text-[16px] font-semibold text-ink">{formatMealType(type)}</span>
          <span className="text-sm text-ink-muted">{type === "snack" ? "Optional · tap to add" : "Not logged · tap to add"}</span>
        </button>
    );
  }
  return (
      <div className="rounded-card border-[1.5px] border-dashed border-primary-300 bg-surface p-4">
        <p className="type-eyebrow text-primary-700">{formatMealType(type)} · Open</p>
        <p className="mt-1 type-card-title text-[20px] text-ink">Nothing logged yet</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onAdd(type, "search")}
            className="fw-press inline-flex min-h-11 items-center gap-1.5 rounded-full bg-primary-700 px-4 text-[14px] font-bold text-white hover:bg-primary-800"
          >
            <Plus className="size-4" strokeWidth={2.4} aria-hidden="true" />
            Add {word}
          </button>
          <button
            type="button"
            onClick={() => onAdd(type, "repeat")}
            className="fw-press inline-flex min-h-11 items-center gap-1.5 rounded-full bg-surface px-4 text-[14px] font-bold text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50"
          >
            <Repeat2 className="size-4" strokeWidth={2.4} aria-hidden="true" />
            Repeat a meal
          </button>
        </div>
      </div>
  );
}

function parseNonNegative(value: string): number | null {
  if (value.trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function EditItemSheet({
  meal,
  itemId,
  onPickItem,
  onClose,
  onSaveItem,
  onRemoveItem,
  onRemoveMeal,
}: {
  meal: MealRecord | null;
  itemId: string | null;
  onPickItem: (itemId: string) => void;
  onClose: () => void;
} & LoggedMealsActions) {
  const item = meal?.items.find((candidate) => candidate.id === itemId) ?? null;
  return (
    <Sheet
      open={Boolean(meal && item)}
      onOpenChange={(open) => !open && onClose()}
      eyebrow={meal ? `${formatMealType(meal.mealType)} · ${meal.name}` : undefined}
      title="Edit item"
      closeLabel="Close edit item"
    >
      {meal && item && (
        <EditItemBody
          key={`${meal.id}:${item.id}`}
          meal={meal}
          item={item}
          onPickItem={onPickItem}
          onSave={(patch, mealType) => {
            onSaveItem(meal, item.id, patch, mealType);
            onClose();
          }}
          onRemove={() => {
            onRemoveItem(meal, item);
            onClose();
          }}
          onRemoveMeal={() => {
            onRemoveMeal(meal);
            onClose();
          }}
        />
      )}
    </Sheet>
  );
}

function EditItemBody({
  meal,
  item,
  onPickItem,
  onSave,
  onRemove,
  onRemoveMeal,
}: {
  meal: MealRecord;
  item: MealItem;
  onPickItem: (itemId: string) => void;
  onSave: (patch: ItemPatch, mealType: MealType) => void;
  onRemove: () => void;
  onRemoveMeal: () => void;
}) {
  const [name, setName] = useState(item.name);
  const [factor, setFactor] = useState(1);
  const [mealType, setMealType] = useState<MealType>(meal.mealType);
  const [values, setValues] = useState<Record<FieldKey, string>>({
    calories: String(Math.round(item.calories)),
    protein: String(Math.round(item.protein)),
    carbs: String(Math.round(item.carbs)),
    fat: String(Math.round(item.fat)),
  });
  const parsed = Object.fromEntries(FIELDS.map((field) => [field.key, parseNonNegative(values[field.key])])) as Record<FieldKey, number | null>;
  const valid = name.trim().length > 0 && FIELDS.every((field) => parsed[field.key] !== null);

  function scaleTo(next: number) {
    setFactor(next);
    setValues({
      calories: String(Math.round(item.calories * next)),
      protein: String(Math.round(item.protein * next)),
      carbs: String(Math.round(item.carbs * next)),
      fat: String(Math.round(item.fat * next)),
    });
  }

  return (
    <div className="space-y-4">
      {meal.items.length > 1 && (
        <div role="radiogroup" aria-label="Item in this meal" className="flex flex-wrap gap-1.5">
          {meal.items.map((candidate) => (
            <button
              key={candidate.id}
              type="button"
              role="radio"
              aria-checked={candidate.id === item.id}
              onClick={() => onPickItem(candidate.id)}
              className={cn(
                "fw-press inline-flex min-h-10 max-w-full items-center rounded-full px-3.5 text-[13px] font-bold",
                candidate.id === item.id ? "bg-primary-950 text-white" : "bg-surface text-ink ring-1 ring-inset ring-hairline-strong",
              )}
            >
              <span className="truncate">{candidate.name}</span>
            </button>
          ))}
        </div>
      )}
      <div>
        <label htmlFor="edit-item-name" className="mb-1.5 block text-sm font-semibold text-ink">
          Name
        </label>
        <input
          id="edit-item-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={200}
          aria-invalid={name.trim() ? undefined : "true"}
          className="h-12 w-full min-w-0 rounded-full bg-surface px-4 text-base text-ink ring-1 ring-inset ring-hairline-strong focus:outline-none focus-visible:outline-none! focus:ring-2 focus:ring-primary-500"
        />
      </div>
      <div>
        <p id="edit-servings" className="mb-1.5 text-sm font-semibold text-ink">
          Servings
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Stepper label="Servings" value={factor} onChange={scaleTo} min={0.5} max={10} step={0.5} valueText={`${formatServings(factor)} of what was logged`} />
          {factor !== 1 && (
            <p className="min-w-0 flex-1 text-sm text-ink-muted">
              Was 1 · macros below {factor === 2 ? "doubled" : `× ${formatServings(factor)}`}
            </p>
          )}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {FIELDS.map((field) => (
          <div key={field.key} className="min-w-0">
            <label htmlFor={`edit-${field.key}`} className="mb-1 flex items-center gap-1.5 px-1 text-sm font-semibold text-ink-muted">
              <span aria-hidden="true" className="size-1.5 rounded-full" style={{ backgroundColor: field.color }} />
              {field.label}
            </label>
            <input
              id={`edit-${field.key}`}
              type="number"
              inputMode="decimal"
              min={0}
              value={values[field.key]}
              onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))}
              aria-invalid={parsed[field.key] === null ? "true" : undefined}
              className={cn(
                "h-12 w-full min-w-0 rounded-full bg-surface px-4 text-base text-ink ring-1 ring-inset focus:outline-none focus-visible:outline-none! focus:ring-2",
                parsed[field.key] === null ? "ring-accent-400 focus:ring-accent-400" : "ring-hairline-strong focus:ring-primary-500",
              )}
            />
          </div>
        ))}
      </div>
      <div>
        <p className="mb-1.5 text-sm font-semibold text-ink">Meal</p>
        <div role="radiogroup" aria-label="Meal" className="flex flex-wrap gap-2">
          {MEAL_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              role="radio"
              aria-checked={type === mealType}
              onClick={() => setMealType(type)}
              className={cn(
                "fw-press inline-flex min-h-11 items-center rounded-full px-4 text-[14px] font-bold",
                type === mealType ? "bg-primary-700 text-white" : "bg-surface text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50",
              )}
            >
              {formatMealType(type)}
            </button>
          ))}
        </div>
        {meal.items.length > 1 && mealType !== meal.mealType && (
          <p className="mt-1.5 text-[13px] text-ink-muted">Moves the whole {meal.name} to {mealWord(mealType)}.</p>
        )}
      </div>
      {!valid && (
        <p role="alert" className="text-[13px] text-accent-700">
          {name.trim() ? "Enter a number of 0 or more in every field." : "Add a name."}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onRemove}
          className="fw-press inline-flex min-h-12 items-center gap-1.5 rounded-full px-3 text-[15px] font-bold text-accent-700 hover:bg-accent-50"
        >
          <Trash2 className="size-4" strokeWidth={2} aria-hidden="true" />
          Remove
        </button>
        <button
          type="button"
          disabled={!valid}
          onClick={() =>
            onSave(
              {
                name: name.trim(),
                servings: Math.round(item.servings * factor * 10) / 10,
                calories: parsed.calories ?? item.calories,
                protein: parsed.protein ?? item.protein,
                carbs: parsed.carbs ?? item.carbs,
                fat: parsed.fat ?? item.fat,
              },
              mealType,
            )
          }
          className="fw-press inline-flex min-h-12 min-w-0 flex-1 items-center justify-center rounded-full bg-primary-700 px-5 text-[15px] font-bold text-white hover:bg-primary-800 disabled:opacity-50"
        >
          Save changes
        </button>
      </div>
      {meal.items.length > 1 && (
        <button type="button" onClick={onRemoveMeal} className="min-h-11 text-sm font-semibold text-accent-700 underline underline-offset-4">
          Remove the whole {meal.name}
        </button>
      )}
    </div>
  );
}
