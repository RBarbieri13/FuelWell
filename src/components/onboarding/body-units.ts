import type { UnitSystem } from "@/components/settings/use-units";

// Setup stores height in inches and weight in pounds. In metric the stored
// value is the exact conversion of what is shown, so it can be fractional;
// every step then moves the shown figure and a round trip never drifts.
const CM_PER_INCH = 2.54;
const KG_PER_POUND = 0.45359237;

export const HEIGHT_STEP = { metric: 1, imperial: 1 } as const;
export const WEIGHT_STEP = { metric: 0.5, imperial: 1 } as const;

/** Where the first − or + press starts when nothing is entered yet. */
export const BODY_START = { heightCm: 170, heightIn: 67, weightKg: 70, weightLb: 155 } as const;

const round1 = (value: number) => Math.round(value * 10) / 10;

export function heightCmFromInches(inches: number) {
  return Math.round(inches * CM_PER_INCH);
}

export function inchesFromCm(cm: number) {
  return cm / CM_PER_INCH;
}

export function weightKgFromPounds(pounds: number) {
  return round1(pounds * KG_PER_POUND);
}

export function poundsFromKg(kg: number) {
  return kg / KG_PER_POUND;
}

export function heightParts(inches: number) {
  const whole = Math.max(0, Math.round(inches));
  return { feet: Math.floor(whole / 12), inches: whole % 12 };
}

export function formatHeight(inches: number | "", units: UnitSystem) {
  if (inches === "") return "";
  if (units === "metric") return `${heightCmFromInches(inches)} cm`;
  const parts = heightParts(inches);
  return `${parts.feet} ft ${parts.inches} in`;
}

export function formatWeight(pounds: number | "", units: UnitSystem) {
  if (pounds === "") return "";
  if (units === "metric") return `${weightKgFromPounds(pounds).toLocaleString("en-US")} kg`;
  return `${Math.round(pounds)} lb`;
}

/** The stored inches after one − (direction -1) or + (direction 1) press. */
export function stepHeight(inches: number | "", units: UnitSystem, direction: 1 | -1) {
  if (units === "metric") {
    const cm = inches === "" ? BODY_START.heightCm : heightCmFromInches(inches) + direction * HEIGHT_STEP.metric;
    return inchesFromCm(cm);
  }
  return inches === "" ? BODY_START.heightIn : Math.round(inches) + direction * HEIGHT_STEP.imperial;
}

/** The stored pounds after one − or + press. */
export function stepWeight(pounds: number | "", units: UnitSystem, direction: 1 | -1) {
  if (units === "metric") {
    const kg = pounds === "" ? BODY_START.weightKg : round1(weightKgFromPounds(pounds) + direction * WEIGHT_STEP.metric);
    return poundsFromKg(kg);
  }
  return pounds === "" ? BODY_START.weightLb : Math.round(pounds) + direction * WEIGHT_STEP.imperial;
}
