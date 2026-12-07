/**
 * Recovery inputs and the readiness estimate (WKT-04, WKT-07, WKT-12, fault 8).
 * Sleep and soreness are entered by the user; water comes from the body log.
 */

export type SorenessArea = "upper" | "core" | "legs" | "joints";
export const SORENESS_AREAS: SorenessArea[] = ["legs", "core", "upper", "joints"];
export const AREA_LABEL: Record<SorenessArea, string> = { upper: "Upper", core: "Core", legs: "Legs", joints: "Joints" };

export type SleepQuality = "poor" | "ok" | "good";
export const SLEEP_QUALITY_LABEL: Record<SleepQuality, string> = { poor: "Poor", ok: "Okay", good: "Good" };

export type RecoveryEntry = {
  sleepMinutes?: number;
  sleepQuality?: SleepQuality;
  soreness?: Partial<Record<SorenessArea, number>>;
};

/** The finish sheet's four words on the 0-10 scale Recovery shows. */
export const SORENESS_LEVELS = [
  { label: "None", value: 0 },
  { label: "Mild", value: 3 },
  { label: "Sore", value: 6 },
  { label: "Very", value: 9 },
] as const;

export function sorenessWord(value: number) {
  if (value <= 1) return "none";
  if (value <= 4) return "mild";
  if (value <= 7) return "sore";
  return "very sore";
}

export const BOTTLE_ML = 500;
export const BOTTLE_TARGET = 3;

export function bottlesFromMl(waterMl: number | undefined) {
  return waterMl === undefined ? undefined : Math.floor(waterMl / BOTTLE_ML);
}

/** Shown to the sample preview user only, and labelled Sample there. */
export const SAMPLE_RECOVERY: Required<RecoveryEntry> & { bottles: number } = {
  sleepMinutes: 7 * 60 + 10,
  sleepQuality: "good",
  soreness: { legs: 6, core: 3, upper: 2, joints: 1 },
  bottles: 2,
};

export type RecoveryInputs = RecoveryEntry & { bottles?: number };

export type ReadinessReason = {
  id: "sleep" | "hydration" | "soreness";
  /** Takes points off today's readiness. */
  holdsBack: boolean;
};

export type Readiness = {
  score: number;
  verdict: string;
  statement: string;
  sorest: { area: SorenessArea; value: number } | null;
  reasons: ReadinessReason[];
  inputs: number;
};

export function formatSleep(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

export function sorestArea(soreness: RecoveryEntry["soreness"]) {
  let best: { area: SorenessArea; value: number } | null = null;
  for (const area of SORENESS_AREAS) {
    const value = soreness?.[area];
    if (value === undefined) continue;
    if (!best || value > best.value) best = { area, value };
  }
  return best;
}

/**
 * A plain points-off estimate from what was entered, not a measured score:
 * start at 100, take off for short or poor sleep, missing water and the
 * sorest area. Null until at least one input exists, so no one is shown a
 * score built from nothing.
 */
export function computeReadiness(inputs: RecoveryInputs): Readiness | null {
  const hasSleep = inputs.sleepMinutes !== undefined;
  const hasWater = inputs.bottles !== undefined;
  const sorest = sorestArea(inputs.soreness);
  const count = Number(hasSleep) + Number(hasWater) + Number(sorest !== null);
  if (count === 0) return null;

  let sleepOff = 0;
  if (hasSleep) {
    const minutes = inputs.sleepMinutes!;
    sleepOff += minutes < 360 ? 20 : minutes < 420 ? 10 : 0;
    sleepOff += inputs.sleepQuality === "poor" ? 10 : inputs.sleepQuality === "ok" ? 4 : 0;
  }
  const waterOff = hasWater ? Math.max(0, BOTTLE_TARGET - inputs.bottles!) * 4 : 0;
  const sorenessOff = sorest ? sorest.value * 4 : 0;
  const score = Math.max(0, Math.min(100, 100 - sleepOff - waterOff - sorenessOff));

  const verdict = score >= 80 ? "Ready to train" : score >= 60 ? "Train, but cap intensity" : "Take it easy today";
  const sore = sorest && sorest.value >= 5 ? sorest : null;
  const statement = sore
    ? `${AREA_LABEL[sore.area]} ${sore.area === "joints" ? "are" : sore.area === "legs" ? "are" : "is"} still sore. ${
        sore.area === "legs" ? "Strength technique or Zone 2 fits today." : "Easy cardio or mobility fits today."
      }`
    : sleepOff >= 10
      ? "Sleep ran short. Keep today's session steady."
      : waterOff >= 8
        ? "Water is behind. Drink before you train."
        : score >= 80
          ? "Nothing is holding you back today."
          : "A steady session fits today.";

  return {
    score,
    verdict,
    statement,
    sorest,
    reasons: [
      { id: "sleep", holdsBack: sleepOff > 0 },
      { id: "hydration", holdsBack: waterOff > 0 },
      { id: "soreness", holdsBack: sorenessOff >= 20 },
    ],
    inputs: count,
  };
}

/** Body map regions each entered area colours. Joints have no region; they show as a figure only. */
export const AREA_GROUPS: Record<Exclude<SorenessArea, "joints">, string[]> = {
  upper: ["chest", "shoulders", "arms", "back"],
  core: ["core"],
  legs: ["quads", "glutes", "hamstrings", "calves"],
};
