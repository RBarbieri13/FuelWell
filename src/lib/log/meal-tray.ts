import { useSyncExternalStore } from "react";
import { FOOD_DATABASE, macrosForPortion, type FoodItem } from "@/lib/food-database";
import type { MacroTotals, MealItem, NutritionSource } from "@/lib/fuelwell-data";

export type TrayItem = {
  id: string;
  foodId?: string;
  name: string;
  /** Clean serving label, e.g. "Standard 140 g". */
  portionLabel: string;
  /** Grams or ml for one portion; 0 when the item has no weight (custom meals). */
  amount: number;
  /** Portion multiplier the tray stepper changes. */
  servings: number;
  /** Totals for one portion. */
  base: MacroTotals;
  nutritionSource: NutritionSource;
};

export const ZERO: MacroTotals = { calories: 0, protein: 0, carbs: 0, fat: 0 };

/** "Standard (140 g)" reads as "Standard 140 g" in lists and chips. */
export function cleanServingLabel(label: string) {
  return label.replace(/\s*\(([^()]*)\)\s*/g, " $1 ").replace(/\s+/g, " ").trim();
}

/** The middle serving is the food's standard one; one-serving foods use that one. */
/** Chip text: the portion word without its weight, "Standard 140 g" is "Standard". */
export function shortServingLabel(label: string) {
  return cleanServingLabel(label).replace(/\s+\d+(\.\d+)?\s*(g|ml)$/, "");
}

export function standardServing(food: FoodItem) {
  return food.commonServings[1] ?? food.commonServings[0] ?? { label: `100 ${food.servingUnit}`, amount: 100 };
}

export function portionTotals(food: FoodItem, amount: number): MacroTotals {
  const m = macrosForPortion(food, amount);
  return { calories: m.kcal, protein: m.protein, carbs: m.carbs, fat: m.fat };
}

export function scaleTotals(totals: MacroTotals, factor: number): MacroTotals {
  return {
    calories: Math.round(totals.calories * factor),
    protein: Math.round(totals.protein * factor),
    carbs: Math.round(totals.carbs * factor),
    fat: Math.round(totals.fat * factor),
  };
}

export function addTotals(a: MacroTotals, b: MacroTotals): MacroTotals {
  return {
    calories: a.calories + b.calories,
    protein: a.protein + b.protein,
    carbs: a.carbs + b.carbs,
    fat: a.fat + b.fat,
  };
}

export function foodSource(food: FoodItem, fallback: NutritionSource = "food_database"): NutritionSource {
  return food.category === "expanded_ingredients" ? "generated_food_estimate" : fallback;
}

export function trayItemFromFood(
  food: FoodItem,
  serving: { label: string; amount: number } = standardServing(food),
  servings = 1,
  source: NutritionSource = foodSource(food),
): TrayItem {
  return {
    id: `tray-${food.id}-${Math.random().toString(36).slice(2, 8)}`,
    foodId: food.id,
    name: food.name,
    portionLabel: cleanServingLabel(serving.label),
    amount: serving.amount,
    servings,
    base: portionTotals(food, serving.amount),
    nutritionSource: source,
  };
}

export function trayItemTotals(item: TrayItem): MacroTotals {
  return scaleTotals(item.base, item.servings);
}

export function trayTotals(items: TrayItem[]): MacroTotals {
  return items.reduce((sum, item) => addTotals(sum, trayItemTotals(item)), ZERO);
}

function primaryName(name: string) {
  return name.split(/[,(]/)[0].trim();
}

/** "Chicken breast, brown rice and broccoli": what the plate is, without how it was cooked. */
export function trayMealName(items: Pick<TrayItem, "name">[]) {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0].name;
  const names = items.map((item, index) => {
    const primary = primaryName(item.name);
    return index === 0 ? primary : primary.charAt(0).toLowerCase() + primary.slice(1);
  });
  if (names.length > 3) return `${names.slice(0, 3).join(", ")} and ${names.length - 3} more`;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** The meal items addMeal saves. Servings keep the existing convention: grams for database foods. */
export function trayMealItems(items: TrayItem[]): Array<Omit<MealItem, "id">> {
  return items.map((item) => ({
    name: item.name,
    portionLabel: servingsLabel(item),
    servings: item.amount > 0 ? Math.round(item.amount * item.servings * 10) / 10 : item.servings,
    ...trayItemTotals(item),
    nutritionSource: item.nutritionSource,
  }));
}

export function formatServings(value: number) {
  const whole = Math.floor(value);
  const half = value - whole >= 0.5;
  if (!half) return String(whole);
  return whole === 0 ? "½" : `${whole}½`;
}

function servingsLabel(item: TrayItem) {
  if (item.servings === 1 || item.amount <= 0) return item.portionLabel;
  return `${formatServings(item.servings)} × ${item.portionLabel}`;
}

/** 4 kcal per gram of protein and carbs, 9 per gram of fat. */
export function caloriesFromMacros(macros: Pick<MacroTotals, "protein" | "carbs" | "fat">) {
  return Math.round(macros.protein * 4 + macros.carbs * 4 + macros.fat * 9);
}

const BY_NAME = new Map(FOOD_DATABASE.map((food) => [food.name.toLowerCase(), food]));

/**
 * The serving line under a logged item: its saved label, else the database serving whose weight
 * matches the saved grams (signed-in items have no label column), else nothing.
 */
export function portionLabelFor(item: Pick<MealItem, "name" | "servings" | "portionLabel">) {
  if (item.portionLabel) return item.portionLabel;
  const food = BY_NAME.get(item.name.toLowerCase());
  if (!food || !(item.servings > 1)) return "";
  const serving = food.commonServings.find((candidate) => candidate.amount === item.servings);
  return serving ? cleanServingLabel(serving.label) : `${item.servings} ${food.servingUnit}`;
}

/* Tray store. Module level so a half-built meal survives the Log page remounting on a new query. */

let items: TrayItem[] = [];
let name = "";
const listeners = new Set<() => void>();
let snapshot = { items, name };
// Device storage key for the current owner, day and meal; null until the page binds one.
let storageKey: string | null = null;

export const MEAL_TRAY_STORAGE_PREFIX = "fuelwell.mealTray.v1";

export function mealTrayKey(owner: string, day: string, mealType: string) {
  return `${MEAL_TRAY_STORAGE_PREFIX}:${owner}:${day}:${mealType}`;
}

function readStored(key: string): { items: TrayItem[]; name: string } {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? (JSON.parse(raw) as { items?: unknown; name?: unknown }) : null;
    if (parsed && Array.isArray(parsed.items)) {
      return { items: parsed.items as TrayItem[], name: typeof parsed.name === "string" ? parsed.name : "" };
    }
  } catch {
    // Unreadable or blocked storage starts an empty tray.
  }
  return { items: [], name: "" };
}

function emit() {
  snapshot = { items, name };
  if (storageKey && typeof window !== "undefined") {
    try {
      if (items.length === 0) window.localStorage.removeItem(storageKey);
      else window.localStorage.setItem(storageKey, JSON.stringify({ items, name }));
    } catch {
      // Full or blocked storage: the tray still works for this visit.
    }
  }
  listeners.forEach((listener) => listener());
}

export const mealTray = {
  get: () => snapshot,
  /** Switches to the tray saved on this device for one owner, day and meal. */
  bind(key: string) {
    if (key === storageKey) return;
    storageKey = key;
    ({ items, name } = readStored(key));
    snapshot = { items, name };
    listeners.forEach((listener) => listener());
  },
  add(item: TrayItem) {
    const same = items.find((existing) => existing.foodId && existing.foodId === item.foodId && existing.amount === item.amount);
    items = same
      ? items.map((existing) => (existing === same ? { ...existing, servings: existing.servings + item.servings } : existing))
      : [...items, item];
    emit();
  },
  setServings(id: string, servings: number) {
    items = items.map((item) => (item.id === id ? { ...item, servings } : item));
    emit();
  },
  remove(id: string) {
    items = items.filter((item) => item.id !== id);
    if (items.length === 0) name = "";
    emit();
  },
  restore(next: TrayItem[], nextName = "") {
    items = next;
    name = nextName;
    emit();
  },
  rename(next: string) {
    name = next;
    emit();
  },
  clear() {
    items = [];
    name = "";
    emit();
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

const EMPTY = { items: [] as TrayItem[], name: "" };

export function useMealTray() {
  return useSyncExternalStore(mealTray.subscribe, mealTray.get, () => EMPTY);
}
