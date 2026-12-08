import { sumMeals, type MacroTotals, type MealRecord } from "@/lib/fuelwell-data";
import { addDays, daysBetween } from "@/lib/nutrition-week";
import { dayCompleteness } from "@/lib/nutrition-day";
import { chartDayLabel, sampleDayTotals } from "@/components/progress/sample-history";

export const LB_PER_KG = 2.20462;
export const CM_PER_IN = 2.54;

/** Weight and waist follow the units chosen in Settings (lead decision H). */
export type WeightUnit = "lb" | "kg";
export function weightUnitFor(system: "metric" | "imperial"): WeightUnit {
  return system === "metric" ? "kg" : "lb";
}
export function lbIn(unit: WeightUnit, lb: number) {
  return unit === "kg" ? lb / LB_PER_KG : lb;
}
/** "180.8 lb" or "82.0 kg". */
export function formatWeight(lb: number, unit: WeightUnit) {
  return `${lbIn(unit, lb).toFixed(1)} ${unit}`;
}
export function waistIn(system: "metric" | "imperial", cm: number) {
  return system === "metric" ? { value: cm, unit: "cm" as const } : { value: cm / CM_PER_IN, unit: "in" as const };
}

export type RangeDays = 7 | 30 | 90;

/** One day of history as the Progress page reads it. */
export type DaySummary = MacroTotals & {
  date: string;
  label: string;
  /** Meals that day; a sample day carries its sample meal count. Null when unknown. */
  mealCount: number | null;
  source: "logged" | "sample" | "none";
};

/** A signed-in day read from the account: totals and how many meals. */
export type AccountDay = MacroTotals & { date: string; mealCount: number };

export type HistorySource = { kind: "account"; days: AccountDay[] } | { kind: "sample" } | { kind: "unavailable" };

/**
 * The sample user's past days carry 3 or 4 sample meals, so the calendar's
 * meal-count rule reads them as the full days Daily review shows.
 */
export function sampleMealCount(daysAgo: number) {
  return daysAgo % 3 === 0 ? 4 : 3;
}

/**
 * Lead decision A: in preview only the default sample user gets sample
 * history. A new preview user's past days are what this device logged.
 */
export function previewHistorySource(newUser: boolean, deviceDays: AccountDay[]): HistorySource {
  return newUser ? { kind: "account", days: deviceDays } : { kind: "sample" };
}

/** One range read of meals, grouped by day, as the plain rows the client needs. */
export function accountDaysFrom(byDay: Map<string, MealRecord[]>): AccountDay[] {
  return [...byDay].map(([date, meals]) => ({ date, ...sumMeals(meals), mealCount: meals.length }));
}

/**
 * The days of a range, oldest first, ending today. Today always comes from the
 * live log. Past days come from the account when it was read, or from the
 * labelled sample history in sample mode.
 */
export function buildRangeDays(input: {
  today: string;
  days: RangeDays;
  todayTotals: MacroTotals;
  todayMealCount: number;
  history: HistorySource;
}): DaySummary[] {
  const accountByDate =
    input.history.kind === "account" ? new Map(input.history.days.map((day) => [day.date, day])) : null;
  const result: DaySummary[] = [];
  for (let back = input.days - 1; back >= 0; back -= 1) {
    const date = addDays(input.today, -back);
    const label = chartDayLabel(date, input.today, input.days);
    if (back === 0) {
      result.push({
        date,
        label,
        ...input.todayTotals,
        mealCount: input.todayMealCount,
        source: input.todayTotals.calories > 0 ? "logged" : "none",
      });
      continue;
    }
    if (input.history.kind === "sample") {
      result.push({ date, label, ...sampleDayTotals(back), mealCount: sampleMealCount(back), source: "sample" });
      continue;
    }
    const day = accountByDate?.get(date);
    result.push(
      day && day.calories > 0
        ? { date, label, calories: day.calories, protein: day.protein, carbs: day.carbs, fat: day.fat, mealCount: day.mealCount, source: "logged" }
        : { date, label, calories: 0, protein: 0, carbs: 0, fat: 0, mealCount: day?.mealCount ?? 0, source: "none" }
    );
  }
  return result;
}

export type CalendarLevel = "full" | "some" | "none";

/**
 * The logging calendar's three steps: 3 or more meals, 1 or 2, none, the same
 * rule its legend states. A day without a meal count falls back to how
 * complete the day was, the Nutrition week strip's rule.
 */
export function calendarLevel(day: DaySummary, targetCalories: number): CalendarLevel {
  if (day.mealCount !== null) {
    if (day.mealCount >= 3) return "full";
    return day.mealCount > 0 || day.calories > 0 ? "some" : "none";
  }
  const status = dayCompleteness(day.calories, targetCalories);
  return status === "complete" ? "full" : status === "partial" ? "some" : "none";
}

export function daysLogged(days: DaySummary[]) {
  return days.filter((day) => day.calories > 0 || (day.mealCount ?? 0) > 0).length;
}

/** Monday-first padding before the first day of a range, for the calendar grid. */
export function leadingBlanks(firstDate: string) {
  const [year, month, day] = firstDate.split("-").map(Number);
  return (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
}

export type WeightPoint = { date: string; lb: number };

export type WeightSummary = {
  points: WeightPoint[];
  latest: WeightPoint | null;
  first: WeightPoint | null;
  change: number;
  perWeek: number | null;
};

/** Weigh-ins inside the range, with the change and the weekly rate across them. */
export function weightSummary(all: WeightPoint[], today: string, days: number): WeightSummary {
  const start = addDays(today, -(days - 1));
  const points = all
    .filter((point) => point.date >= start && point.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  const first = points[0] ?? null;
  const latest = points[points.length - 1] ?? null;
  const change = first && latest ? latest.lb - first.lb : 0;
  const span = first && latest ? daysBetween(first.date, latest.date) : 0;
  return { points, latest, first, change, perWeek: span >= 7 ? (change / span) * 7 : null };
}

/** The mint verdict on weight, in the Settings unit. */
export function weightVerdict(summary: WeightSummary, unit: WeightUnit = "lb") {
  const { latest, change, perWeek, points } = summary;
  if (!latest) return "No weigh-ins in this range yet.";
  if (points.length === 1) return `One weigh-in so far, at ${formatWeight(latest.lb, unit)}.`;
  const amount = Math.abs(lbIn(unit, change));
  if (Math.abs(change) < 0.3) return `Holding steady at ${formatWeight(latest.lb, unit)}.`;
  const direction = change < 0 ? "Down" : "Up";
  const rate =
    perWeek !== null && Math.abs(perWeek) >= 0.05 ? `, about ${Math.abs(lbIn(unit, perWeek)).toFixed(1)} ${unit} a week` : "";
  return `${direction} ${amount.toFixed(1)} ${unit}${rate}.`;
}

/**
 * Lead decision G: in sample mode a weigh-in the user adds joins the sample
 * history instead of replacing it. Their own entry wins on its day.
 */
export function withSampleWeights(sample: WeightPoint[], real: WeightPoint[]): WeightPoint[] {
  const own = new Map(real.map((point) => [point.date, point]));
  return [...sample.filter((point) => !own.has(point.date)), ...real].sort((a, b) => a.date.localeCompare(b.date));
}

export function formatSigned(value: number, digits = 1) {
  const text = Math.abs(value).toFixed(digits);
  return value < 0 ? `−${text}` : value > 0 ? `+${text}` : text;
}

/**
 * Milestones stay counts, never streaks: the first weigh-in, the meal-count
 * threshold most recently reached, and how many days met the protein target.
 */
export function milestones(input: {
  days: DaySummary[];
  weights: WeightPoint[];
  proteinTarget: number;
}) {
  const firstWeight = [...input.weights].sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;
  const thresholds = [10, 25, 50, 100, 250, 500, 1000];
  let running = 0;
  let reached: { count: number; date: string } | null = null;
  for (const day of input.days) {
    const meals = day.mealCount ?? (day.calories > 0 ? 3 : 0);
    const before = running;
    running += meals;
    for (const threshold of thresholds) {
      if (before < threshold && running >= threshold) reached = { count: threshold, date: day.date };
    }
  }
  const proteinDays = input.days.filter(
    (day) => input.proteinTarget > 0 && day.protein >= input.proteinTarget * 0.95
  ).length;
  return {
    firstWeight,
    meals: reached,
    protein: { met: proteinDays, of: input.days.length },
  };
}

/** Points for a sparkline in a 140x36 box. */
export function sparkline(values: number[], width = 140, height = 36, pad = 3) {
  if (values.length === 0) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  return values.map((value, index) => ({
    x: values.length === 1 ? width / 2 : pad + (index / (values.length - 1)) * (width - pad * 2),
    y: max === min ? height / 2 : pad + (1 - (value - min) / span) * (height - pad * 2),
  }));
}

/**
 * Illustrative weigh-ins for sample mode only: about every third day, drifting
 * down to the sample user's 180.8 lb. Shown with a "Sample history" tag.
 */
export function sampleWeights(today: string, days: number, endLb = 180.8): WeightPoint[] {
  const points: WeightPoint[] = [];
  for (let back = days - 1; back >= 0; back -= 1) {
    if (back % 3 !== 0 && back !== days - 1) continue;
    const wobble = Math.sin(back * 1.7) * 0.15;
    points.push({ date: addDays(today, -back), lb: Math.round((endLb + back * 0.062 + wobble) * 10) / 10 });
  }
  if (points.length > 0) points[points.length - 1] = { date: today, lb: endLb };
  return points;
}

export type BodyPoint = { date: string; value: number };

/**
 * Illustrative water and mood for sample mode only, shown with the same
 * "Sample history" tag as the sample weigh-ins: six water days near 2 L and a
 * single mood check-in today.
 */
export function sampleBody(today: string) {
  const litres = [1.8, 2.1, 1.9, 2.2, 1.9, 2.0];
  const water = litres.map((value, index) => ({ date: addDays(today, -(litres.length - 1 - index) * 2), value }));
  return { water, mood: [{ date: today, value: 4 }] as BodyPoint[] };
}

export type ChartMetric = "calories" | "protein" | "carbs" | "fat";

/** The day's value for one chart metric, and how it reads against that metric's target. */
export function metricReadout(value: number, target: number, metric: ChartMetric) {
  const unit = metric === "calories" ? " kcal" : "g";
  const gap = Math.round(target - value);
  const text =
    gap > 0
      ? `${gap.toLocaleString("en-US")}${unit} under target`
      : gap < 0
        ? `${Math.abs(gap).toLocaleString("en-US")}${unit} over target`
        : "On target";
  return { gap, text };
}
