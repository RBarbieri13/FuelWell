/**
 * Deterministic sample history for the Daily Review energy ledger. Not logged
 * data: only the preview sample user may see it.
 */

import { formatShortDate, formatWeekday } from "@/lib/calendar-day";

export type SegmentTone = "protein" | "carbs" | "fat" | "bmr" | "steps" | "training" | "mobility";

export type Segment = {
  label: string;
  calories: number;
  tone: SegmentTone;
  detail: string;
  /** Planned activity: drawn as an outline and left out of every total until it is done. */
  planned?: boolean;
};

export type BalanceDay = {
  id: string;
  label: string;
  dateLabel: string;
  /** YYYY-MM-DD when known, so a day can link to that day's nutrition. */
  date?: string;
  intake: Segment[];
  output: Segment[];
  note: string;
};

export function macroSegmentsForTotals({
  protein,
  carbs,
  fat,
}: {
  protein: number;
  carbs: number;
  fat: number;
}): Segment[] {
  return [
    {
      label: "Protein",
      calories: Math.round(protein * 4),
      tone: "protein",
      detail: `${protein}g protein`,
    },
    {
      label: "Carbs",
      calories: Math.round(carbs * 4),
      tone: "carbs",
      detail: `${carbs}g carbs`,
    },
    {
      label: "Fat",
      calories: Math.round(fat * 9),
      tone: "fat",
      detail: `${fat}g fat`,
    },
  ];
}

const SAMPLE_HISTORY_LENGTH = 29;

// Set against the sample user's 175 g protein target: about half the days reach it,
// as Progress's "Protein target met" counts. Grams moved from carbs keep each day's kcal.
function sampleMacros(index: number) {
  return {
    protein: 152 + ((index * 7) % 42),
    carbs: 118 + ((index * 19) % 92),
    fat: 42 + ((index * 5) % 31),
  };
}

/**
 * Totals the sample user "ate" a given number of days ago, the same numbers
 * the energy ledger draws for that day. Null outside the sample window.
 */
export function sampleHistoryTotals(daysAgo: number) {
  if (daysAgo < 1 || daysAgo > SAMPLE_HISTORY_LENGTH) return null;
  const macros = sampleMacros(SAMPLE_HISTORY_LENGTH - daysAgo);
  return {
    ...macros,
    calories: macros.protein * 4 + macros.carbs * 4 + macros.fat * 9,
  };
}

/**
 * With `todayDate` (YYYY-MM-DD) each sample day is labelled with its real
 * weekday and date counted back from today; without it the old index labels stay.
 */
export function buildSampleHistory(today: BalanceDay, todayDate?: string): BalanceDay[] {
  const weekday = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const todayMs = todayDate ? Date.parse(`${todayDate}T00:00:00Z`) : Number.NaN;
  const generated = Array.from({ length: SAMPLE_HISTORY_LENGTH }, (_, index) => {
    const dayNumber = index + 1;
    const { protein, carbs, fat } = sampleMacros(index);
    const real = Number.isNaN(todayMs)
      ? null
      : new Date(todayMs - (SAMPLE_HISTORY_LENGTH - index) * 86_400_000);
    const training = index % 3 === 0 ? 360 : index % 4 === 0 ? 260 : 0;
    const mobility = index % 5 === 0 ? 65 : 30;
    const steps = 225 + ((index * 23) % 155);

    return {
      id: `history-${dayNumber}`,
      label: real ? formatWeekday(real.toISOString().slice(0, 10), "short") : weekday[index % weekday.length],
      dateLabel: real ? formatShortDate(real.toISOString().slice(0, 10)) : `Day ${dayNumber}`,
      ...(real ? { date: real.toISOString().slice(0, 10) } : {}),
      intake: macroSegmentsForTotals({ protein, carbs, fat }),
      output: [
        {
          label: "Base burn",
          calories: 1710,
          tone: "bmr" as const,
          detail: "Resting metabolic estimate",
        },
        {
          label: "Steps",
          calories: steps,
          tone: "steps" as const,
          detail: `${Math.round(steps * 28)} estimated steps`,
        },
        {
          label: "Training",
          calories: training,
          tone: "training" as const,
          detail: training ? "Structured workout" : "No workout logged",
        },
        {
          label: "Mobility",
          calories: mobility,
          tone: "mobility" as const,
          detail: "Mobility and light movement",
        },
      ].filter((segment) => segment.calories > 0),
      note:
        training > 0
          ? "Training day with higher output."
          : "Lower-output day; nutrition flexibility matters more.",
    };
  });

  return [...generated, today];
}

export function buildChartDays(today: BalanceDay, includeSamples: boolean, todayDate?: string): BalanceDay[] {
  return includeSamples ? buildSampleHistory(today, todayDate) : [today];
}
