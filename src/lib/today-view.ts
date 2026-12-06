import { formatMealType, remaining, type MacroTargets, type MacroTotals, type MealType } from "@/lib/fuelwell-data";
import { daysBetween, weekOf, weekdayShort } from "@/lib/nutrition-week";

const LONG_WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const LONG_MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function parts(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return { year, month, day, weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay() };
}

/** "Saturday 5 December", or "Saturday 5 Dec" when space is short. */
export function longDateLabel(date: string, short = false) {
  const { month, day, weekday } = parts(date);
  return `${LONG_WEEKDAYS[weekday]} ${day} ${short ? SHORT_MONTHS[month - 1] : LONG_MONTHS[month - 1]}`;
}

/** "Thu 3 Dec". */
export function shortDateLabel(date: string) {
  const { month, day } = parts(date);
  return `${weekdayShort(date)} ${day} ${SHORT_MONTHS[month - 1]}`;
}

/** "Nov 6". */
export function monthDayLabel(date: string) {
  const { month, day } = parts(date);
  return `${SHORT_MONTHS[month - 1]} ${day}`;
}

/**
 * The name the greeting uses. A display name can be a full name, one word or
 * an email prefix like "alex.smith_92"; the greeting wants "Alex".
 */
export function firstName(displayName: string | null | undefined) {
  const raw = (displayName ?? "").trim();
  if (!raw) return "there";
  const local = raw.includes("@") ? raw.split("@")[0] : raw;
  const word = local.split(/[\s._\-+]+/).find((piece) => /\p{L}/u.test(piece)) ?? local;
  const letters = word.replace(/[^\p{L}'’]/gu, "");
  if (!letters) return "there";
  return letters.charAt(0).toUpperCase() + letters.slice(1);
}

export function greetingFor(hour: number) {
  if (hour < 5) return "Good evening";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export type NextStep = {
  slot: MealType;
  slotLabel: string;
  eyebrow: string;
  statement: string;
};

/**
 * The one sentence under the day picture. Fixed rules on the slot Quick log
 * offers next (so Today, Quick log and Log agree) and what is left.
 */
export function nextStep(input: {
  slot: MealType;
  totals: MacroTotals;
  targets: MacroTargets;
  caloriesLeft: number;
  proteinLeft: number;
  mealCount: number;
}): NextStep {
  const label = formatMealType(input.slot);
  const lower = label.toLowerCase();
  const eyebrow = `Next · ${label}`;
  const over = Math.round(input.totals.calories - input.targets.calories);
  if (over > 0) {
    return {
      slot: input.slot,
      slotLabel: label,
      eyebrow,
      statement: `You are ${over.toLocaleString("en-US")} kcal past target, so keep ${lower} light and protein-forward.`,
    };
  }
  if (input.mealCount === 0) {
    return {
      slot: input.slot,
      slotLabel: label,
      eyebrow,
      statement: `Start with ${lower}. ${input.caloriesLeft.toLocaleString("en-US")} kcal and ${input.proteinLeft}g of protein are open today.`,
    };
  }
  if (input.proteinLeft >= 15) {
    const open = input.slot === "snack" ? "A snack still fits" : `${label} is still open`;
    return {
      slot: input.slot,
      slotLabel: label,
      eyebrow,
      statement: `${open}, with ${input.proteinLeft}g of protein left to place.`,
    };
  }
  return {
    slot: input.slot,
    slotLabel: label,
    eyebrow,
    statement: `Protein is covered. ${label} has ${input.caloriesLeft.toLocaleString("en-US")} kcal of room.`,
  };
}

export type WeekRingDay = {
  date: string;
  weekday: string;
  dayOfMonth: number;
  isToday: boolean;
  isFuture: boolean;
  calories: number;
  /** 0 to 1 of the calorie target, capped. */
  progress: number;
  /** Meal count, unknown for a sample day (sample history keeps totals only). */
  mealCount: number | null;
  sample: boolean;
};

export type PastDayTotals = { calories: number; mealCount: number | null; sample: boolean };

/** Monday to Sunday around today with a calorie ring per day. */
export function buildWeekRings(input: {
  today: string;
  todayCalories: number;
  todayMealCount: number;
  targetCalories: number;
  pastDay: (date: string, daysAgo: number) => PastDayTotals;
}): WeekRingDay[] {
  return weekOf(input.today).map((date) => {
    const back = daysBetween(date, input.today);
    const isToday = back === 0;
    const isFuture = back < 0;
    const past = !isToday && !isFuture ? input.pastDay(date, back) : null;
    const calories = isToday ? input.todayCalories : past?.calories ?? 0;
    return {
      date,
      weekday: weekdayShort(date),
      dayOfMonth: parts(date).day,
      isToday,
      isFuture,
      calories,
      progress: input.targetCalories > 0 ? Math.min(Math.max(calories / input.targetCalories, 0), 1) : 0,
      mealCount: isToday ? input.todayMealCount : past?.mealCount ?? null,
      sample: past?.sample ?? false,
    };
  });
}

/** What is left to show in the hero: the plan's remaining macros. */
export function leftFor(totals: MacroTotals, targets: MacroTargets) {
  return {
    calories: remaining(totals.calories, targets.calories),
    protein: remaining(totals.protein, targets.protein),
    carbs: remaining(totals.carbs, targets.carbs),
    fat: remaining(totals.fat, targets.fat),
  };
}
