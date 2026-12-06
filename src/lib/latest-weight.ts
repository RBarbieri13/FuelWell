"use client";

import { usePreviewIdentity } from "@/components/auth/preview-identity";
import { useUnits } from "@/components/settings/use-units";
import type { BodyLogEntry } from "@/lib/coach/types";
import { todayIsoDate } from "@/lib/fuelwell-data";
import { usePreviewOnboardingOverride } from "@/lib/preview-onboarding";
import { isNewPreviewUser, usePreviewKind } from "@/lib/preview-user-kind";
import {
  LB_PER_KG,
  formatWeight,
  sampleWeights,
  weightUnitFor,
  withSampleWeights,
  type WeightPoint,
  type WeightUnit,
} from "@/lib/progress-view";
import { useBodyLog } from "@/lib/use-body-log";

export type WeightOrigin = "weigh-in" | "sample" | "setup";

export type LatestWeight = {
  lb: number;
  /** One decimal, the figure every screen shows and every estimate uses. */
  kg: number;
  /** Null for a setup answer, which has no weigh-in date. */
  date: string | null;
  origin: WeightOrigin;
};

export function weighInPoints(entries: readonly BodyLogEntry[]): WeightPoint[] {
  return entries
    .filter((entry) => typeof entry.weightKg === "number" && Number.isFinite(entry.weightKg) && entry.weightKg > 0)
    .map((entry) => ({ date: entry.date, lb: Math.round((entry.weightKg as number) * LB_PER_KG * 10) / 10 }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function roundKg(lb: number) {
  return Math.round((lb / LB_PER_KG) * 10) / 10;
}

/**
 * The one weight (DECISIONS, cohesion audit): the latest weigh-in; for the
 * default sample user the labelled sample series stands in on days without
 * one; before any weigh-in, the weight given in setup. Null when none of them
 * exists, so nothing shows or estimates with a made-up figure.
 */
export function latestWeight(input: {
  weighIns: readonly WeightPoint[];
  sampleSeries?: readonly WeightPoint[] | null;
  setupLb?: number | null;
}): LatestWeight | null {
  const own = [...input.weighIns];
  const series = input.sampleSeries ? withSampleWeights([...input.sampleSeries], own) : own;
  const last = series.at(-1);
  if (last) {
    const sample = Boolean(input.sampleSeries) && !own.some((point) => point.date === last.date);
    return { lb: last.lb, kg: roundKg(last.lb), date: last.date, origin: sample ? "sample" : "weigh-in" };
  }
  const setup = Number(input.setupLb);
  if (Number.isFinite(setup) && setup > 0) return { lb: setup, kg: roundKg(setup), date: null, origin: "setup" };
  return null;
}

/** "82.0 kg" or "180.8 lb", in the member's unit from Settings. */
export function formatLatestWeight(weight: LatestWeight, unit: WeightUnit) {
  return formatWeight(weight.lb, unit);
}

/**
 * The labelled sample weigh-ins, for the default sample user only. A component passes the
 * kind from usePreviewKind, so hydration reads the same kind the server rendered.
 */
export function previewSampleWeightSeries(today: string, newUser = isNewPreviewUser()): WeightPoint[] | null {
  return newUser ? null : sampleWeights(today, 90);
}

/**
 * Latest weight for whoever is using the app. `accountWeightKg` is the signed-in
 * member's stored setup answer (profile `weight_kg`); preview ignores it.
 */
export function useLatestWeight(accountWeightKg?: number | null) {
  const preview = usePreviewIdentity();
  const kind = usePreviewKind();
  const newUser = kind === "new-user";
  const override = usePreviewOnboardingOverride();
  const { entries } = useBodyLog();
  const { units } = useUnits();
  const unit = weightUnitFor(units);
  const setupLb = preview
    ? newUser ? Number(override?.data?.weightLb) || null : null
    : accountWeightKg ? accountWeightKg * LB_PER_KG : null;
  const weight = latestWeight({
    weighIns: weighInPoints(entries),
    sampleSeries: preview && kind === "sample" ? previewSampleWeightSeries(todayIsoDate(), false) : null,
    setupLb,
  });
  return { weight, unit, text: weight ? formatLatestWeight(weight, unit) : null };
}
