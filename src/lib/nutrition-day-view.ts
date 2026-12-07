import type { SupabaseClient } from "@supabase/supabase-js";
import { loadMealsByDay } from "@/lib/day-log-repository";
import { sumMeals, type MacroTargets, type MacroTotals, type MealRecord } from "@/lib/fuelwell-data";
import { dayCompleteness } from "@/lib/nutrition-day";
import { buildWeekView, daysBetween, weekOf, type WeekView } from "@/lib/nutrition-week";
import { sampleHistoryTotals } from "@/components/daily-detail/sample-history";

export type PastDay = {
  /** Meals logged that day. Empty for a sample day, which keeps totals only. */
  meals: MealRecord[];
  totals: MacroTotals;
  /** True when the day has meal rows to show, not just totals. */
  hasMeals: boolean;
};

export type DayView = {
  week: WeekView;
  /** Set when the selected day is not today. */
  past: PastDay | null;
};

/**
 * Week strip and selected past day for the sample user. Sample history keeps
 * day totals only, so a past sample day shows its picture without meal rows.
 * `history: false` is a new preview user, whose earlier days are empty.
 */
export function previewDayView(
  selected: string,
  today: string,
  todayMeals: MealRecord[],
  targets: MacroTargets,
  { history = true }: { history?: boolean } = {},
): DayView {
  const totalsFor = (date: string) => {
    const back = daysBetween(date, today);
    if (back === 0) return sumMeals(todayMeals);
    return (history ? sampleHistoryTotals(back) : null) ?? { calories: 0, protein: 0, carbs: 0, fat: 0 };
  };
  const week = buildWeekView(selected, today, (date) => dayCompleteness(totalsFor(date).calories, targets.calories));
  return {
    week,
    past: selected === today ? null : { meals: [], totals: totalsFor(selected), hasMeals: false },
  };
}

/**
 * Week strip and selected past day for a signed-in user, from one range read
 * of their own meals. A failed read keeps the page: the strip shows no dots
 * and the past day reads as unavailable rather than empty.
 */
export async function accountDayView(
  supabase: SupabaseClient,
  userId: string,
  selected: string,
  today: string,
  timeZone: string,
  todayMeals: MealRecord[],
  targets: MacroTargets
): Promise<DayView & { failed: boolean }> {
  const week = weekOf(selected);
  let byDay: Map<string, MealRecord[]> | null = null;
  try {
    byDay = await loadMealsByDay(supabase, userId, week[0], week[6] > today ? today : week[6], timeZone);
  } catch {
    byDay = null;
  }
  const mealsFor = (date: string) => (date === today ? todayMeals : byDay?.get(date) ?? []);
  const view = buildWeekView(selected, today, (date) =>
    byDay || date === today ? dayCompleteness(sumMeals(mealsFor(date)).calories, targets.calories) : "none"
  );
  const pastMeals = mealsFor(selected);
  return {
    week: view,
    failed: byDay === null,
    past:
      selected === today
        ? null
        : { meals: pastMeals, totals: sumMeals(pastMeals), hasMeals: pastMeals.length > 0 },
  };
}
