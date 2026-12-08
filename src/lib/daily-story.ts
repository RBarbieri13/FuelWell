import {
  formatMealType,
  remaining,
  sumMealItems,
  sumMeals,
  type MacroTargets,
  type MealRecord,
  type MealType,
} from "@/lib/fuelwell-data";
import { MAIN_MEALS, openSlotsFrom, slotProteinTarget } from "@/lib/nutrition-day";

/** Resting burn the energy ledger draws under every day's output bar. */
export const BASE_BURN_KCAL = 1710;

export type DayEnergy = {
  eaten: number;
  /** Activity that happened. Planned sessions are not in it. */
  activityDone: number;
  activityPlanned: number;
  baseBurn: number;
};

/** Food after activity: eaten minus activity done. Base burn is not in it. */
export function foodAfterActivity({ eaten, activityDone }: DayEnergy) {
  return Math.max(0, eaten - activityDone);
}

/** Day balance: eaten minus everything burned so far, base burn included. Planned work is left out. */
export function dayBalance({ eaten, activityDone, baseBurn }: DayEnergy) {
  return eaten - (baseBurn + activityDone);
}

export type ActivityLine = { title: string; calories: number };

export type StoryAction = { label: string; href: string; icon: "ideas" | "plan" | "log" };

export type DailyStory = {
  state: "empty" | "open" | "closed";
  verdict: string;
  wentWell: { text: string; detail?: string }[];
  fix: string | null;
  next: { eyebrow: string; statement: string; action: StoryAction };
};

const WORDS = ["No", "One", "Two", "Three", "Four"];

function joinWords(words: string[]) {
  if (words.length <= 1) return words.join("");
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

function capitalise(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * The day read as a short story: a verdict, what went well, the one thing to
 * fix and the next move. Rules only, over totals the page already has; no
 * medical advice and nothing that is not in the log.
 *
 * The day counts as closed once dinner is logged, and the next move turns to
 * tomorrow's first meal.
 */
export function buildDailyStory({
  meals,
  targets,
  nextSlot,
  activityDone,
  activityPlanned,
  activityKnown,
}: {
  meals: MealRecord[];
  targets: MacroTargets;
  nextSlot: MealType;
  activityDone: ActivityLine[];
  activityPlanned: ActivityLine[];
  activityKnown: boolean;
}): DailyStory {
  const totals = sumMeals(meals);
  const loggedMain = MAIN_MEALS.filter((slot) => meals.some((meal) => meal.mealType === slot));
  const proteinShort = remaining(totals.protein, targets.protein);
  const over = Math.round(totals.calories - targets.calories);

  if (meals.length === 0) {
    const slot = formatMealType(nextSlot).toLowerCase();
    return {
      state: "empty",
      verdict: "No food is logged yet, so today's story has not started.",
      wentWell: [],
      fix: null,
      next: {
        eyebrow: "First move",
        statement: `Log ${slot} and the review fills in.`,
        action: { label: `Log ${slot}`, href: `/app/log?meal=${nextSlot}`, icon: "log" },
      },
    };
  }

  const closed = loggedMain.includes("dinner");
  const mealWords = loggedMain.map((slot) => formatMealType(slot).toLowerCase());
  const proteinWatch = proteinShort >= targets.protein * 0.2;

  let verdict: string;
  if (closed) {
    const count = WORDS[loggedMain.length] ?? String(loggedMain.length);
    const lead = `${count} meal${loggedMain.length === 1 ? "" : "s"} in`;
    verdict = over > 0
      ? `${lead}, and the day ended ${over.toLocaleString("en-US")} kcal over target.`
      : proteinShort >= 10
        ? `${lead}, and protein ended ${proteinShort}g short of target.`
        : `${lead}, and the day landed on target.`;
  } else {
    const lead = mealWords.length > 0
      ? `${capitalise(joinWords(mealWords))} ${mealWords.length === 1 ? "is" : "are"} in`
      : "A snack is in";
    verdict = over > 0
      ? `${lead}, and calories are already past target.`
      : proteinWatch
        ? `${lead}, and protein is the one to watch.`
        : `${lead}, and the day is on pace.`;
  }

  const wentWell: DailyStory["wentWell"] = [];
  const mainMeals = meals.filter((meal) => MAIN_MEALS.includes(meal.mealType));
  const strong = mainMeals.filter((meal) => sumMealItems(meal.items).protein >= 30);
  if (mainMeals.length > 0) {
    const allStrong = strong.length === mainMeals.length;
    const names = capitalise(joinWords(mealWords));
    if (loggedMain.length === 3) {
      wentWell.push({ text: allStrong ? "All three meals logged, each above 30g protein." : "All three meals logged." });
    } else if (allStrong) {
      wentWell.push({
        text: loggedMain.length === 1
          ? `${names} logged, above 30g protein.`
          : `${names} logged, both above 30g protein.`,
      });
    } else {
      wentWell.push({ text: `${names} logged.` });
    }
  }
  if (activityKnown && activityDone.length > 0) {
    const [first, ...rest] = activityDone;
    const calories = activityDone.reduce((sum, line) => sum + line.calories, 0);
    const title = rest.length > 0 ? `${activityDone.length} sessions` : first.title;
    wentWell.push({
      text: `${title} counted, ${calories.toLocaleString("en-US")} kcal.`,
      detail: activityPlanned.length > 0
        ? `${capitalise(joinWords(activityPlanned.map((line) => line.title.toLowerCase())))} ${activityPlanned.length === 1 ? "is" : "are"} still planned`
        : undefined,
    });
  }

  let fix: string | null = null;
  if (over > 0) {
    fix = `Calories are ${over.toLocaleString("en-US")} kcal past target.`;
  } else if (proteinShort >= 10) {
    if (closed) {
      const lightest = [...mainMeals].sort(
        (a, b) => sumMealItems(a.items).protein - sumMealItems(b.items).protein
      )[0];
      fix = `Protein closed ${proteinShort}g short, mostly from a light ${lightest.mealType}.`;
    } else {
      const open = openSlotsFrom(nextSlot, meals);
      const words = open.map((slot) => (slot === "snack" ? "a snack" : formatMealType(slot).toLowerCase()));
      fix = `Protein is ${proteinShort}g short with ${joinWords(words)} still open.`;
    }
  }

  if (closed) {
    const breakfastAim = Math.max(20, Math.round((targets.protein * 0.23) / 5) * 5);
    return {
      state: "closed",
      verdict,
      wentWell,
      fix,
      next: {
        eyebrow: "Tomorrow's first move",
        statement: `Start with a breakfast near ${breakfastAim}g protein.`,
        action: { label: "Plan tomorrow", href: "/app/meal-plan", icon: "plan" },
      },
    };
  }

  const open = openSlotsFrom(nextSlot, meals);
  const slot = open[0] ?? "snack";
  const aim = slotProteinTarget(proteinShort, open.length);
  const slotWord = formatMealType(slot).toLowerCase();
  return {
    state: "open",
    verdict,
    wentWell,
    fix,
    next: {
      eyebrow: slot === "dinner" ? "Next move · Tonight" : "Next move",
      statement: aim > 0
        ? `Log a ${slotWord} with about ${aim}g protein.`
        : `Log a ${slotWord} that fits the ${remaining(totals.calories, targets.calories).toLocaleString("en-US")} kcal left.`,
      action: { label: `See ${slotWord} ideas`, href: "/app/nutrition#closes-the-gap", icon: "ideas" },
    },
  };
}
