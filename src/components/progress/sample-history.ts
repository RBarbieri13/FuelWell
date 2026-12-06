import { sampleHistoryTotals } from "@/components/daily-detail/sample-history";
import { addDays, weekdayShort } from "@/lib/nutrition-week";

/**
 * Deterministic, clearly-fabricated sample history for the progress chart.
 *
 * This is NOT real logged data. It exists so the chart has something to draw
 * before a user has built up a history. Every generated day is marked
 * `source: "sample"` so the UI can label it honestly. The last 29 days use the
 * same sample totals as Nutrition and Daily review, so a sample day reads the
 * same number on every screen; older days get a small deterministic wobble.
 */

/** One day of macros for a chart or Coach progress card. */
export interface MacroDay {
  /** ISO date, e.g. "2026-06-04" */
  date: string;
  /** Short axis label, e.g. "Thu" or "6/4" */
  label: string;
  protein: number;
  carbs: number;
  fat: number;
  /** Logged calories for the day; macros times 4/4/9 drift from it. */
  calories?: number;
  source: "logged" | "sample";
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const BASE = { protein: 138, carbs: 215, fat: 68 };

function wobble(seed: number, spread: number) {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return (x - Math.floor(x) - 0.5) * 2 * spread;
}

/** Today on this device as YYYY-MM-DD, from local date parts (toISOString shifts the day east of UTC). */
export function localIsoDate(now = new Date()) {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * Fault 11: the chart labelled the last bar "Sun" whatever the day. Labels now
 * come from each bar's real date, and the last bar is always "Today".
 */
export function chartDayLabel(date: string, today: string, windowDays: number) {
  if (date === today) return "Today";
  if (windowDays <= 7) return weekdayShort(date);
  const [, month, day] = date.split("-").map(Number);
  return `${MONTHS[month - 1]} ${day}`;
}

/** Sample macros for a day `daysAgo` before today. */
export function sampleDayTotals(daysAgo: number) {
  const shared = sampleHistoryTotals(daysAgo);
  if (shared) return shared;
  const seed = daysAgo + 1;
  const protein = Math.round(BASE.protein + wobble(seed, 26));
  const carbs = Math.round(BASE.carbs + wobble(seed * 1.7, 42));
  const fat = Math.round(BASE.fat + wobble(seed * 2.3, 14));
  return { protein, carbs, fat, calories: protein * 4 + carbs * 4 + fat * 9 };
}

export function buildSampleHistory(windowDays: number, today = localIsoDate()): MacroDay[] {
  const days: MacroDay[] = [];
  for (let back = windowDays - 1; back >= 0; back -= 1) {
    const date = addDays(today, -back);
    const totals = sampleDayTotals(back);
    days.push({
      date,
      label: chartDayLabel(date, today, windowDays),
      protein: totals.protein,
      carbs: totals.carbs,
      fat: totals.fat,
      calories: totals.calories,
      source: "sample",
    });
  }
  return days;
}
