import { buildSampleHistory } from "@/components/progress/sample-history";
import { sumMeals, type MealRecord } from "@/lib/fuelwell-data";
import { addDays } from "@/lib/nutrition-week";
import type { CoachDaySnapshot } from "./types";

/**
 * Where Coach reads past days from (DECISIONS, data-truth pass): a member reads
 * only their own logged days, the default sample user in sample mode reads the
 * labelled sample history, and anyone else reads nothing before today.
 */
export type CoachHistorySource =
  | { kind: "member"; loadDays: (from: string, to: string) => Promise<Map<string, MealRecord[]>> }
  | { kind: "sample" }
  | { kind: "none" };

export type MacroHistoryDay = {
  date: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  source: "logged" | "sample";
};

/**
 * The preview kind only chooses between the two preview sources. A signed-in
 * member always reads their own days, whatever the request carries.
 */
export function coachHistorySource(input: {
  mode: string;
  previewKind?: string | null;
  loadDays?: (from: string, to: string) => Promise<Map<string, MealRecord[]>>;
}): CoachHistorySource {
  if (input.mode === "authenticated" && input.loadDays) return { kind: "member", loadDays: input.loadDays };
  if (input.mode === "preview") return input.previewKind === "new-user" ? { kind: "none" } : { kind: "sample" };
  return { kind: "none" };
}

const KCAL_PER_G = { protein: 4, carbs: 4, fat: 9 } as const;

function logged(date: string, meals: MealRecord[]): MacroHistoryDay {
  return { date, ...sumMeals(meals), source: "logged" };
}

/**
 * Days in the window ending on the snapshot's day, oldest first. A day with
 * nothing logged is left out, never filled with zero or sample figures, except
 * for the sample user, whose unlogged days are the labelled sample history.
 * Today always comes from the snapshot, which already holds this turn's changes.
 */
export async function macroHistory(
  source: CoachHistorySource | undefined,
  snapshot: Pick<CoachDaySnapshot, "date" | "meals">,
  windowDays: number,
): Promise<MacroHistoryDay[]> {
  const today = snapshot.date;
  const todayDay = snapshot.meals.length > 0 ? logged(today, snapshot.meals) : null;

  if (source?.kind === "sample") {
    return buildSampleHistory(windowDays, today).map((day) =>
      day.date === today && todayDay
        ? todayDay
        : {
            date: day.date,
            calories:
              day.protein * KCAL_PER_G.protein + day.carbs * KCAL_PER_G.carbs + day.fat * KCAL_PER_G.fat,
            protein: day.protein,
            carbs: day.carbs,
            fat: day.fat,
            source: "sample" as const,
          },
    );
  }

  const days: MacroHistoryDay[] = [];
  if (source?.kind === "member" && windowDays > 1) {
    const byDay = await source.loadDays(addDays(today, -(windowDays - 1)), addDays(today, -1));
    for (let back = windowDays - 1; back >= 1; back -= 1) {
      const date = addDays(today, -back);
      const meals = byDay.get(date);
      if (meals?.length) days.push(logged(date, meals));
    }
  }
  if (todayDay) days.push(todayDay);
  return days;
}

/** Averages over logged days only; null when no day in the window was logged. */
export function loggedAverages(series: MacroHistoryDay[]) {
  const loggedDays = series.filter((day) => day.source === "logged");
  if (loggedDays.length === 0) return { loggedDays: 0, avgCalories: null, avgProtein: null };
  const avg = (key: "calories" | "protein") =>
    Math.round(loggedDays.reduce((sum, day) => sum + day[key], 0) / loggedDays.length);
  return { loggedDays: loggedDays.length, avgCalories: avg("calories"), avgProtein: avg("protein") };
}
