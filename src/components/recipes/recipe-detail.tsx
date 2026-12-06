"use client";

import { useMemo, useState } from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { CalendarDays, Check, ChefHat, CircleCheck, ListPlus, Trash2, UtensilsCrossed, XIcon } from "lucide-react";
import { Dialog, DialogOverlay, DialogPortal } from "@/components/ui/dialog";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Tag } from "@/components/ui/badge";
import { FacetChoices } from "@/components/patterns/facet-bar";
import { Stepper } from "@/components/patterns/stepper";
import { PreferenceToggle } from "@/components/food/preference-toggle";
import { cn } from "@/lib/utils/cn";
import { formatMonthDay, formatShortDate } from "@/lib/calendar-day";
import { formatMealType, remaining, todayIsoDate, type MealType } from "@/lib/fuelwell-data";
import {
  mealTypeOf,
  onGroceryList,
  recipeFit,
  scaledIngredients,
  type MacrosLeft,
} from "@/lib/recipe-browse";
import type { Recipe } from "@/lib/recipes-data";
import { ensurePlanDay, PLAN_SLOTS, useMealPlan, type PlanSlot } from "@/lib/use-meal-plan";
import { weekCalendar } from "@/lib/meal-plan-logic";
import { MacroMeter, PlanStatusTag, TimeTag, type MacroKey, type RecipePlanStatus } from "./recipe-bits";
import { recipePlate } from "./recipe-card";
import { RecipeCookView } from "./recipe-cook-view";
import { useRecipeActions, type ActionResult } from "./use-recipe-actions";
import { useDayLog } from "@/lib/use-day-log";
import { useGroceryList } from "@/lib/use-grocery-list";

const MEAL_TYPES: MealType[] = ["breakfast", "lunch", "dinner", "snack"];

export type RecipeActions = {
  logRecipe: (recipe: Recipe, slot: MealType) => Promise<ActionResult>;
  planRecipe: (recipe: Recipe, dayId: string, slot: PlanSlot) => Promise<ActionResult>;
  addIngredients: (recipe: Recipe, servings: number) => Promise<ActionResult & { added?: number }>;
};

/** Opened from a meal plan day: scores against that day and can take the meal off the plan. */
export type RecipePlanContext = { dayName?: string; logged: boolean; onRemove?: () => void };

type DetailProps = {
  recipe: Recipe;
  left: MacrosLeft;
  planStatus?: RecipePlanStatus | null;
  groceryNames: readonly string[];
  actions: RecipeActions;
  planContext?: RecipePlanContext;
  /** Filling a plan slot from the library: the main action uses the recipe for that slot. */
  pick?: { label: string; onPick: (recipe: Recipe) => Promise<void> };
};

/* ------------------------------------------------------------ macro card -- */

function MacroRows({ recipe, left, boxed, dayName }: { recipe: Recipe; left: MacrosLeft; boxed: boolean; dayName?: string }) {
  const fit = recipeFit(recipe, left);
  const rows: Array<{ key: MacroKey; label: string; value: number; of: number; unit: string }> = [
    { key: "calories", label: "Calories", value: recipe.perServing.calories, of: left.calories, unit: "" },
    { key: "protein", label: "Protein", value: recipe.perServing.protein, of: left.protein, unit: "g" },
    { key: "carbs", label: "Carbs", value: recipe.perServing.carbs, of: left.carbs, unit: "g" },
    { key: "fat", label: "Fat", value: recipe.perServing.fat, of: left.fat, unit: "g" },
  ];
  const kcalAfter = left.calories - recipe.perServing.calories;
  const proteinAfter = Math.max(left.protein - recipe.perServing.protein, 0);
  return (
    <div className={cn("flex flex-col gap-2.5", boxed && "rounded-card border border-hairline bg-surface p-4 shadow-e2")}>
      {boxed && (
        <div className="flex items-center justify-between gap-3">
          <h3 className="type-label text-[14px] text-ink">
            {dayName ? `Per serving, against what ${dayName} has left` : "Per serving, against what’s left"}
          </h3>
          {fit.fits ? (
            <Tag variant="default" className="shrink-0">
              <Check aria-hidden="true" className="size-3" strokeWidth={3} />
              Fits
            </Tag>
          ) : (
            <Tag variant="error" className="shrink-0">
              Over
            </Tag>
          )}
        </div>
      )}
      {rows.map((row) => (
        <div key={row.key} className="grid grid-cols-[58px_minmax(0,1fr)_minmax(6.5rem,auto)] items-center gap-2.5 text-[13px]">
          <span className="font-semibold text-ink">{row.label}</span>
          <MacroMeter macro={row.key} ratio={row.of > 0 ? row.value / row.of : row.value > 0 ? 2 : 0} size="sm" />
          <span className="text-right whitespace-nowrap text-ink-muted">
            <b className="font-heading text-[17px] font-medium text-ink">
              {row.value.toLocaleString()}
              {row.unit}
            </b>{" "}
            of {row.of.toLocaleString()}
            {row.unit}
          </span>
        </div>
      ))}
      <p className="type-meta text-ink-muted">
        {recipe.perServing.fiber}g fiber.{" "}
        {fit.fits
          ? `Leaves ${kcalAfter.toLocaleString()} kcal and ${proteinAfter}g protein for the rest of ${dayName ?? "today"}.`
          : fit.kcalOver > 0
            ? `Over what's left by ${fit.kcalOver.toLocaleString()} kcal.`
            : `Over on ${fit.over.join(" and ")} left ${dayName ? `on ${dayName}` : "today"}.`}
      </p>
    </div>
  );
}

/* ----------------------------------------------------------- plan sheet -- */

const LONG_DAY: Record<string, string> = {
  Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday",
};

export function RecipePlanSheet({
  recipe,
  open,
  onOpenChange,
  onPlan,
}: {
  recipe: Recipe;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPlan: (dayId: string, slot: PlanSlot) => Promise<ActionResult>;
}) {
  const { days, persistence } = useMealPlan();
  const today = todayIsoDate();
  // Today and the rest of this week, planned or not; a day without a plan is created on save.
  const offered = weekCalendar(persistence.weekStart, days).filter((candidate) => candidate.iso >= today);
  const [slot, setSlot] = useState<PlanSlot>(recipe.meal);
  const [dayIso, setDayIso] = useState<string | undefined>(
    () =>
      offered.find((candidate) => candidate.day?.meals.some((meal) => meal.slot === recipe.meal && meal.status === "open"))?.iso ??
      offered[0]?.iso,
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const choice = offered.find((candidate) => candidate.iso === dayIso) ?? offered[0];
  const occupant = choice?.day?.meals.find((meal) => meal.slot === slot && meal.status !== "open");
  const dayName = choice ? LONG_DAY[choice.label] ?? choice.label : "";

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      eyebrow={recipe.title}
      title="Add to plan"
      closeLabel="Close Add to plan"
      foot={
        <>
          <Button variant="secondary" size="lg" className="shrink-0 px-6" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            size="lg"
            className="min-w-0 flex-1"
            disabled={!choice || saving || persistence.mode === "unknown"}
            loading={saving}
            onClick={async () => {
              if (!choice) return;
              setSaving(true);
              setError("");
              const ensured = await ensurePlanDay(choice.iso);
              const result = ensured.ok && ensured.dayId
                ? await onPlan(ensured.dayId, slot)
                : { ok: false as const, error: ensured.ok ? "That day could not be added." : ensured.error };
              setSaving(false);
              if (result.ok) onOpenChange(false);
              else setError(result.error);
            }}
          >
            <CircleCheck aria-hidden="true" className="size-4" strokeWidth={2.4} />
            <span className="truncate">{choice ? `Plan ${choice.label} ${slot.toLowerCase()}` : "Plan this slot"}</span>
          </Button>
        </>
      }
    >
      {persistence.mode === "unknown" ? (
        <p className="text-sm text-ink-muted">Your meal plan has not loaded yet.</p>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <p className="type-label text-ink">Day</p>
            <FacetChoices
              label="Day"
              mode="single"
              choices={offered.map((candidate) => ({
                value: candidate.iso,
                label: candidate.iso === today ? `Today, ${formatMonthDay(candidate.iso)}` : formatShortDate(candidate.iso),
              }))}
              selected={choice ? [choice.iso] : []}
              onChange={(next) => next[0] && setDayIso(next[0])}
            />
          </div>
          <div className="flex flex-col gap-2">
            <p className="type-label text-ink">Slot</p>
            <FacetChoices
              label="Slot"
              mode="single"
              choices={PLAN_SLOTS.map((value) => ({ value, label: value }))}
              selected={[slot]}
              onChange={(next) => next[0] && setSlot(next[0])}
            />
          </div>
          <p className="text-sm text-ink-muted" aria-live="polite">
            {occupant && occupant.title !== recipe.title
              ? `Replaces ${occupant.title} on ${dayName}.`
              : occupant
                ? `Already planned for ${dayName} ${slot.toLowerCase()}.`
                : choice?.day
                  ? `${dayName} ${slot.toLowerCase()} is open.`
                  : `${dayName} is not planned yet. It is added with this ${slot.toLowerCase()}.`}
          </p>
          {error && (
            <p role="alert" className="text-sm text-rose-700">
              Plan was not saved: {error}
            </p>
          )}
        </div>
      )}
    </Sheet>
  );
}

/* ------------------------------------------------------ log or plan sheet -- */

/** The card's add button (RCP-02): log to any meal in one tap, or plan, or shop. */
export function RecipeQuickSheet({
  recipe,
  open,
  onOpenChange,
  actions,
}: {
  recipe: Recipe;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  actions: RecipeActions;
}) {
  const [planOpen, setPlanOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const own = mealTypeOf(recipe.meal);
  const order = [own, ...MEAL_TYPES.filter((type) => type !== own)];
  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange} eyebrow="Log or plan" title={recipe.title} closeLabel="Close Log or plan">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <p className="type-label text-ink">Log one serving today</p>
            <div className="grid grid-cols-2 gap-2">
              {order.map((type, index) => (
                <Button
                  key={type}
                  variant={index === 0 ? "primary" : "secondary"}
                  disabled={busy}
                  className={cn("min-w-0", index === 0 && "col-span-2")}
                  onClick={async () => {
                    setBusy(true);
                    const result = await actions.logRecipe(recipe, type);
                    setBusy(false);
                    if (result.ok) onOpenChange(false);
                  }}
                >
                  {index === 0 && <UtensilsCrossed aria-hidden="true" className="size-4" strokeWidth={2.4} />}
                  Log as {formatMealType(type).toLowerCase()}
                </Button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 border-t border-hairline-soft pt-4">
            <Button variant="secondary" className="min-w-0" onClick={() => setPlanOpen(true)}>
              <CalendarDays aria-hidden="true" className="size-4" strokeWidth={2.2} />
              Add to plan
            </Button>
            <Button
              variant="secondary"
              className="min-w-0"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const result = await actions.addIngredients(recipe, recipe.servings);
                setBusy(false);
                if (result.ok) onOpenChange(false);
              }}
            >
              <ListPlus aria-hidden="true" className="size-4" strokeWidth={2.2} />
              Add ingredients
            </Button>
          </div>
        </div>
      </Sheet>
      {planOpen && (
        <RecipePlanSheet
          recipe={recipe}
          open
          onOpenChange={(next) => {
            setPlanOpen(next);
            if (!next) onOpenChange(false);
          }}
          onPlan={(dayId, slot) => actions.planRecipe(recipe, dayId, slot)}
        />
      )}
    </>
  );
}

/* ----------------------------------------------------------- detail body -- */

/**
 * Everything the recipe sheet (phone, RCP-03) and the desktop pane (RCP-04)
 * share: picture, title, the serving against what is left, servings that
 * scale the ingredients, steps and the cook view. The action bar is its own
 * slot so the sheet can pin it and the pane can place it under the macros.
 */
function useDetailState(recipe: Recipe) {
  const [servings, setServings] = useState(recipe.servings);
  const [cooking, setCooking] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [pending, setPending] = useState<"log" | "groceries" | null>(null);
  return { servings, setServings, cooking, setCooking, planOpen, setPlanOpen, quickOpen, setQuickOpen, pending, setPending };
}

function ActionBar({
  recipe,
  state,
  actions,
  missing,
  className,
  logged,
  pick,
}: {
  recipe: Recipe;
  state: ReturnType<typeof useDetailState>;
  actions: RecipeActions;
  missing: number;
  className?: string;
  logged?: boolean;
  pick?: DetailProps["pick"];
}) {
  const slot = mealTypeOf(recipe.meal);
  return (
    <div className={cn("flex min-w-0 items-center gap-2", className)}>
      {pick ? (
        <Button
          size="lg"
          className="min-w-0 flex-1"
          disabled={state.pending !== null}
          loading={state.pending === "log"}
          onClick={async () => {
            state.setPending("log");
            await pick.onPick(recipe);
            state.setPending(null);
          }}
        >
          {state.pending !== "log" && <CalendarDays aria-hidden="true" className="size-4" strokeWidth={2.4} />}
          <span className="truncate">{pick.label}</span>
        </Button>
      ) : logged ? (
        <p className="flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-full bg-primary-50 px-4 text-[15px] font-bold text-primary-800">
          <Check aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.6} />
          <span className="truncate">Logged as {formatMealType(slot).toLowerCase()}</span>
        </p>
      ) : (
      <Button
        size="lg"
        className="min-w-0 flex-1"
        disabled={state.pending !== null}
        loading={state.pending === "log"}
        onClick={async () => {
          state.setPending("log");
          await actions.logRecipe(recipe, slot);
          state.setPending(null);
        }}
      >
        {state.pending !== "log" && <UtensilsCrossed aria-hidden="true" className="size-4" strokeWidth={2.4} />}
        <span className="truncate">Log as {formatMealType(slot).toLowerCase()}</span>
      </Button>
      )}
      <Button
        variant="secondary"
        size="icon"
        aria-label="Add to plan"
        aria-haspopup="dialog"
        className="size-11 shrink-0"
        onClick={() => state.setPlanOpen(true)}
      >
        <CalendarDays aria-hidden="true" className="size-[18px]" strokeWidth={2} />
      </Button>
      <Button
        variant="secondary"
        className={cn("h-11 shrink-0", missing > 0 ? "px-4 max-[359px]:w-11 max-[359px]:px-0" : "w-11 px-0")}
        disabled={state.pending !== null}
        loading={state.pending === "groceries"}
        onClick={async () => {
          state.setPending("groceries");
          await actions.addIngredients(recipe, state.servings);
          state.setPending(null);
        }}
      >
        {state.pending !== "groceries" && <ListPlus aria-hidden="true" className="size-[18px]" strokeWidth={2} />}
        {missing > 0 ? (
          <>
            <span aria-hidden="true" className="max-[359px]:hidden">Add {missing}</span>
            <span className="sr-only">Add ingredients, {missing} not on your list</span>
          </>
        ) : (
          <span className="sr-only">Add ingredients</span>
        )}
      </Button>
    </div>
  );
}

function DetailSections({
  recipe,
  left,
  planStatus,
  groceryNames,
  state,
  variant,
  actionBar,
  titleSlot,
  planContext,
}: Omit<DetailProps, "actions"> & {
  state: ReturnType<typeof useDetailState>;
  variant: "sheet" | "pane";
  actionBar?: React.ReactNode;
  titleSlot: (className: string) => React.ReactNode;
}) {
  const ingredients = useMemo(() => scaledIngredients(recipe, state.servings), [recipe, state.servings]);
  const onList = ingredients.map((ingredient) => onGroceryList(ingredient.item, groceryNames));
  const onListCount = onList.filter(Boolean).length;
  const pane = variant === "pane";
  const stepper = (
    <Stepper
      label="Servings"
      value={state.servings}
      onChange={state.setServings}
      min={1}
      max={12}
      valueText={`${state.servings} ${state.servings === 1 ? "serving" : "servings"}`}
    />
  );

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex min-w-0 items-center justify-between gap-3">
          <p className="type-eyebrow min-w-0 text-primary-700">
            {recipe.meal}
            {pane && ` · ${recipe.minutes} min`} · {recipe.servings} {recipe.servings === 1 ? "serving" : "servings"}
          </p>
          {pane ? (
            <PreferenceToggle id={recipe.id} size="sm" className="-my-2 shrink-0" />
          ) : (
            planStatus && <PlanStatusTag status={planStatus} />
          )}
        </div>
        {pane && planStatus && <PlanStatusTag status={planStatus} />}
        {titleSlot("type-sheet-title text-ink break-words")}
        {!pane && (
          <div className="flex min-w-0 items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap gap-1.5">
              {recipe.tags
                .filter((tag) => tag !== "seeded")
                .slice(0, 3)
                .map((tag) => (
                  <Tag key={tag} variant="neutral" className="bg-surface ring-1 ring-inset ring-hairline">
                    {tag}
                  </Tag>
                ))}
            </div>
            <PreferenceToggle id={recipe.id} size="sm" className="shrink-0" />
          </div>
        )}
      </div>

      <MacroRows recipe={recipe} left={left} boxed={!pane} dayName={planContext?.dayName} />

      {pane && actionBar}

      {!pane && (
        <div className="flex min-w-0 items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="type-label text-ink">Servings</p>
            <p className="type-meta text-ink-muted">Scales the ingredients. Logging adds 1 serving.</p>
            <button
              type="button"
              onClick={() => state.setQuickOpen(true)}
              aria-haspopup="dialog"
              className="relative mt-1 text-[13px] font-bold text-primary-700 after:absolute after:-inset-x-1 after:-inset-y-3 after:content-[''] hover:text-primary-800"
            >
              Log to another meal
            </button>
          </div>
          {stepper}
        </div>
      )}

      <section className="flex min-w-0 flex-col gap-2.5" aria-label="Ingredients">
        <div className="flex min-h-9 items-center justify-between gap-3">
          <h3 className="type-eyebrow text-primary-700">
            {pane ? "Ingredients" : `Ingredients for ${state.servings}`}
          </h3>
          {pane ? (
            stepper
          ) : (
            <span className="type-meta text-ink-muted">
              {onListCount > 0 ? `${onListCount} already on your list` : `${ingredients.length} items`}
            </span>
          )}
        </div>
        <ul className="overflow-hidden rounded-card border border-hairline bg-surface shadow-e2">
          {ingredients.map((ingredient, index) => (
            <li
              key={`${ingredient.item}-${index}`}
              className="flex min-h-12 items-center justify-between gap-3 border-b border-hairline-soft px-4 py-2.5 text-sm last:border-b-0"
            >
              <span className="min-w-0 font-semibold break-words text-ink">{ingredient.item}</span>
              <span className="flex shrink-0 items-center gap-2.5">
                {onList[index] && (
                  <Tag variant="default" size="sm">
                    <Check aria-hidden="true" className="size-3" strokeWidth={3} />
                    On list
                  </Tag>
                )}
                <span className="text-right text-ink-muted">{ingredient.amount}</span>
              </span>
            </li>
          ))}
        </ul>
        {pane && onListCount > 0 && <p className="type-meta text-ink-muted">{onListCount} already on your list.</p>}
      </section>

      <section className="flex min-w-0 flex-col gap-2.5" aria-label="Steps">
        <div className="flex items-center justify-between gap-3">
          <h3 className="type-eyebrow text-primary-700">Steps</h3>
          <span className="type-meta text-ink-muted">
            {recipe.steps.length} steps · {recipe.minutes} min
          </span>
        </div>
        <ol className="overflow-hidden rounded-card border border-hairline bg-surface shadow-e2">
          {recipe.steps.map((step, index) => (
            <li key={index} className="flex items-center gap-3.5 border-b border-hairline-soft px-4 py-3 text-sm leading-normal last:border-b-0">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-700 text-[13px] font-bold text-white">
                {index + 1}
              </span>
              <span className="min-w-0 break-words text-ink">{step}</span>
            </li>
          ))}
        </ol>
      </section>

      <div className="flex items-center justify-between gap-3 rounded-card border border-mint-line bg-mint-block p-4">
        <div className="min-w-0">
          <p className="type-label text-ink">Cook step by step</p>
          <p className="type-meta text-ink-muted">Big text, one step at a time, timers from the steps</p>
        </div>
        <Button
          className="shrink-0"
          aria-label="Start cooking step by step"
          aria-haspopup="dialog"
          onClick={() => state.setCooking(true)}
        >
          <ChefHat aria-hidden="true" className="size-4" strokeWidth={2.2} />
          Start
        </Button>
      </div>
    </div>
  );
}

function DetailOverlays({ recipe, state, actions }: { recipe: Recipe; state: ReturnType<typeof useDetailState>; actions: RecipeActions }) {
  return (
    <>
      {state.planOpen && (
        <RecipePlanSheet
          recipe={recipe}
          open
          onOpenChange={state.setPlanOpen}
          onPlan={(dayId, slot) => actions.planRecipe(recipe, dayId, slot)}
        />
      )}
      {state.quickOpen && (
        <RecipeQuickSheet recipe={recipe} open onOpenChange={state.setQuickOpen} actions={actions} />
      )}
      {state.cooking && (
        <RecipeCookView recipe={recipe} servings={state.servings} onClose={() => state.setCooking(false)} />
      )}
    </>
  );
}

function missingCount(recipe: Recipe, servings: number, groceryNames: readonly string[]) {
  return scaledIngredients(recipe, servings).filter((ingredient) => !onGroceryList(ingredient.item, groceryNames)).length;
}

/* ---------------------------------------------------------------- sheet -- */

/**
 * Recipe sheet (RCP-03): plate hero with the close button on it, the serving
 * against what is left, servings, ingredients and steps, and Log pinned in
 * thumb reach. Bottom sheet on phones, centred card from md.
 */
export function RecipeDetail(
  props: Pick<DetailProps, "recipe" | "planStatus"> & Partial<Omit<DetailProps, "recipe" | "planStatus">> & { onClose: () => void },
) {
  const { left, groceryNames, actions } = props;
  if (left && groceryNames && actions) return <RecipeDetailSheet {...props} left={left} groceryNames={groceryNames} actions={actions} />;
  return <StandaloneRecipeDetail {...props} />;
}

/** For callers outside the recipes page (meal plan): reads what is left and owns its own toasts. */
function StandaloneRecipeDetail({ recipe, planStatus, onClose }: Pick<DetailProps, "recipe" | "planStatus"> & { onClose: () => void }) {
  const { totals, targets } = useDayLog();
  const { items } = useGroceryList();
  const { toasts, ...actions } = useRecipeActions();
  const left = {
    calories: remaining(totals.calories, targets.calories),
    protein: remaining(totals.protein, targets.protein),
    carbs: remaining(totals.carbs, targets.carbs),
    fat: remaining(totals.fat, targets.fat),
  };
  return (
    <>
      <RecipeDetailSheet recipe={recipe} planStatus={planStatus} onClose={onClose} left={left} groceryNames={items.map((item) => item.name)} actions={actions} />
      {toasts}
    </>
  );
}

function RecipeDetailSheet({ onClose, ...props }: DetailProps & { onClose: () => void }) {
  const { recipe, actions, groceryNames } = props;
  const state = useDetailState(recipe);
  const missing = missingCount(recipe, state.servings, groceryNames);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Popup
          data-slot="sheet-content"
          className={cn(
            "fw-anim-sheet fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col overflow-hidden rounded-t-sheet bg-page text-ink shadow-sheet outline-none",
            "md:inset-x-auto md:top-1/2 md:bottom-auto md:left-1/2 md:max-h-[88dvh] md:w-[calc(100%-4rem)] md:max-w-lg md:-translate-x-1/2 md:-translate-y-1/2 md:origin-center md:animate-[fw-pop-in_260ms_var(--ease-out-soft)_both] md:rounded-popover md:border md:border-hairline",
          )}
        >
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-2.5 pb-6 md:px-6 md:pt-6">
            <span aria-hidden="true" className="mx-auto mb-3 block h-[5px] w-10 rounded-full bg-hairline-strong md:hidden" />
            <div className="relative mb-3.5 aspect-[16/10] overflow-hidden rounded-card border border-hairline bg-mint-block">
              {recipePlate(recipe)}
              <div className="absolute top-2.5 left-2.5">
                <TimeTag minutes={recipe.minutes} />
              </div>
              <DialogPrimitive.Close
                aria-label="Close recipe"
                className="fw-press absolute top-2.5 right-2.5 flex size-11 items-center justify-center rounded-full bg-surface text-primary-700 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50"
              >
                <XIcon aria-hidden="true" className="size-[18px]" strokeWidth={2} />
              </DialogPrimitive.Close>
            </div>
            <DetailSections
              {...props}
              state={state}
              variant="sheet"
              titleSlot={(className) => <DialogPrimitive.Title className={className}>{recipe.title}</DialogPrimitive.Title>}
            />
            {props.planContext?.onRemove && (
              <Button
                variant="secondary"
                className="mt-5 w-full text-accent-700 hover:bg-accent-50"
                onClick={props.planContext.onRemove}
              >
                <Trash2 aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.2} />
                Remove from plan
              </Button>
            )}
          </div>
          <ActionBar
            recipe={recipe}
            state={state}
            actions={actions}
            missing={missing}
            logged={props.planContext?.logged}
            pick={props.pick}
            className="shrink-0 border-t border-hairline bg-surface px-4 pt-3 pb-[calc(14px+env(safe-area-inset-bottom))] shadow-nav md:px-6 md:pb-5"
          />
          <DetailOverlays recipe={recipe} state={state} actions={actions} />
        </DialogPrimitive.Popup>
      </DialogPortal>
    </Dialog>
  );
}

/* ----------------------------------------------------------------- pane -- */

/** Desktop pane (RCP-04): the selected recipe beside the grid, actions under the macros. */
export function RecipeDetailPane(props: DetailProps & { className?: string; banner?: React.ReactNode }) {
  const { recipe, actions, groceryNames, className, banner } = props;
  const state = useDetailState(recipe);
  const missing = missingCount(recipe, state.servings, groceryNames);
  return (
    <aside
      aria-label={`Recipe: ${recipe.title}`}
      className={cn(
        "flex min-w-0 flex-col overflow-hidden rounded-card border border-hairline bg-surface shadow-e2 md:sticky md:top-6 md:max-h-[calc(100dvh-48px)]",
        className,
      )}
    >
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {banner}
        <div className="relative aspect-[2/1] bg-mint-block">{recipePlate(recipe)}</div>
        <div className="p-4">
          <DetailSections
            {...props}
            state={state}
            variant="pane"
            actionBar={<ActionBar recipe={recipe} state={state} actions={actions} missing={missing} pick={props.pick} />}
            titleSlot={(className) => <h2 className={className}>{recipe.title}</h2>}
          />
        </div>
      </div>
      <DetailOverlays recipe={recipe} state={state} actions={actions} />
    </aside>
  );
}
