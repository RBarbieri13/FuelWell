"use client";

import { Suspense, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Barcode, Camera, MapPin, MessageSquare, type LucideIcon } from "lucide-react";
import { useUndoToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils/cn";
import LogLoading from "./loading";
import {
  formatMealType,
  sumMeals,
  type MealItem,
  type MealRecord,
  type MealType,
  type NutritionSource,
} from "@/lib/fuelwell-data";
import { buildMealGoalImpact, type DataSource, type MealConfidence, type MealGoalImpact } from "@/lib/goal-context";
import { getDayLogSnapshot, useDayBudget, useDayLog, useMealHistory } from "@/lib/use-day-log";
import { FOOD_DATABASE, type FoodItem } from "@/lib/food-database";
import { isMealType, nextOpenMeal } from "@/lib/next-open-meal";
import {
  addTotals,
  mealTray,
  mealTrayKey,
  trayItemFromFood,
  trayMealItems,
  trayMealName,
  trayTotals,
  useMealTray,
  type TrayItem,
} from "@/lib/log/meal-tray";
import { FoodSearch, FoodSearchField } from "@/components/log/food-search";
import { PortionPicker } from "@/components/log/portion-picker";
import { CustomMealForm, type CustomMealDraft } from "@/components/log/custom-meal-form";
import { LoggedMeals } from "@/components/log/logged-meals";
import { useMediaQuery } from "@/components/patterns/use-media-query";
import { GoalImpactCard } from "@/components/log/goal-impact-card";
import { BarcodeLookup } from "@/components/log/barcode-lookup";
import { PhotoEstimateReview } from "@/components/log/photo-estimate-review";
import { RestaurantFinder } from "@/components/log/restaurant-finder";
import { MealPill, mealWord } from "@/components/log/log-parts";
import { QuickPicks, RepeatCard, foodForItemName, repeatPick } from "@/components/log/quick-picks";
import { MealTrayBar, MealTrayPanel, MealTraySheet } from "@/components/log/tray-panel";

type LogMode = "search" | "restaurant" | "photo" | "scan";
const LOG_MODES: LogMode[] = ["search", "restaurant", "photo", "scan"];

const MODE_TITLE: Record<Exclude<LogMode, "search">, { label: string; icon: LucideIcon }> = {
  scan: { label: "Scan", icon: Barcode },
  photo: { label: "Photo", icon: Camera },
  restaurant: { label: "Eat out", icon: MapPin },
};

const CONFIDENCE: Record<NutritionSource, { confidence: MealConfidence; dataSource: DataSource }> = {
  manual: { confidence: "manual", dataSource: "user_entered" },
  food_database: { confidence: "database", dataSource: "database" },
  restaurant_database: { confidence: "database", dataSource: "database" },
  barcode_sample: { confidence: "database", dataSource: "database" },
  recipe_database: { confidence: "database", dataSource: "database" },
  generated_food_estimate: { confidence: "database", dataSource: "database" },
  generated_recipe_estimate: { confidence: "estimate", dataSource: "estimate" },
  photo_estimate: { confidence: "estimate", dataSource: "estimate" },
  description_estimate: { confidence: "estimate", dataSource: "estimate" },
};

const noopSubscribe = () => () => {};

/** False on the server and during hydration, so device-time defaults never differ from the server render. */
function useHydrated() {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}

// Set when a tile pushed a mode, so "Search foods" can go back instead of stacking another Log entry.
const PUSHED_MODE_KEY = "fuelwell.log.pushedMode";
// The meal the member picked, kept for this tab and day so Back, reload or a mode link that drops ?meal=
// returns to the same meal and the same saved tray rather than the clock's default.
const MEAL_CHOICE_KEY = "fuelwell.log.meal";

function readMealChoice(day: string): MealType | null {
  try {
    const stored = JSON.parse(window.sessionStorage.getItem(MEAL_CHOICE_KEY) ?? "null") as { day?: string; meal?: unknown } | null;
    return stored?.day === day && isMealType(stored.meal) ? stored.meal : null;
  } catch {
    return null;
  }
}

function storeMealChoice(day: string, meal: MealType) {
  try {
    window.sessionStorage.setItem(MEAL_CHOICE_KEY, JSON.stringify({ day, meal }));
  } catch {
    // Blocked storage: the choice lasts for this view only.
  }
}

function weakestConfidence(items: TrayItem[]) {
  const order: MealConfidence[] = ["estimate", "manual", "database", "exact"];
  const levels = items.map((item) => CONFIDENCE[item.nutritionSource]);
  return levels.sort((a, b) => order.indexOf(a.confidence) - order.indexOf(b.confidence))[0] ?? CONFIDENCE.manual;
}

function LogContent() {
  const searchParams = useSearchParams();
  const requestedMode = searchParams.get("mode");
  const requestedMeal = searchParams.get("meal");
  const { meals, totals, context, loaded, notice } = useDayBudget();
  const { addMeal, addMealRecord, removeMeal, updateMealItem, moveMeal, removeMealItem, persistence } = useDayLog();
  const history = useMealHistory(7);
  const tray = useMealTray();
  const { showUndo, undoToast } = useUndoToast();
  const router = useRouter();
  const hydrated = useHydrated();
  const dayReady = persistence.mode !== "unknown" && persistence.status !== "loading";
  const wide = useMediaQuery("(min-width: 64rem)");
  // Same rule as Quick log, so both offer the same meal at the same moment.
  const autoMeal: MealType = hydrated ? nextOpenMeal(meals.map((record) => record.mealType), new Date()) : "lunch";

  // The mode lives in the URL, so Back from Scan, Photo or Eat out returns to search.
  const mode: LogMode = LOG_MODES.includes(requestedMode as LogMode) ? (requestedMode as LogMode) : "search";
  const [chosenMeal, setChosenMeal] = useState<MealType | null>(() => (isMealType(requestedMeal) ? requestedMeal : null));
  const pickedMeal = chosenMeal ?? (hydrated ? readMealChoice(persistence.date) : null);
  const mealType = pickedMeal ?? autoMeal;
  const meal = mealWord(mealType);
  const [query, setQuery] = useState(() => searchParams.get("q") ?? "");
  const [picked, setPicked] = useState<{ food: FoodItem; source: NutritionSource } | null>(() => {
    const food = FOOD_DATABASE.find((candidate) => candidate.id === searchParams.get("food"));
    return food ? { food, source: "food_database" } : null;
  });
  const [traySheetOpen, setTraySheetOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [receipt, setReceipt] = useState<{ text: string; impact: MealGoalImpact | null } | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const quickPicksRef = useRef<HTMLDivElement>(null);
  const trayBarRef = useRef<HTMLButtonElement>(null);
  const [trayBarHeight, setTrayBarHeight] = useState(0);
  const trayShown = tray.items.length > 0;

  // Chips wrap, so the bar's height varies; the spacer under the page follows it so nothing ends up behind the bar.
  useEffect(() => {
    const bar = trayBarRef.current?.closest("section");
    if (!trayShown || !bar) return;
    const observer = new ResizeObserver(() => setTrayBarHeight(bar.getBoundingClientRect().height));
    observer.observe(bar);
    return () => observer.disconnect();
  }, [trayShown]);

  useEffect(() => {
    if (requestedMode === "search") searchRef.current?.focus();
  }, [requestedMode]);

  useEffect(() => {
    if (isMealType(requestedMeal)) storeMealChoice(persistence.date, requestedMeal);
  }, [requestedMeal, persistence.date]);

  function chooseMeal(type: MealType) {
    setChosenMeal(type);
    storeMealChoice(persistence.date, type);
  }

  const trayOwner = persistence.userId ?? persistence.mode;
  useEffect(() => {
    if (!hydrated || persistence.mode === "unknown") return;
    mealTray.bind(mealTrayKey(trayOwner, persistence.date, mealType));
  }, [hydrated, trayOwner, persistence.mode, persistence.date, mealType]);

  function goMode(next: LogMode, extra: Record<string, string> = {}) {
    const params = new URLSearchParams({ ...(next === "search" ? {} : { mode: next }), ...extra });
    if (pickedMeal && !params.has("meal")) params.set("meal", pickedMeal);
    window.sessionStorage.setItem(PUSHED_MODE_KEY, "1");
    router.push(`/app/log${params.size ? `?${params.toString()}` : ""}`, { scroll: false });
  }

  function backToSearch() {
    if (window.sessionStorage.getItem(PUSHED_MODE_KEY) === "1") {
      window.sessionStorage.removeItem(PUSHED_MODE_KEY);
      router.back();
      return;
    }
    router.replace(`/app/log${pickedMeal ? `?meal=${pickedMeal}` : ""}`, { scroll: false });
  }

  const targets = loaded ? context.targets : null;
  const left = loaded ? { calories: context.remaining.calories, protein: context.remaining.protein } : null;
  const trayTotal = trayTotals(tray.items);
  const eatenWithTray = addTotals(totals, trayTotal);
  const leftAfterTray = targets
    ? {
        calories: Math.max(0, Math.round(targets.calories - eatenWithTray.calories)),
        protein: Math.max(0, Math.round(targets.protein - eatenWithTray.protein)),
      }
    : null;
  const trayFoodIds = tray.items.map((item) => item.foodId).filter((id): id is string => Boolean(id));
  const recentFoodIds = [...meals, ...history.flatMap((day) => day.meals)]
    .flatMap((record) => record.items)
    .map((item) => foodForItemName(item.name)?.id)
    .filter((id): id is string => Boolean(id));
  const repeat = repeatPick(mealType, meals, history);

  function impactFor(confidence: { confidence: MealConfidence; dataSource: DataSource }) {
    // Until the member's plan has loaded, an impact against the placeholder plan would show targets that are nobody's.
    return loaded
      ? buildMealGoalImpact({
          totalsAfter: sumMeals(getDayLogSnapshot().meals),
          targets: context.targets,
          confidence: confidence.confidence,
          source: confidence.dataSource,
        })
      : null;
  }

  async function saveMeal(name: string, payload: Array<Omit<MealItem, "id">>, confidence: { confidence: MealConfidence; dataSource: DataSource }) {
    setSaveError("");
    // Keep the slot put once something is logged; the open-meal default would otherwise move on.
    if (!chosenMeal) setChosenMeal(mealType);
    const result = await addMeal({ mealType, name, items: payload });
    if (!result.ok) {
      setSaveError(result.error);
      return null;
    }
    const kcal = Math.round(payload.reduce((sum, item) => sum + item.calories, 0));
    setReceipt({ text: `${name} logged to ${meal} · ${kcal.toLocaleString()} kcal.`, impact: impactFor(confidence) });
    return { record: result.value, kcal };
  }

  async function logNow(item: TrayItem) {
    const saved = await saveMeal(item.name, trayMealItems([item]), CONFIDENCE[item.nutritionSource]);
    if (!saved) return;
    setPicked(null);
    showUndo(`${item.name} logged · ${saved.kcal.toLocaleString()} kcal`, () => {
      void removeMeal(saved.record.id);
      setReceipt(null);
    });
  }

  async function logTray() {
    if (tray.items.length === 0 || saving) return;
    const items = tray.items;
    const trayName = tray.name;
    const name = trayName.trim() || trayMealName(items);
    setSaving(true);
    const saved = await saveMeal(name, trayMealItems(items), weakestConfidence(items));
    setSaving(false);
    if (!saved) return;
    mealTray.clear();
    setTraySheetOpen(false);
    showUndo(`${name} logged · ${saved.kcal.toLocaleString()} kcal`, () => {
      void removeMeal(saved.record.id);
      mealTray.restore(items, trayName);
      setReceipt(null);
    });
  }

  async function repeatMeal(record: MealRecord) {
    const payload = record.items.map((item) => ({
      name: item.name,
      servings: item.servings,
      calories: item.calories,
      protein: item.protein,
      carbs: item.carbs,
      fat: item.fat,
      ...(item.portionLabel ? { portionLabel: item.portionLabel } : {}),
      ...(item.nutritionSource ? { nutritionSource: item.nutritionSource } : {}),
    }));
    const saved = await saveMeal(record.name, payload, CONFIDENCE[record.items[0]?.nutritionSource ?? "manual"]);
    if (!saved) return;
    showUndo(`${record.name} logged again · ${saved.kcal.toLocaleString()} kcal`, () => {
      void removeMeal(saved.record.id);
      setReceipt(null);
    });
  }

  function addToTray(item: TrayItem) {
    mealTray.add(item);
    setPicked(null);
  }

  function addCustomMeal(draft: CustomMealDraft) {
    mealTray.add({
      id: `tray-custom-${Date.now().toString(36)}`,
      name: draft.name,
      portionLabel: draft.portionLabel,
      amount: 0,
      servings: 1,
      base: draft.totals,
      nutritionSource: "manual",
    });
  }

  function addPhotoItems(items: TrayItem[]) {
    items.forEach((item) => mealTray.add(item));
  }

  function removeFoodFromTray(food: FoodItem) {
    tray.items.filter((item) => item.foodId === food.id).forEach((item) => mealTray.remove(item.id));
  }

  function addToSlot(type: MealType, how: "search" | "repeat") {
    chooseMeal(type);
    if (mode !== "search") {
      goMode("search", { mode: "search", meal: type });
      return;
    }
    setQuery("");
    const target = how === "repeat" ? quickPicksRef.current : searchRef.current;
    target?.scrollIntoView({ behavior: "smooth", block: "center" });
    if (how === "search") searchRef.current?.focus({ preventScroll: true });
  }

  const pickHandlers = {
    mealWord: meal,
    trayFoodIds,
    onOpen: (food: FoodItem) => setPicked({ food, source: "food_database" }),
    onAdd: (food: FoodItem) => mealTray.add(trayItemFromFood(food)),
    onRemove: removeFoodFromTray,
    onLogNow: (food: FoodItem) => void logNow(trayItemFromFood(food)),
  };

  const trayProps = {
    mealType,
    items: tray.items,
    name: tray.name,
    totals: trayTotal,
    eaten: totals,
    targets,
    saving,
    onLog: () => void logTray(),
  };

  const coachPrompt = query.trim() ? `Log ${query.trim()} for ${meal}` : `Log my ${meal}: `;
  const tiles: { key: string; label: string; icon: LucideIcon; onClick?: () => void; href?: string }[] = [
    { key: "scan", label: "Scan", icon: Barcode, onClick: () => goMode("scan") },
    { key: "photo", label: "Photo", icon: Camera, onClick: () => goMode("photo") },
    { key: "coach", label: "Tell Coach", icon: MessageSquare, href: `/app/coach?prompt=${encodeURIComponent(coachPrompt)}` },
    { key: "restaurant", label: "Eat out", icon: MapPin, onClick: () => goMode("restaurant") },
  ];
  const ModeIcon = mode === "search" ? null : MODE_TITLE[mode].icon;

  // One timeline at a time: below 1024 it follows the search column, from 1024 it sits under the tray.
  const loggedMeals = (
    <LoggedMeals
      meals={meals}
      left={left}
      onSaveItem={(record, itemId, patch, type) => void saveItem(record, itemId, patch, type)}
      onRemoveItem={(record, item) => void removeItem(record, item)}
      onRemoveMeal={(record) => void removeWholeMeal(record)}
      onAddToSlot={addToSlot}
    />
  );

  return (
    // data-log-ready appears once React has hydrated and the day's meals have arrived, so tests click
    // handlers that exist and never count the list before it fills.
    <div className="mx-auto w-full min-w-0 px-4 pt-2 md:px-9 md:py-8" data-log-ready={hydrated && dayReady ? "" : undefined}>
      <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 space-y-4 md:space-y-5">
          <header className="space-y-1">
            {mode !== "search" && ModeIcon && (
              <div className="flex items-center justify-between gap-3">
                <p className="inline-flex items-center gap-1.5 type-eyebrow text-primary-700">
                  <ModeIcon className="size-4" strokeWidth={2} aria-hidden="true" />
                  {MODE_TITLE[mode].label}
                </p>
                <button
                  type="button"
                  onClick={backToSearch}
                  className="fw-press -my-2 inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-[13px] font-bold text-primary-800 hover:bg-primary-50"
                >
                  <ArrowLeft className="size-4" strokeWidth={2.4} aria-hidden="true" />
                  Search foods
                </button>
              </div>
            )}
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <h1 className="type-display text-[36px] leading-[1.05] text-ink md:text-[44px]">Log a meal</h1>
                <p className="mt-1.5 text-[15px] text-ink-muted" role="status">
                  {left ? (
                    <>
                      <b className="font-bold text-ink">{left.calories.toLocaleString()} kcal</b> ·{" "}
                      <b className="font-bold text-ink">{left.protein}g protein</b> left<span className="hidden md:inline"> today</span>
                    </>
                  ) : notice ? (
                    "Your targets did not load, so nothing here shows what is left. Refresh to retry."
                  ) : (
                    "Loading your targets…"
                  )}
                </p>
              </div>
              <MealPill mealType={mealType} onSelect={chooseMeal} />
            </div>
          </header>

          {mode === "search" && (
            <>
              <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center">
                <FoodSearchField ref={searchRef} value={query} onChange={setQuery} className="lg:min-w-48 lg:flex-1" />
                <nav aria-label="Other ways to log" className={cn("grid grid-cols-4 gap-2 lg:flex lg:shrink-0", query && "max-lg:hidden")}>
                  {tiles.map((tile) => {
                    const className =
                      "fw-press flex min-h-[72px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-card bg-surface px-1 text-[13px] font-bold text-ink ring-1 min-[360px]:text-[14px] ring-inset ring-hairline transition-colors hover:bg-primary-50 lg:min-h-12 lg:flex-row lg:rounded-full lg:px-3.5 lg:text-primary-800";
                    const inner = (
                      <>
                        <tile.icon className="size-[22px] shrink-0 text-primary-700 lg:size-[18px]" strokeWidth={2} aria-hidden="true" />
                        <span className="max-w-full text-center leading-tight [overflow-wrap:anywhere]">{tile.label}</span>
                      </>
                    );
                    return tile.href ? (
                      <Link key={tile.key} href={tile.href} className={className}>
                        {inner}
                      </Link>
                    ) : (
                      <button key={tile.key} type="button" onClick={tile.onClick} className={className}>
                        {inner}
                      </button>
                    );
                  })}
                </nav>
              </div>
            </>
          )}

          {(receipt || saveError) && (
            <div className="space-y-2" aria-live="polite">
              {saveError && (
                <p role="alert" className="rounded-inner border border-accent-200 bg-accent-50 px-4 py-3 text-sm leading-normal text-accent-700">
                  Meal could not be saved. {saveError}
                </p>
              )}
              {receipt && <GoalImpactCard impact={receipt.impact} text={receipt.text} onDismiss={() => setReceipt(null)} />}
            </div>
          )}

          {mode === "search" &&
            (query.trim() ? (
              <FoodSearch query={query} recentFoodIds={recentFoodIds} leftAfterTray={leftAfterTray} {...pickHandlers} />
            ) : (
              <div ref={quickPicksRef} className="space-y-4">
                {repeat && <RepeatCard pick={repeat} onLog={(record) => void repeatMeal(record)} quiet={wide || tray.items.length > 0} />}
                <QuickPicks today={meals} history={history} onRepeatMeal={(record) => void repeatMeal(record)} {...pickHandlers} />
              </div>
            ))}

          {mode === "photo" && <PhotoEstimateReview mealWord={meal} leftBefore={leftAfterTray} onAddItems={addPhotoItems} onSearch={(text) => goMode("search", { mode: "search", q: text })} />}

          {mode === "restaurant" && loaded && (
            <RestaurantFinder
              totals={eatenWithTray}
              targets={context.targets}
              mealType={mealType}
              mealWord={meal}
              quiet={wide || tray.items.length > 0}
              onAddItem={(item) => mealTray.add(item)}
            />
          )}
          {mode === "restaurant" && !loaded && (
            <p role="status" className="rounded-card border border-hairline bg-surface p-4 text-sm leading-normal text-ink-muted shadow-e2">
              {notice
                ? "Restaurant picks are ranked against your targets, which did not load. Refresh to retry."
                : "Loading your targets…"}
            </p>
          )}

          {mode === "scan" && (
            <BarcodeLookup
              mealWord={meal}
              onAddToTray={addToTray}
              onLogNow={(item) => void logNow(item)}
            />
          )}

          <CustomMealForm mealTypeLabel={formatMealType(mealType)} onSubmit={addCustomMeal} />

          {!wide && loggedMeals}
          {trayShown && (
            <div aria-hidden="true" className="h-48 lg:hidden" style={trayBarHeight ? { height: trayBarHeight + 16 } : undefined} />
          )}
        </div>

        <aside aria-label="Current meal and today" className="hidden min-w-0 lg:block">
          {/* The column scrolls on its own so the tray's Log button stays in view beside a long result list. */}
          <div className="sticky top-6 -m-2 max-h-[calc(100dvh-3rem)] space-y-5 overflow-y-auto overscroll-contain p-2">
            <MealTrayPanel {...trayProps} />
            {wide && loggedMeals}
          </div>
        </aside>
      </div>

      {tray.items.length > 0 && (
        <div className="lg:hidden">
          <MealTrayBar ref={trayBarRef} {...trayProps} open={traySheetOpen} onOpen={() => setTraySheetOpen(true)} />
        </div>
      )}
      <MealTraySheet {...trayProps} open={traySheetOpen} onOpenChange={setTraySheetOpen} />
      <PortionPicker
        food={picked?.food ?? null}
        source={picked?.source}
        onClose={() => setPicked(null)}
        mealType={mealType}
        eaten={eatenWithTray}
        targets={targets}
        onAddToTray={addToTray}
        onLogNow={(item) => void logNow(item)}
      />
      {undoToast}
    </div>
  );

  async function saveItem(record: MealRecord, itemId: string, patch: Partial<Omit<MealRecord["items"][number], "id">>, type: MealType) {
    const updated = await updateMealItem(record.id, itemId, patch);
    if (!updated.ok) return setSaveError(updated.error);
    if (type !== record.mealType) {
      const moved = await moveMeal(record.id, type);
      if (!moved.ok) setSaveError(moved.error);
    }
  }

  async function removeItem(record: MealRecord, item: MealRecord["items"][number]) {
    const result = await removeMealItem(record.id, item.id);
    if (!result.ok) return setSaveError(result.error);
    showUndo(`${record.items.length === 1 ? formatMealType(record.mealType) : item.name} removed · ${Math.round(item.calories)} kcal`, () => {
      void addMealRecord(record);
    });
  }

  async function removeWholeMeal(record: MealRecord) {
    const result = await removeMeal(record.id);
    if (!result.ok) return setSaveError(result.error);
    const kcal = Math.round(record.items.reduce((sum, item) => sum + item.calories, 0));
    showUndo(`${record.name} removed · ${kcal} kcal`, () => {
      void addMealRecord(record);
    });
  }
}

export default function LogPage() {
  return (
    <Suspense fallback={<LogLoading />}>
      <KeyedLogContent />
    </Suspense>
  );
}

// LogContent reads ?mode, ?meal and ?food once, on mount. Quick log and the top bar search link here
// with new params while Log is already open, so a new query starts a fresh page. The meal tray lives
// in a module store, so a half-built meal survives that.
function KeyedLogContent() {
  const searchParams = useSearchParams();
  return <LogContent key={searchParams.toString()} />;
}
