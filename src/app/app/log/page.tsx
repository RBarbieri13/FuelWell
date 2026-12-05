"use client";

import { todayIsoDate } from "@/lib/fuelwell-data";
import { Suspense, useEffect, useRef, useState, type RefObject } from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Barcode,
  Camera,
  Check,
  MapPinned,
  Moon,
  Plus,
  Salad,
  Search,
  Sun,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { ListCard, ListRowButton } from "@/components/ui/list-card";
import { MintBlock } from "@/components/ui/mint-block";
import { PageHeader } from "@/components/ui/page-header";
import { SectionHeader } from "@/components/ui/section-header";
import { toneFor, toneStyles } from "@/lib/design/tones";
import { cn } from "@/lib/utils/cn";
import LogLoading from "./loading";
import { formatMealType, sumMeals, type MacroTotals, type MealRecord, type MealItem, type MealType, type NutritionSource } from "@/lib/fuelwell-data";
import {
  buildDailyGoalContext,
  buildMealGoalImpact,
  type DataSource,
  type MealConfidence,
  type MealGoalImpact,
} from "@/lib/goal-context";
import { getDayLogSnapshot, useDayLog } from "@/lib/use-day-log";
import { useGoalContextStore } from "@/lib/use-goal-context";
import { FOOD_DATABASE, type FoodItem } from "@/lib/food-database";
import { isMealType } from "@/lib/next-open-meal";
import { FoodSearch } from "@/components/log/food-search";
import { PortionPicker } from "@/components/log/portion-picker";
import { CustomMealForm, type CustomMealDraft } from "@/components/log/custom-meal-form";
import { LoggedMeals } from "@/components/log/logged-meals";
import { TotalsSummary } from "@/components/log/totals-summary";
import { GoalImpactCard } from "@/components/log/goal-impact-card";
import { BarcodeLookup } from "@/components/log/barcode-lookup";
import { PhotoEstimateReview } from "@/components/log/photo-estimate-review";
import { RestaurantFinder } from "@/components/log/restaurant-finder";

import type { PhotoEstimateCandidate } from "@/lib/food/photo-estimate";

type LogMode = "search" | "restaurant" | "photo" | "scan";
type SessionIngredient = {
  id: string;
  foodId?: string;
  name: string;
  servings: number;
  totals: MacroTotals;
};

const MEAL_TYPES: MealType[] = ["breakfast", "lunch", "dinner", "snack"];

// Meal-slot glyphs match the nutrition route's meal icons for cross-surface scanning.
const MEAL_ICONS: Record<MealType, typeof Sun> = {
  breakfast: Sun,
  lunch: Salad,
  dinner: Moon,
  snack: UtensilsCrossed,
};

const MODE_HELP: Record<LogMode, { title: string; detail: string }> = {
  search: {
    title: "Best for known foods",
    detail: "Search the database, then choose a reviewed portion before saving.",
  },
  restaurant: {
    title: "Best for eating out",
    detail: "Search nearby restaurants or chains and log a menu item against today's macro gap.",
  },
  photo: {
    title: "Best for uncertain plates",
    detail: "Create an estimate draft first. Nothing saves until you review it.",
  },
  scan: {
    title: "Sample barcode catalog",
    detail: "Enter a demo code to review the matching food and serving size.",
  },
};

/** Macro roles carry the same colour here as in the totals panel. */
const DRAWER_MACROS: {
  key: "protein" | "carbs" | "fat";
  label: string;
  color: string;
}[] = [
  { key: "protein", label: "protein", color: "var(--color-macro-protein)" },
  { key: "carbs", label: "carbs", color: "var(--color-macro-carbs)" },
  { key: "fat", label: "fat", color: "var(--color-macro-fat)" },
];

/** Small secondary pill for the actions inside the save receipt (README 8.2). */
const SMALL_PILL =
  "fw-press inline-flex min-h-11 items-center justify-center rounded-full bg-surface px-3.5 text-[13px] font-bold text-primary-800 ring-1 ring-inset ring-hairline-strong transition-colors hover:bg-primary-50 md:min-h-9";

// Default the selector to the meal people are most likely logging right now;
// it stays a starting point the user can switch freely.
function defaultMealTypeForNow(now = new Date()): MealType {
  const hour = now.getHours();
  if (hour < 11) return "breakfast";
  if (hour < 15) return "lunch";
  if (hour < 17) return "snack";
  return "dinner";
}

function LogContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialMode = (searchParams.get("mode") as LogMode) || "search";
  const { meals, totals, targets, addMeal, updateMealItem, removeMeal } =
    useDayLog();
  const { goalPlan, integrationSummary, goalPlanLoaded, persistenceError: goalPlanNotice } = useGoalContextStore();

  const [mode, setMode] = useState<LogMode>(initialMode);
  // Quick log's lead tile names the meal (?meal=) and the top bar search
  // names a food (?food=).
  const [mealType, setMealType] = useState<MealType>(() => {
    const requested = searchParams.get("meal");
    return isMealType(requested) ? requested : defaultMealTypeForNow();
  });
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(
    () => FOOD_DATABASE.find((food) => food.id === searchParams.get("food")) ?? null
  );
  const [portionSource, setPortionSource] = useState<"food_database" | "barcode_sample">("food_database");
  const [saveError, setSaveError] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [goalImpact, setGoalImpact] = useState<MealGoalImpact | null>(null);
  const [sessionIngredients, setSessionIngredients] = useState<SessionIngredient[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [recentlyAddedFoodId, setRecentlyAddedFoodId] = useState<string | null>(null);
  const [lastLogged, setLastLogged] = useState<{ mealId: string; label: string } | null>(null);
  const addToPlateRef = useRef<HTMLDivElement | null>(null);
  const drawerTriggerRef = useRef<HTMLButtonElement | null>(null);

  // Selecting a food from a long results list must reveal the portion picker;
  // on phones the card can otherwise land outside the visible viewport.
  useEffect(() => {
    if (!selectedFood) return;
    addToPlateRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [selectedFood]);

  const mealTypeLabel = formatMealType(mealType);
  const goalContext = buildDailyGoalContext({
    date: todayIsoDate(),
    meals,
    totals,
    targets,
    goalPlan,
    integration: integrationSummary,
  });

  async function logItem(
    name: string,
    servings: number,
    totalsToAdd: MacroTotals,
    source: { confidence: MealConfidence; dataSource: DataSource; nutritionSource: NutritionSource } = {
      confidence: "manual",
      dataSource: "user_entered", nutritionSource: "manual",
    },
    foodId?: string,
    originalItems?: MealItem[],
  ) {
    setSaveError("");
    const result = await addMeal({
      mealType,
      name,
      items: originalItems ?? [{ name, servings, ...totalsToAdd, nutritionSource: source.nutritionSource }],
    });
    if (!result.ok) {
      setConfirmation("");
      setSaveError(result.error);
      setGoalImpact(null);
      return false;
    }
    setLastLogged({ mealId: result.value.id, label: name });
    setSessionIngredients((current) => [
      {
        id: `ingredient-${Date.now().toString(36)}-${current.length}`,
        foodId,
        name,
        servings,
        totals: totalsToAdd,
      },
      ...current,
    ]);
    setRecentlyAddedFoodId(foodId ?? null);
    setConfirmation(`${name} added to ${mealTypeLabel.toLowerCase()}.`);
    // Until the member's plan has loaded the store holds a placeholder plan, and an
    // impact worked out against it would present targets that are nobody's.
    setGoalImpact(
      goalPlanLoaded
        ? buildMealGoalImpact({
            totalsAfter: sumMeals(getDayLogSnapshot().meals),
            targets: goalContext.targets,
            confidence: source.confidence,
            source: source.dataSource,
            integration: integrationSummary,
          })
        : null
    );
    return true;
  }

  async function undoLastLog() {
    if (!lastLogged) return;
    const target = lastLogged;
    setLastLogged(null);
    const result = await removeMeal(target.mealId);
    if (!result.ok) {
      setConfirmation(`Could not undo: ${result.error}`);
      return;
    }
    setSessionIngredients((current) => current.slice(1));
    setConfirmation(`Removed ${target.label}.`);
    setGoalImpact(null);
  }

  async function handleAddPortion(input: {
    amount: number;
    label: string;
    totals: MacroTotals;
  }) {
    if (!selectedFood) return;
    const saved = await logItem(`${selectedFood.name} (${input.label})`, input.amount, input.totals, {
      confidence: "database",
      dataSource: "database", nutritionSource: selectedFood.category === "expanded_ingredients" ? "generated_food_estimate" : portionSource,
    }, selectedFood.id);
    if (saved) setSelectedFood(null);
  }

  function handleCustomMeal(draft: CustomMealDraft) {
    logItem(`${draft.name} (${draft.portionLabel})`, 1, draft.totals);
  }

  function logRecentMeal(meal: MealRecord, mealTotals: MacroTotals) {
    logItem(meal.name, 1, mealTotals, undefined, undefined, meal.items);
  }

  function logPhotoDraft(candidate: PhotoEstimateCandidate) {
    logItem(`${candidate.name} (${candidate.portionLabel})`, 1, candidate.totals, {
      confidence: "estimate",
      dataSource: "estimate",
      nutritionSource: candidate.source === "vision_model" ? "photo_estimate" : "description_estimate",
    });
  }

  function logRestaurantItem(input: {
    restaurantName: string;
    itemName: string;
    serving: string;
    totals: MacroTotals;
  }) {
    logItem(`${input.restaurantName} · ${input.itemName} (${input.serving})`, 1, input.totals, {
      confidence: "database",
      dataSource: "database", nutritionSource: "restaurant_database",
    });
  }

  const modes: { key: LogMode; label: string; icon: typeof Search }[] = [
    { key: "search", label: "Search", icon: Search },
    { key: "photo", label: "Photo", icon: Camera },
    { key: "scan", label: "Scan", icon: Barcode },
    { key: "restaurant", label: "Restaurants", icon: MapPinned },
  ];
  const modeHelp = MODE_HELP[mode];

  return (
    <div className="mx-auto w-full min-w-0 px-4 pt-2 md:px-9 md:py-8">
      <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_352px] lg:gap-10">
        <div className="min-w-0 space-y-4 md:space-y-5">
          <PageHeader
            title="Log a meal"
            description="Pick a portion before saving. Totals update on Today."
            className="flex-wrap"
            actions={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => router.push("/app/nutrition")}
              >
                View today&apos;s plate
              </Button>
            }
          />

          <MealTypeSelector mealType={mealType} onSelect={setMealType} />

          <div className="space-y-2.5">
            <div
              role="group"
              aria-label="Logging method"
              className="flex min-w-0 gap-1 rounded-full bg-track p-1"
            >
              {modes.map((modeOption) => {
                const isOn = mode === modeOption.key;
                return (
                  <button
                    key={modeOption.key}
                    type="button"
                    onClick={() => setMode(modeOption.key)}
                    aria-pressed={isOn}
                    className={cn(
                      // Segments size to their label so "Restaurants" never
                      // truncates on a 320px phone; the ::after keeps a 46px hit area.
                      "fw-press relative inline-flex h-[38px] min-w-0 flex-auto items-center justify-center gap-1.5 rounded-full px-2 text-[13px] font-bold leading-none transition-colors after:absolute after:inset-x-0 after:-inset-y-1 after:content-['']",
                      isOn
                        ? "bg-surface text-primary-950 shadow-segment"
                        : "text-ink-muted hover:text-ink"
                    )}
                  >
                    <modeOption.icon
                      className="hidden size-[15px] shrink-0 min-[400px]:block"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                    <span className="truncate">{modeOption.label}</span>
                  </button>
                );
              })}
            </div>

            <p className="text-sm leading-normal text-ink-muted">
              <span className="font-semibold text-ink">{modeHelp.title}.</span>{" "}
              {modeHelp.detail}
            </p>
          </div>

          {mode === "search" && (
            <FoodSearch
              selectedId={selectedFood?.id ?? null}
              recentFoodIds={sessionIngredients.map((ingredient) => ingredient.foodId).filter(Boolean) as string[]}
              recentlyAddedId={recentlyAddedFoodId}
              onSelect={(food) => {
                setSelectedFood(food);
                setPortionSource("food_database");
                setConfirmation("");
              }}
            />
          )}

          {mode === "photo" && (
            <PhotoEstimateReview onLogCandidate={logPhotoDraft} />
          )}

          {mode === "restaurant" && goalPlanLoaded && (
            <RestaurantFinder
              totals={totals}
              targets={goalContext.targets}
              onLogItem={logRestaurantItem}
            />
          )}
          {mode === "restaurant" && !goalPlanLoaded && (
            <Card>
              <p role="status" className="text-sm leading-normal text-ink-muted">
                {goalPlanNotice
                  ? "Restaurant picks are ranked against your targets, which did not load. Refresh to retry."
                  : "Loading your targets…"}
              </p>
            </Card>
          )}

          {mode === "scan" && (
            <BarcodeLookup
              onSelect={(food) => {
                setSelectedFood(food);
                setPortionSource("barcode_sample");
                setConfirmation("Sample barcode match selected. Review the portion before saving.");
              }}
            />
          )}

          {(selectedFood || confirmation || saveError || goalImpact) && (
            <div ref={addToPlateRef}>
            <MintBlock as="section" className="space-y-4">
              <SectionHeader
                title="Add to Today's Plate"
                description={
                  selectedFood
                    ? "Tap a portion or enter a custom amount."
                    : saveError ? "Check the save status below." : "Keep logging or review the day."
                }
              />

              {/* The active meal slot repeats here so a save never lands in an
                  unseen slot picked far above (audit L7). */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 type-eyebrow text-primary-700">
                  Adding to
                </span>
                {MEAL_TYPES.map((type) => (
                  <Chip
                    key={type}
                    selected={mealType === type}
                    onClick={() => setMealType(type)}
                    className="h-9 px-3"
                  >
                    {formatMealType(type)}
                  </Chip>
                ))}
              </div>

              {selectedFood && (
                <PortionPicker
                  food={selectedFood}
                  onAdd={handleAddPortion}
                />
              )}

              {saveError && (
                <p
                  role="alert"
                  className="rounded-inner border border-accent-200 bg-accent-50 px-4 py-3 text-sm leading-normal text-accent-700"
                >
                  Meal could not be saved. {saveError}
                </p>
              )}
              {confirmation && (
                <div
                  role="status"
                  className="flex flex-wrap items-center gap-2.5 rounded-inner bg-surface px-3.5 py-3 text-sm font-semibold text-ink ring-1 ring-inset ring-hairline"
                >
                  <span
                    aria-hidden="true"
                    className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-700 text-white"
                  >
                    <Check className="size-3.5" strokeWidth={3} />
                  </span>
                  <span className="min-w-48 flex-1">{confirmation}</span>
                  {(lastLogged || sessionIngredients.length > 0) && (
                    <div className="flex flex-wrap gap-2">
                      {lastLogged && (
                        <button
                          type="button"
                          onClick={() => void undoLastLog()}
                          className={SMALL_PILL}
                        >
                          Undo
                        </button>
                      )}
                      {sessionIngredients.length > 0 && (
                        <button
                          ref={drawerTriggerRef}
                          type="button"
                          onClick={() => setDrawerOpen(true)}
                          aria-haspopup="dialog"
                          aria-expanded={drawerOpen}
                          className={SMALL_PILL}
                        >
                          Current meal ({sessionIngredients.length})
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {goalImpact && <GoalImpactCard impact={goalImpact} />}
            </MintBlock>
            </div>
          )}

          <RecentMeals meals={meals} onLog={logRecentMeal} />

          <CustomMealForm
            mealTypeLabel={mealTypeLabel}
            onSubmit={handleCustomMeal}
          />

          <LoggedMeals
            meals={meals}
            onUpdateItem={updateMealItem}
            onRemoveMeal={removeMeal}
          />
        </div>

        <div className="min-w-0 space-y-5">
          <TotalsSummary
            totals={totals}
            targets={goalContext.targets}
            meals={meals}
            targetsLoaded={goalPlanLoaded}
            targetsNotice={goalPlanNotice}
          />
        </div>
      </div>

      <SessionIngredientDrawer
        open={drawerOpen}
        ingredients={sessionIngredients}
        triggerRef={drawerTriggerRef}
        onClose={() => setDrawerOpen(false)}
      />
    </div>
  );
}

function RecentMeals({
  meals,
  onLog,
}: {
  meals: ReturnType<typeof useDayLog>["meals"];
  onLog: (meal: MealRecord, totals: MacroTotals) => void;
}) {
  // Dedupe by meal name (most-recent-first) so re-logging a meal does not
  // render it twice in the row (audit L4).
  const recent: typeof meals = [];
  const seen = new Set<string>();
  for (const meal of [...meals].reverse()) {
    const key = meal.name.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    recent.push(meal);
    if (recent.length === 3) break;
  }
  if (recent.length === 0) return null;
  return (
    <section className="space-y-2.5">
      <SectionHeader
        title="Recent meals"
        description="One tap repeats a meal and updates today's goal math."
      />
      <ListCard>
        {recent.map((meal) => {
          const mealTotals = meal.items.reduce(
            (sum, item) => ({
              calories: sum.calories + item.calories,
              protein: sum.protein + item.protein,
              carbs: sum.carbs + item.carbs,
              fat: sum.fat + item.fat,
            }),
            { calories: 0, protein: 0, carbs: 0, fat: 0 }
          );
          const MealIcon = MEAL_ICONS[meal.mealType];
          return (
            <ListRowButton
              key={meal.id}
              onClick={() => onLog(meal, mealTotals)}
              aria-label={`Log ${meal.name} again to ${formatMealType(
                meal.mealType
              ).toLowerCase()}: ${mealTotals.calories.toLocaleString()} kcal, ${
                mealTotals.protein
              }g protein`}
              className="fw-press"
              leading={
                <MealIcon
                  aria-hidden="true"
                  className="size-5 shrink-0 text-primary-700"
                  strokeWidth={2}
                />
              }
              label={<span className="line-clamp-2">{meal.name}</span>}
              meta={
                <span aria-hidden="true">
                  {mealTotals.calories.toLocaleString()} kcal · {mealTotals.protein}g protein
                </span>
              }
              trailing={
                <Plus aria-hidden="true" className="size-4 text-primary-700" strokeWidth={2.4} />
              }
            />
          );
        })}
      </ListCard>
    </section>
  );
}

function SessionIngredientDrawer({
  open,
  ingredients,
  triggerRef,
  onClose,
}: {
  open: boolean;
  ingredients: SessionIngredient[];
  triggerRef: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const wasOpenRef = useRef(open);

  useEffect(() => {
    if (!open && wasOpenRef.current) {
      triggerRef.current?.focus({ preventScroll: true });
    }
    wasOpenRef.current = open;
  }, [open, triggerRef]);

  const totals = ingredients.reduce(
    (sum, ingredient) => ({
      calories: sum.calories + ingredient.totals.calories,
      protein: sum.protein + ingredient.totals.protein,
      carbs: sum.carbs + ingredient.totals.carbs,
      fat: sum.fat + ingredient.totals.fat,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );

  const tiles: { label: string; value: string; tone: string }[] = [
    { label: "kcal", value: totals.calories.toLocaleString(), tone: "bg-surface text-ink ring-1 ring-inset ring-hairline" },
    { label: "Pro", value: `${totals.protein}g`, tone: toneStyles[toneFor("protein")].pill },
    { label: "Carb", value: `${totals.carbs}g`, tone: toneStyles[toneFor("carbs")].pill },
    { label: "Fat", value: `${totals.fat}g`, tone: toneStyles[toneFor("fat")].pill },
  ];

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop
          className="fixed inset-0 z-50 bg-primary-950/38 transition-opacity duration-200 motion-reduce:transition-none data-closed:opacity-0 data-open:opacity-100"
        />
        {/* Bottom sheet on phones, right-hand panel from md (README 8.10).
            z-50 so the sheet paints over the phone tab bar, like ui/sheet. */}
        <DialogPrimitive.Popup
          initialFocus={closeRef}
          aria-modal="true"
          className="fixed inset-x-0 bottom-0 z-50 flex max-h-[82dvh] flex-col outline-none transition-transform duration-300 ease-out-soft motion-reduce:transition-none data-closed:translate-y-full data-open:translate-y-0 md:inset-x-auto md:inset-y-0 md:right-0 md:max-h-none md:w-full md:max-w-md md:data-closed:translate-x-full md:data-closed:translate-y-0 md:data-open:translate-x-0"
        >
          <aside className="flex min-h-0 w-full flex-1 flex-col rounded-t-sheet bg-page shadow-sheet md:rounded-none md:border-l md:border-hairline md:shadow-e4">
            <span
              aria-hidden="true"
              className="mx-auto mt-2.5 h-[5px] w-10 shrink-0 rounded-full bg-hairline-strong md:hidden"
            />
            <div className="flex items-start justify-between gap-4 px-5 pb-4 pt-3 md:pt-6">
              <div className="min-w-0">
                <p className="type-eyebrow text-primary-700">
                  Current meal
                </p>
                <DialogPrimitive.Title className="mt-2 type-sheet-title text-ink">
                  Ingredient drawer
                </DialogPrimitive.Title>
                <DialogPrimitive.Description className="mt-1 text-sm leading-normal text-ink-muted">
                  Same-session ingredients and macro totals.
                </DialogPrimitive.Description>
              </div>
              <DialogPrimitive.Close
                render={
                  <button
                    ref={closeRef}
                    className="fw-press inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-ink-muted ring-1 ring-inset ring-hairline-strong hover:bg-primary-50 hover:text-primary-700"
                    aria-label="Close ingredient drawer"
                  />
                }
              >
                <X className="size-4" strokeWidth={2.4} aria-hidden="true" />
              </DialogPrimitive.Close>
            </div>

            {/* 2×2 below 400px: four columns clip a four-digit calorie figure on a
                320px screen, and a clipped metric is worse than a taller panel. */}
            <div className="grid grid-cols-2 gap-1.5 px-5 pb-4 min-[400px]:grid-cols-4">
              {tiles.map((tile) => (
                <div
                  key={tile.label}
                  className={cn("min-w-0 rounded-inner px-2 py-2.5 text-center", tile.tone)}
                >
                  <p className="truncate type-figure text-[20px]">
                    {tile.value}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-ink-muted">
                    {tile.label}
                  </p>
                </div>
              ))}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[max(env(safe-area-inset-bottom),24px)]">
              {ingredients.length === 0 ? (
                <div className="rounded-card border-[1.5px] border-dashed border-primary-200 p-[18px] text-center text-sm leading-normal text-ink-muted">
                  Add foods and they will appear here for this meal-building session.
                </div>
              ) : (
                <ListCard>
                  {ingredients.map((ingredient) => (
                    <div key={ingredient.id} className="px-4 py-3">
                      <p className="text-sm font-semibold leading-snug text-ink">{ingredient.name}</p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs leading-5 text-ink-muted">
                        <span className="whitespace-nowrap font-bold text-ink">
                          {ingredient.totals.calories.toLocaleString()} kcal
                        </span>
                        {DRAWER_MACROS.map((macro) => (
                          <span
                            key={macro.key}
                            className="inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <span
                              aria-hidden="true"
                              className="size-1.5 shrink-0 rounded-full"
                              style={{ backgroundColor: macro.color }}
                            />
                            {ingredient.totals[macro.key]}g {macro.label}
                          </span>
                        ))}
                      </p>
                    </div>
                  ))}
                </ListCard>
              )}
            </div>
          </aside>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function MealTypeSelector({
  mealType,
  onSelect,
}: {
  mealType: MealType;
  onSelect: (type: MealType) => void;
}) {
  return (
    <section>
      <div className="flex items-center justify-between gap-3">
        <h3 className="type-eyebrow text-primary-700">Logging for</h3>
        <Badge variant="default" size="sm">
          {formatMealType(mealType)}
        </Badge>
      </div>
      {/* Two columns below 360px: "Breakfast" needs ~70px and a 320px phone
          leaves 67px per column at four across. */}
      <div className="mt-2.5 grid grid-cols-2 gap-1.5 min-[360px]:grid-cols-4">
        {MEAL_TYPES.map((type) => (
          <Chip
            key={type}
            selected={mealType === type}
            onClick={() => onSelect(type)}
            className="w-full px-1.5"
          >
            {formatMealType(type)}
          </Chip>
        ))}
      </div>
    </section>
  );
}

export default function LogPage() {
  // Reuse the route-level skeleton rather than keeping a second, coarser copy
  // here — two different pending states for one screen guarantees one of them
  // reflows into the real layout.
  return (
    <Suspense fallback={<LogLoading />}>
      <KeyedLogContent />
    </Suspense>
  );
}

// LogContent reads ?mode, ?meal and ?food once, on mount. Quick log and the
// top bar search link here with new params while Log is already open, so a
// new query starts a fresh page.
function KeyedLogContent() {
  const searchParams = useSearchParams();
  return <LogContent key={searchParams.toString()} />;
}
