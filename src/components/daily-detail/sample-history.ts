/**
 * Deterministic sample history for the Daily Review energy ledger. Not logged
 * data: only the preview sample user may see it.
 */

export type SegmentTone = "protein" | "carbs" | "fat" | "bmr" | "steps" | "training" | "mobility";

export type Segment = {
  label: string;
  calories: number;
  tone: SegmentTone;
  detail: string;
};

export type BalanceDay = {
  id: string;
  label: string;
  dateLabel: string;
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

export function buildSampleHistory(today: BalanceDay): BalanceDay[] {
  const weekday = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const generated = Array.from({ length: 29 }, (_, index) => {
    const dayNumber = index + 1;
    const protein = 112 + ((index * 7) % 42);
    const carbs = 158 + ((index * 19) % 92);
    const fat = 42 + ((index * 5) % 31);
    const training = index % 3 === 0 ? 360 : index % 4 === 0 ? 260 : 0;
    const mobility = index % 5 === 0 ? 65 : 30;
    const steps = 225 + ((index * 23) % 155);

    return {
      id: `history-${dayNumber}`,
      label: weekday[index % weekday.length],
      dateLabel: `Day ${dayNumber}`,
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

export function buildChartDays(today: BalanceDay, includeSamples: boolean): BalanceDay[] {
  return includeSamples ? buildSampleHistory(today) : [today];
}
