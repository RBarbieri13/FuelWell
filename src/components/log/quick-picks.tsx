"use client";

import { useState } from "react";
import { Heart, Repeat2, Sparkles, UtensilsCrossed } from "lucide-react";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { FoodRow } from "@/components/log/food-search";
import { MEAL_ICONS } from "@/components/log/log-parts";
import { FOOD_DATABASE, type FoodItem } from "@/lib/food-database";
import { formatMealType, sumMealItems, type MacroTotals, type MealRecord, type MealType } from "@/lib/fuelwell-data";
import type { PastDay } from "@/lib/use-day-log";
import { usePreferences } from "@/lib/use-preferences";
import { cn } from "@/lib/utils/cn";

type Tab = "recent" | "favourites" | "frequent";

const BY_NAME = new Map(FOOD_DATABASE.map((food) => [food.name.toLowerCase(), food]));
const BY_ID = new Map(FOOD_DATABASE.map((food) => [food.id, food]));

/** Older logs put the serving in brackets after the name: "Banana (Medium piece (150 g))". */
export function foodForItemName(name: string): FoodItem | undefined {
  return BY_NAME.get(name.toLowerCase()) ?? BY_NAME.get(name.replace(/\s*\(.*\)\s*$/, "").toLowerCase());
}

type RepeatPick = { meal: MealRecord; label: string };

const WEEKDAY = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" });

/** Yesterday's meal in this slot, else the latest one in the last week. The preview's sample yesterday is labelled. */
export function repeatPick(mealType: MealType, today: MealRecord[], history: PastDay[]): RepeatPick | null {
  for (const [index, day] of history.entries()) {
    const meal = [...day.meals].reverse().find((candidate) => candidate.mealType === mealType && candidate.items.length > 0);
    if (!meal) continue;
    if (today.some((logged) => logged.mealType === mealType && logged.name === meal.name)) return null;
    const when = index === 0 ? "yesterday" : WEEKDAY.format(new Date(`${day.date}T00:00:00Z`));
    const label = `Same as ${when}'s ${mealType === "snack" ? "snack" : formatMealType(mealType).toLowerCase()}`;
    return { meal, label: day.sample ? `Sample · ${label}` : label };
  }
  return null;
}

type Pick =
  | { kind: "meal"; key: string; meal: MealRecord; totals: MacroTotals }
  | { kind: "food"; key: string; food: FoodItem; label?: string };

function recentPicks(today: MealRecord[], history: PastDay[]): Pick[] {
  const meals = [...[...today].reverse(), ...history.flatMap((day) => [...day.meals].reverse())];
  const seen = new Set<string>();
  const picks: Pick[] = [];
  for (const meal of meals) {
    if (meal.items.length === 0) continue;
    const single = meal.items.length === 1 ? foodForItemName(meal.items[0].name) : undefined;
    const key = single ? `food:${single.id}` : `meal:${meal.name.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    picks.push(single ? { kind: "food", key, food: single } : { kind: "meal", key, meal, totals: sumMealItems(meal.items) });
    if (picks.length === 6) break;
  }
  return picks;
}

function frequentPicks(today: MealRecord[], history: PastDay[]): Pick[] {
  const days = [today, ...history.map((day) => day.meals)];
  const counts = new Map<string, { food: FoodItem; days: number }>();
  for (const meals of days) {
    const onDay = new Set<string>();
    for (const item of meals.flatMap((meal) => meal.items)) {
      const food = foodForItemName(item.name);
      if (food) onDay.add(food.id);
    }
    for (const id of onDay) {
      const food = BY_ID.get(id);
      if (food) counts.set(id, { food, days: (counts.get(id)?.days ?? 0) + 1 });
    }
  }
  return [...counts.values()]
    .filter((entry) => entry.days > 1)
    .sort((a, b) => b.days - a.days)
    .slice(0, 6)
    .map((entry) => ({ kind: "food", key: entry.food.id, food: entry.food, label: `On ${entry.days} of the last ${days.length} days` }));
}

export function RepeatCard({
  pick,
  onLog,
  quiet,
}: {
  pick: RepeatPick;
  onLog: (meal: MealRecord) => void;
  /** A second mint block would compete with the tray, so the card goes white while the tray shows (always from 1024). */
  quiet: boolean;
}) {
  const totals = sumMealItems(pick.meal.items);
  return (
    <section
      aria-label={pick.label}
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 rounded-card border p-4",
        quiet ? "border-hairline bg-surface shadow-e2" : "border-mint-line bg-mint-block",
      )}
    >
      <div className="min-w-0">
        <p className="type-eyebrow text-primary-700">{pick.label}</p>
        <h2 className="mt-1 type-card-title text-[20px] text-ink">{pick.meal.name}</h2>
        <p className="mt-2 flex flex-wrap gap-1.5 text-[13px] font-bold">
          <span className="rounded-full bg-surface px-3 py-1 text-ink ring-1 ring-inset ring-hairline">{totals.calories.toLocaleString()} kcal</span>
          <span className="rounded-full bg-sky-50 px-3 py-1 text-sky-700">{totals.protein}g protein</span>
        </p>
      </div>
      <button
        type="button"
        onClick={() => onLog(pick.meal)}
        aria-label={`Log ${pick.meal.name} again`}
        className="fw-press inline-flex min-h-12 shrink-0 items-center gap-2 rounded-full bg-primary-700 px-5 text-[15px] font-bold text-white transition-colors hover:bg-primary-800"
      >
        <Repeat2 className="size-[18px]" strokeWidth={2.2} aria-hidden="true" />
        Log again
      </button>
    </section>
  );
}

export function QuickPicks({
  today,
  history,
  mealWord,
  trayFoodIds,
  onOpen,
  onAdd,
  onRemove,
  onLogNow,
  onRepeatMeal,
}: {
  today: MealRecord[];
  history: PastDay[];
  mealWord: string;
  trayFoodIds: string[];
  onOpen: (food: FoodItem) => void;
  onAdd: (food: FoodItem) => void;
  onRemove: (food: FoodItem) => void;
  onLogNow: (food: FoodItem) => void;
  onRepeatMeal: (meal: MealRecord) => void;
}) {
  const [tab, setTab] = useState<Tab>("recent");
  const { likes } = usePreferences();
  const picks: Pick[] =
    tab === "recent"
      ? recentPicks(today, history)
      : tab === "favourites"
        ? likes.map((id) => BY_ID.get(id)).filter((food): food is FoodItem => Boolean(food)).slice(0, 8).map((food) => ({ kind: "food", key: food.id, food }))
        : frequentPicks(today, history);

  const empty = {
    recent: { icon: UtensilsCrossed, text: "Foods and meals you log show up here for one-tap repeats." },
    favourites: { icon: Heart, text: "Tap the thumbs up on a food's portion sheet to keep it here." },
    frequent: { icon: Sparkles, text: "Foods you log on more than one day this week show up here." },
  }[tab];

  return (
    <section aria-label="Quick picks" className="space-y-3">
      <SegmentedControl
        label="Quick picks"
        value={tab}
        onValueChange={setTab}
        options={[
          { value: "recent", label: "Recent" },
          { value: "favourites", label: "Favourites" },
          { value: "frequent", label: "Frequent" },
        ]}
      />
      {picks.length === 0 ? (
        <p className="flex items-center gap-3 rounded-card border-[1.5px] border-dashed border-primary-200 p-4 text-sm leading-normal text-ink-muted">
          <empty.icon className="size-5 shrink-0 text-primary-700" strokeWidth={2} aria-hidden="true" />
          {empty.text}
        </p>
      ) : (
        <ul aria-label={`${tab} foods`} className="overflow-hidden rounded-card border border-hairline bg-surface shadow-e2">
          {picks.map((pick) =>
            pick.kind === "food" ? (
              <FoodRow
                key={pick.key}
                food={pick.food}
                inTray={trayFoodIds.includes(pick.food.id)}
                mealWord={mealWord}
                leftAfterTray={null}
                onOpen={onOpen}
                onAdd={onAdd}
                onRemove={onRemove}
                onLogNow={onLogNow}
                meta={pick.label}
              />
            ) : (
              <MealPickRow key={pick.key} meal={pick.meal} totals={pick.totals} mealWord={mealWord} onLog={onRepeatMeal} />
            ),
          )}
        </ul>
      )}
    </section>
  );
}

function MealPickRow({ meal, totals, mealWord, onLog }: { meal: MealRecord; totals: MacroTotals; mealWord: string; onLog: (meal: MealRecord) => void }) {
  const Icon = MEAL_ICONS[meal.mealType];
  return (
    <li className="flex min-w-0 items-center gap-3 border-b border-hairline-soft py-2 pl-4 pr-2 last:border-b-0 hover:bg-page">
      <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-page text-primary-700">
        <Icon className="size-[18px]" strokeWidth={2} />
      </span>
      <div className="min-w-0 flex-1 py-1">
        <p className="line-clamp-2 text-[15px] font-semibold leading-snug text-ink">{meal.name}</p>
        <p className="mt-0.5 text-[13px] text-ink-muted">
          Meal · {meal.items.length} {meal.items.length === 1 ? "item" : "items"} · {totals.calories.toLocaleString()} kcal · {totals.protein}g protein
        </p>
      </div>
      <button
        type="button"
        onClick={() => onLog(meal)}
        aria-label={`Log ${meal.name} again to ${mealWord}: ${totals.calories.toLocaleString()} kcal, ${totals.protein}g protein`}
        className="fw-press inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-primary-700 ring-1 ring-inset ring-hairline-strong transition-colors hover:bg-primary-50"
      >
        <Repeat2 className="size-[18px]" strokeWidth={2.4} aria-hidden="true" />
      </button>
    </li>
  );
}
