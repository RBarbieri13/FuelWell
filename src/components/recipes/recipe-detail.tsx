"use client";

import { useState } from "react";
import { CalendarDays, CheckCircle2, ListPlus, UtensilsCrossed } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Tag } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { ListCard } from "@/components/ui/list-card";
import { SplitBar } from "@/components/ui/split-bar";
import { PreferenceToggle } from "@/components/food/preference-toggle";
import { recipeNutritionSource, type Recipe } from "@/lib/recipes-data";
import { useDayLog } from "@/lib/use-day-log";
import {
  inferGroceryCategory,
  inferGroceryDetails,
  setGroceryItems,
  useGroceryList,
} from "@/lib/use-grocery-list";
import {
  PLAN_SLOTS,
  plannedMealFromRecipe,
  useMealPlan,
  type PlanSlot,
} from "@/lib/use-meal-plan";
import { formatMealType, type MealType } from "@/lib/fuelwell-data";

const MEAL_TYPES: MealType[] = ["breakfast", "lunch", "dinner", "snack"];

/**
 * Recipe detail sheet (README 9.4 / 8.10): bottom sheet on phones, popover
 * card from md up. Full ingredient list, the steps, per-serving nutrition and
 * serving count, with the log / plan / groceries actions stacked at the end.
 * The Sheet primitive owns focus trapping, Escape, scrim click and focus return.
 */
export function RecipeDetail({
  recipe,
  onClose,
  remaining,
}: {
  recipe: Recipe;
  onClose: () => void;
  /** What is left today; when given, the sheet says whether one serving fits. */
  remaining?: { calories: number; protein: number };
}) {
  const { addMeal } = useDayLog();
  const { items } = useGroceryList();
  const { days, setPlanMeal } = useMealPlan();
  const [confirmation, setConfirmation] = useState("");
  const [pendingAction, setPendingAction] = useState<"meal" | "groceries" | null>(null);
  const [openPicker, setOpenPicker] = useState<"log" | "plan" | null>(null);
  const mealType = recipe.meal.toLowerCase() as MealType;
  const [logSlot, setLogSlot] = useState<MealType>(mealType);
  const [planSlot, setPlanSlot] = useState<PlanSlot>(recipe.meal);
  const [planDayId, setPlanDayId] = useState(
    () =>
      days.find((day) =>
        day.meals.some((meal) => meal.slot === recipe.meal && meal.status === "open")
      )?.id ?? days[0]?.id
  );
  const nutrition: { label: string; value: string; tile: string; text: string }[] = [
    { label: "Calories", value: `${recipe.perServing.calories}`, tile: "bg-surface ring-1 ring-inset ring-hairline", text: "text-ink" },
    { label: "Protein", value: `${recipe.perServing.protein}g`, tile: "bg-sky-50", text: "text-sky-700" },
    { label: "Carbs", value: `${recipe.perServing.carbs}g`, tile: "bg-lemon-50", text: "text-lemon-700" },
    { label: "Fat", value: `${recipe.perServing.fat}g`, tile: "bg-accent-50", text: "text-accent-700" },
    // Outlined, not filled, so fiber is not mistaken for a second calories tile.
    { label: "Fiber", value: `${recipe.perServing.fiber}g`, tile: "ring-1 ring-inset ring-hairline-strong", text: "text-ink-muted" },
  ];

  // Energy split of the three macros, derived from the same per-serving grams
  // already shown above (4/4/9 kcal per gram). Rendered only when there is a
  // real series — an empty axis is worse than no chart.
  const energy = (() => {
    const protein = Math.max(recipe.perServing.protein, 0) * 4;
    const carbs = Math.max(recipe.perServing.carbs, 0) * 4;
    const fat = Math.max(recipe.perServing.fat, 0) * 9;
    const total = protein + carbs + fat;
    if (total <= 0) return null;
    return {
      total,
      parts: [
        { key: "Protein", share: (protein / total) * 100, pct: Math.round((protein / total) * 100), fill: "var(--color-macro-protein)" },
        { key: "Carbs", share: (carbs / total) * 100, pct: Math.round((carbs / total) * 100), fill: "var(--color-macro-carbs)" },
        { key: "Fat", share: (fat / total) * 100, pct: Math.round((fat / total) * 100), fill: "var(--color-macro-fat)" },
      ],
    };
  })();

  const fitNote = (() => {
    if (!remaining) return null;
    const over = recipe.perServing.calories - remaining.calories;
    if (over > 0) {
      return { fits: false, text: `Over what's left by ${over.toLocaleString()} kcal.` };
    }
    const proteinLeft = Math.max(remaining.protein - recipe.perServing.protein, 0);
    return {
      fits: true,
      text: `Fits: leaves ${(-over).toLocaleString()} kcal and ${proteinLeft}g protein.`,
    };
  })();

  async function logToToday() {
    setConfirmation("");
    setPendingAction("meal");
    const result = await addMeal({
      mealType: logSlot,
      name: recipe.title,
      items: [{
        name: recipe.title, nutritionSource: recipeNutritionSource(recipe),
        servings: 1,
        calories: recipe.perServing.calories,
        protein: recipe.perServing.protein,
        carbs: recipe.perServing.carbs,
        fat: recipe.perServing.fat,
      }],
    });
    setConfirmation(
      result.ok
        ? `${recipe.title} added to today's ${logSlot}.`
        : `Meal was not saved: ${result.error}`,
    );
    setPendingAction(null);
    setOpenPicker(null);
  }

  function addToPlan() {
    const day = days.find((candidate) => candidate.id === planDayId) ?? days[0];
    if (!day) return;
    setConfirmation("");
    setPlanMeal(day.id, planSlot, plannedMealFromRecipe(planSlot, recipe, "added"));
    setConfirmation(`${recipe.title} planned for ${day.label} ${planSlot.toLowerCase()}.`);
    setOpenPicker(null);
  }

  async function addIngredients() {
    setConfirmation("");
    const existing = new Set(items.map((item) => item.name.toLowerCase()));
    const additions = recipe.ingredients
      .filter((ingredient) => !existing.has(ingredient.item.toLowerCase()))
      .map((ingredient, index) => {
        const category = inferGroceryCategory(ingredient.item);
        return {
          id: `recipe-${recipe.id}-${index}`,
          name: ingredient.item,
          amount: ingredient.amount,
          category,
          source: recipe.title,
          checked: false,
          ...inferGroceryDetails(ingredient.item, ingredient.amount, category),
        };
      });
    setPendingAction("groceries");
    const result = await setGroceryItems([...additions, ...items]);
    setConfirmation(
      !result.ok
        ? `Groceries were not saved: ${result.error}`
        : additions.length > 0
        ? `${additions.length} ingredients added to Groceries.`
        : "These ingredients are already in Groceries."
    );
    setPendingAction(null);
  }

  const failed = confirmation.startsWith("Meal was not saved") || confirmation.startsWith("Groceries were not saved");

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      eyebrow={`${recipe.meal} · ${recipe.minutes} min · ${recipe.servings} ${recipe.servings === 1 ? "serving" : "servings"}`}
      title={recipe.title}
      closeLabel="Close recipe"
      actions={
        <>
          <Button
            type="button"
            size="lg"
            onClick={() => setOpenPicker(openPicker === "log" ? null : "log")}
            disabled={pendingAction !== null}
            loading={pendingAction === "meal"}
            aria-expanded={openPicker === "log"}
            className="w-full min-w-0"
          >
            {pendingAction !== "meal" && <UtensilsCrossed className="size-3.5" strokeWidth={2.4} />}
            {pendingAction === "meal" ? "Saving meal..." : "Log to today"}
          </Button>
          {openPicker === "log" && (
            <div className="min-w-0 space-y-3 rounded-inner bg-surface p-3.5 ring-1 ring-inset ring-hairline">
              <p className="type-eyebrow text-primary-700">Log to which meal today?</p>
              <div className="grid grid-cols-2 gap-1.5 min-[380px]:grid-cols-4">
                {MEAL_TYPES.map((slot) => (
                  <Chip
                    key={slot}
                    selected={logSlot === slot}
                    onClick={() => setLogSlot(slot)}
                    className="px-2"
                  >
                    {formatMealType(slot)}
                  </Chip>
                ))}
              </div>
              <Button type="button" onClick={logToToday} disabled={pendingAction !== null} className="w-full">
                <CheckCircle2 className="size-3.5" strokeWidth={2.4} />
                Add to {formatMealType(logSlot).toLowerCase()}
              </Button>
            </div>
          )}
          <Button
            type="button"
            size="lg"
            variant="secondary"
            onClick={() => setOpenPicker(openPicker === "plan" ? null : "plan")}
            aria-expanded={openPicker === "plan"}
            className="w-full min-w-0"
          >
            <CalendarDays className="size-3.5" strokeWidth={2.4} />
            Add to plan
          </Button>
          {openPicker === "plan" && (
            <div className="min-w-0 space-y-3 rounded-inner bg-surface p-3.5 ring-1 ring-inset ring-hairline">
              <p className="type-eyebrow text-primary-700">Plan for which day and slot?</p>
              <div className="flex flex-wrap gap-1.5">
                {days.map((day) => (
                  <Chip key={day.id} selected={planDayId === day.id} onClick={() => setPlanDayId(day.id)}>
                    {day.label}, {day.date}
                  </Chip>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PLAN_SLOTS.map((slot) => (
                  <Chip key={slot} selected={planSlot === slot} onClick={() => setPlanSlot(slot)}>
                    {slot}
                  </Chip>
                ))}
              </div>
              {(() => {
                const day = days.find((candidate) => candidate.id === planDayId);
                const occupant = day?.meals.find(
                  (meal) => meal.slot === planSlot && meal.status !== "open"
                );
                return occupant && occupant.title !== recipe.title ? (
                  <p className="text-xs text-ink-muted">Replaces {occupant.title} in that slot.</p>
                ) : null;
              })()}
              <Button type="button" onClick={addToPlan} className="w-full">
                <CheckCircle2 className="size-3.5" strokeWidth={2.4} />
                Plan this slot
              </Button>
            </div>
          )}
          <Button
            type="button"
            size="lg"
            variant="secondary"
            onClick={addIngredients}
            disabled={pendingAction !== null}
            loading={pendingAction === "groceries"}
            className="w-full min-w-0"
          >
            {pendingAction !== "groceries" && <ListPlus className="size-3.5" strokeWidth={2.4} />}
            {pendingAction === "groceries" ? "Saving groceries..." : "Add ingredients"}
          </Button>
          {confirmation && (
            <p
              role="status"
              className={
                failed
                  ? "flex min-w-0 items-start gap-2 rounded-inner border border-accent-200 bg-accent-50 px-3.5 py-3 text-sm text-accent-700"
                  : "flex min-w-0 items-start gap-2 rounded-inner border border-mint-line bg-mint-block px-3.5 py-3 text-sm font-semibold text-primary-800"
              }
            >
              <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0" strokeWidth={2.25} />
              <span className="min-w-0 break-words">{confirmation}</span>
            </p>
          )}
        </>
      }
    >
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-3">
          <Tag variant="neutral" className="bg-surface ring-1 ring-inset ring-hairline md:bg-page md:ring-0">
            {recipe.servings} {recipe.servings === 1 ? "serving" : "servings"} total
          </Tag>
          <PreferenceToggle id={recipe.id} size="sm" />
        </div>

        <section className="min-w-0">
          <h3 className="type-eyebrow text-primary-700">Per serving</h3>
          <p className="mt-1.5 text-xs text-ink-muted">
            {recipe.tags.includes("seeded")
              ? "Estimated from a generated recipe variant."
              : "Estimated from the FuelWell recipe database."}
          </p>
          <div className="mt-3 grid grid-cols-5 gap-1.5">
            {nutrition.map((item) => (
              <div key={item.label} className={`min-w-0 rounded-inner px-0.5 py-2.5 text-center ${item.tile}`}>
                <p className={`type-figure text-[19px] min-[360px]:text-[20px] ${item.text}`}>{item.value}</p>
                <p className={`mt-1 truncate text-[11px] ${item.text === "text-ink" ? "text-ink-muted" : item.text}`}>
                  {item.label}
                </p>
              </div>
            ))}
          </div>
          {fitNote && (
            <p className={`mt-3 text-sm font-semibold ${fitNote.fits ? "text-primary-700" : "text-accent-700"}`}>
              {fitNote.text}
            </p>
          )}

          {energy && (
            <div className="mt-3 rounded-inner border border-hairline bg-surface p-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p className="text-[13px] font-bold text-ink">Energy split</p>
                <p className="text-xs text-ink-muted">est. from 4/4/9 kcal per gram</p>
              </div>
              <div className="relative mt-2.5">
                {/* Exact shares (not the rounded label values) so the three
                    segments always tile the whole track. */}
                <SplitBar
                  size="md"
                  protein={energy.parts[0].share}
                  carbs={energy.parts[1].share}
                  fat={energy.parts[2].share}
                  label={`Energy split per serving: protein ${energy.parts[0].pct} percent, carbs ${energy.parts[1].pct} percent, fat ${energy.parts[2].pct} percent, about ${Math.round(
                    energy.total
                  )} calories from macros`}
                />
                {/* Quarter gridlines so a reader can eyeball 25/50/75 without
                    counting pixels. */}
                <div aria-hidden="true" className="pointer-events-none absolute inset-0">
                  {[25, 50, 75].map((tick) => (
                    <span
                      key={tick}
                      className="absolute inset-y-0 w-px bg-surface/80"
                      style={{ left: `${tick}%` }}
                    />
                  ))}
                </div>
              </div>
              <div aria-hidden="true" className="mt-1 flex items-center justify-between text-xs text-ink-muted">
                <span>0%</span>
                <span>50%</span>
                <span>100%</span>
              </div>
              <p className="mt-1.5 text-xs text-ink-muted">
                <span className="font-semibold text-ink">≈{Math.round(energy.total).toLocaleString()}</span>{" "}
                kcal from macros
              </p>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">
                {energy.parts.map((part) => (
                  <span key={part.key} className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
                    <span
                      aria-hidden="true"
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: part.fill }}
                    />
                    {part.key}
                    <span className="font-bold text-ink">{part.pct}%</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="min-w-0">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="type-eyebrow text-primary-700">Ingredients</h3>
            <span className="text-xs text-ink-muted">{recipe.ingredients.length} items</span>
          </div>
          <ListCard as="ul" className="mt-2.5 shadow-none">
            {recipe.ingredients.map((ing, i) => (
              <li
                key={`${ing.item}-${i}`}
                className="flex items-baseline justify-between gap-4 px-3.5 py-[11px] text-sm"
              >
                <span className="min-w-0 break-words font-semibold text-ink">{ing.item}</span>
                <span className="shrink-0 text-right text-ink-muted">{ing.amount}</span>
              </li>
            ))}
          </ListCard>
        </section>

        <section className="min-w-0">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="type-eyebrow text-primary-700">Steps</h3>
            <span className="text-xs text-ink-muted">{recipe.steps.length} steps</span>
          </div>
          <ol className="mt-3 space-y-3">
            {recipe.steps.map((step, i) => (
              <li key={i} className="flex gap-3 text-sm leading-normal">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-700 text-xs font-bold text-white">
                  {i + 1}
                </span>
                <span className="min-w-0 break-words pt-1 text-ink">{step}</span>
              </li>
            ))}
          </ol>
        </section>

        {recipe.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 border-t border-hairline pt-5">
            {recipe.tags.map((tag) => (
              <Tag key={tag} variant="neutral" className="max-w-full break-words bg-surface md:bg-page">
                {tag}
              </Tag>
            ))}
          </div>
        )}
      </div>
    </Sheet>
  );
}
