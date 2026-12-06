"use client";

import { usePreviewIdentity, useSessionOwner } from "@/components/auth/preview-identity";
import { todayIsoDate } from "@/lib/fuelwell-data";
import type { IntegrationDailySummary } from "@/lib/goal-context";
import { usePreviewOnboardingOverride } from "@/lib/preview-onboarding";
import { useGoalContextStore } from "@/lib/use-goal-context";
import { addDays } from "@/lib/nutrition-week";
import { SAMPLE_RECOVERY, bottlesFromMl, computeReadiness, type RecoveryInputs } from "@/lib/recovery";
import { useBodyLog } from "@/lib/use-body-log";
import { deviceScope } from "@/lib/use-device-state";
import { useRecoveryEntry } from "@/lib/use-recovery-log";

export type SorenessFrom = "today" | "yesterday" | null;
export type SleepFrom = "entered" | "wearable" | "sample" | null;

function wearableSleep(integration: IntegrationDailySummary | undefined) {
  const connected = integration?.status === "connected" || integration?.status === "preview_sample";
  return connected && typeof integration?.sleepHours === "number" ? Math.round(integration.sleepHours * 60) : undefined;
}

/**
 * Builds today's recovery inputs. Only the default sample user starts from the
 * sample check-in, and anything they enter replaces that field; a new
 * preview user and a signed-in user only ever see their own entries. Sleep
 * the user entered wins, then a connected (or preview sample) wearable's.
 * Soreness entered after a workout is saved on that day, so the next morning
 * reads yesterday's when today has none yet.
 */
export function mergeRecoveryInputs({
  sampleUser,
  today,
  yesterday,
  waterMl,
  integration,
}: {
  /** The default preview sample user; never a new preview user. */
  sampleUser: boolean;
  today: RecoveryInputs | null;
  yesterday: RecoveryInputs | null;
  waterMl: number | undefined;
  integration?: IntegrationDailySummary;
}): { inputs: RecoveryInputs; sorenessFrom: SorenessFrom; sleepFrom: SleepFrom; sample: boolean } {
  const ownSoreness = today?.soreness && Object.keys(today.soreness).length ? today.soreness : undefined;
  const carried = !ownSoreness && yesterday?.soreness && Object.keys(yesterday.soreness).length ? yesterday.soreness : undefined;
  const bottles = bottlesFromMl(waterMl);
  const watchSleep = wearableSleep(integration);
  const sleepFrom: SleepFrom =
    today?.sleepMinutes !== undefined ? "entered" : watchSleep !== undefined ? "wearable" : sampleUser ? "sample" : null;
  const sleepMinutes =
    sleepFrom === "entered" ? today?.sleepMinutes : sleepFrom === "wearable" ? watchSleep : sleepFrom === "sample" ? SAMPLE_RECOVERY.sleepMinutes : undefined;
  const sleepQuality = sleepFrom === "entered" ? today?.sleepQuality : sleepFrom === "sample" ? SAMPLE_RECOVERY.sleepQuality : undefined;
  if (sampleUser) {
    return {
      inputs: {
        sleepMinutes,
        sleepQuality,
        soreness: { ...SAMPLE_RECOVERY.soreness, ...(carried ?? {}), ...(ownSoreness ?? {}) },
        bottles: bottles ?? SAMPLE_RECOVERY.bottles,
      },
      sorenessFrom: ownSoreness ? "today" : carried ? "yesterday" : "today",
      sleepFrom,
      sample: true,
    };
  }
  return {
    inputs: { sleepMinutes, sleepQuality, soreness: ownSoreness ?? carried, bottles },
    sorenessFrom: ownSoreness ? "today" : carried ? "yesterday" : null,
    sleepFrom,
    sample: false,
  };
}

/** The line under every readiness score: it is an estimate, and from what. */
export function readinessBasis(inputs: RecoveryInputs, sleepFrom: SleepFrom, sample: boolean, wearableLabel: string | null) {
  const parts = [
    inputs.sleepMinutes !== undefined && (sleepFrom === "wearable" ? `sleep from ${wearableLabel ?? "your watch"}` : "sleep"),
    inputs.bottles !== undefined && "water",
    Object.keys(inputs.soreness ?? {}).length > 0 && "soreness",
  ].filter((part): part is string => Boolean(part));
  if (!parts.length) return null;
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0];
  return `Estimate from ${list}${sample ? " in the sample check-in" : ""}. Not a medical measure.`;
}

export function useReadiness() {
  const preview = usePreviewIdentity();
  const owner = useSessionOwner();
  const newPreviewUser = usePreviewOnboardingOverride() !== null;
  const { integrationSummary } = useGoalContextStore();
  const scope = deviceScope(preview, owner);
  const day = todayIsoDate();
  const today = useRecoveryEntry(scope, day);
  const yesterday = useRecoveryEntry(scope, addDays(day, -1));
  const { entries } = useBodyLog();
  const waterMl = entries.find((entry) => entry.date === day)?.waterMl;
  const merged = mergeRecoveryInputs({ sampleUser: preview && !newPreviewUser, today, yesterday, waterMl, integration: integrationSummary });
  const connected = integrationSummary?.status === "connected" || integrationSummary?.status === "preview_sample";
  const wearableLabel = connected ? integrationSummary?.sourceLabel ?? "Wearable" : null;
  return {
    ...merged,
    readiness: computeReadiness(merged.inputs),
    scope,
    day,
    waterMl,
    today,
    connected,
    wearableLabel,
    basisLine: readinessBasis(merged.inputs, merged.sleepFrom, merged.sample, wearableLabel),
  };
}
