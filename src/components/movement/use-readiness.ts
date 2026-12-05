"use client";

import { usePreviewIdentity, useSessionOwner } from "@/components/auth/preview-identity";
import { todayIsoDate } from "@/lib/fuelwell-data";
import { addDays } from "@/lib/nutrition-week";
import { SAMPLE_RECOVERY, bottlesFromMl, computeReadiness, type RecoveryInputs } from "@/lib/recovery";
import { useBodyLog } from "@/lib/use-body-log";
import { deviceScope } from "@/lib/use-device-state";
import { useRecoveryEntry } from "@/lib/use-recovery-log";

export type SorenessFrom = "today" | "yesterday" | null;

/**
 * Builds today's recovery inputs. The sample preview user starts from the
 * sample check-in and anything they enter replaces that field; a signed-in
 * user only ever sees their own entries. Soreness entered after a workout
 * is saved on that day, so the next morning reads yesterday's when today
 * has none yet.
 */
export function mergeRecoveryInputs({
  preview,
  today,
  yesterday,
  waterMl,
}: {
  preview: boolean;
  today: RecoveryInputs | null;
  yesterday: RecoveryInputs | null;
  waterMl: number | undefined;
}): { inputs: RecoveryInputs; sorenessFrom: SorenessFrom; sample: boolean } {
  const ownSoreness = today?.soreness && Object.keys(today.soreness).length ? today.soreness : undefined;
  const carried = !ownSoreness && yesterday?.soreness && Object.keys(yesterday.soreness).length ? yesterday.soreness : undefined;
  const bottles = bottlesFromMl(waterMl);
  if (preview) {
    return {
      inputs: {
        sleepMinutes: today?.sleepMinutes ?? SAMPLE_RECOVERY.sleepMinutes,
        sleepQuality: today?.sleepQuality ?? (today?.sleepMinutes === undefined ? SAMPLE_RECOVERY.sleepQuality : undefined),
        soreness: { ...SAMPLE_RECOVERY.soreness, ...(carried ?? {}), ...(ownSoreness ?? {}) },
        bottles: bottles ?? SAMPLE_RECOVERY.bottles,
      },
      sorenessFrom: ownSoreness ? "today" : carried ? "yesterday" : "today",
      sample: true,
    };
  }
  return {
    inputs: {
      sleepMinutes: today?.sleepMinutes,
      sleepQuality: today?.sleepQuality,
      soreness: ownSoreness ?? carried,
      bottles,
    },
    sorenessFrom: ownSoreness ? "today" : carried ? "yesterday" : null,
    sample: false,
  };
}

export function useReadiness() {
  const preview = usePreviewIdentity();
  const owner = useSessionOwner();
  const scope = deviceScope(preview, owner);
  const day = todayIsoDate();
  const today = useRecoveryEntry(scope, day);
  const yesterday = useRecoveryEntry(scope, addDays(day, -1));
  const { entries } = useBodyLog();
  const waterMl = entries.find((entry) => entry.date === day)?.waterMl;
  const merged = mergeRecoveryInputs({ preview, today, yesterday, waterMl });
  return { ...merged, readiness: computeReadiness(merged.inputs), scope, day, waterMl, today };
}
