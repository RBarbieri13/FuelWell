"use client";

import { useMemo } from "react";
import { Activity, Bike, Dumbbell, Footprints, HeartPulse, type LucideIcon } from "lucide-react";
import { usePreviewIdentity, useSessionOwner } from "@/components/auth/preview-identity";
import type { Tone } from "@/lib/design/tones";
import type { WorkoutEntry } from "@/lib/coach/types";
import type { IntegrationDailySummary } from "@/lib/goal-context";
import { useIsNewPreviewUser } from "@/lib/preview-user-kind";
import { formatClockTime } from "@/lib/calendar-day";
import { useWorkoutLog, type WorkoutLogPersistence } from "@/lib/use-workout-log";
import { distanceUnitFor, formatDistance, stepsToday, type DistanceUnit, type StepsReading } from "@/lib/workout-estimates";
import { useUnits } from "@/components/settings/use-units";
import {
  resolveActivityLogState,
  resolveActivitySource,
  type ActivityLogState,
  type ActivitySource,
} from "./activity-source";

export type ActivityRecord = {
  id: string;
  type: "walk" | "workout" | "mobility" | "recovery";
  title: string;
  subtitle: string;
  time: string;
  duration: string;
  calories: number;
  intensity: string;
  source: "Logged" | "Estimated" | "Planned";
  items: { label: string; value: string; tone: Tone }[];
  icon: LucideIcon;
  workoutHref?: string;
  /** Minutes after midnight, for ordering against meals and the NOW line. */
  clock: number;
};

/**
 * The sample day's one walk. Timeline, Totals, Daily review, Today and the
 * steps ring all read it from here so the same walk appears everywhere.
 */
export const SAMPLE_WALK = { name: "Walking", durationMin: 24, distanceMiles: 1.4 } as const;
const SAMPLE_WALK_WORKOUT = { id: "sample-morning-walk", ...SAMPLE_WALK };

function sampleWalkSubtitle(unit: DistanceUnit) {
  return `${formatDistance(SAMPLE_WALK.distanceMiles, unit)} easy`;
}

export const baseActivityLog: ActivityRecord[] = [
  {
    id: "morning-walk",
    type: "walk",
    title: "Morning walk",
    subtitle: sampleWalkSubtitle("mi"),
    time: "8:10 AM",
    clock: 8 * 60 + 10,
    duration: `${SAMPLE_WALK.durationMin} min`,
    calories: 118,
    intensity: "Easy",
    source: "Estimated",
    icon: Footprints,
    items: [
      { label: "Steps", value: (stepsToday({ workouts: [SAMPLE_WALK_WORKOUT] })?.steps ?? 0).toLocaleString("en-US"), tone: "neutral" },
      { label: "Pace", value: "Easy", tone: "neutral" },
      { label: "Zone", value: "1", tone: "neutral" },
      { label: "Load", value: "Low", tone: "neutral" },
    ],
  },
  {
    id: "zone-2-ride",
    type: "workout",
    title: "Zone 2 ride",
    subtitle: "Conversational aerobic base",
    time: "5:30 PM",
    clock: 17 * 60 + 30,
    duration: "42 min",
    calories: 310,
    intensity: "Easy",
    source: "Planned",
    icon: Bike,
    workoutHref: "/app/workouts/zone-2-ride",
    items: [
      { label: "Time", value: "42 min", tone: "neutral" },
      { label: "Burn", value: "310 kcal", tone: "neutral" },
      { label: "Effort", value: "4/10", tone: "neutral" },
      { label: "Fuel", value: "Due", tone: "lemon" },
    ],
  },
  {
    id: "mobility-reset",
    type: "mobility",
    title: "Mobility reset",
    subtitle: "Hips and upper back",
    time: "Tonight",
    clock: 20 * 60 + 30,
    duration: "18 min",
    calories: 55,
    intensity: "Light",
    source: "Planned",
    icon: HeartPulse,
    workoutHref: "/app/workouts/mobility-reset",
    items: [
      { label: "Range", value: "Hips", tone: "neutral" },
      { label: "Cost", value: "Low", tone: "neutral" },
      { label: "Sets", value: "3", tone: "neutral" },
      { label: "Ready", value: "Yes", tone: "neutral" },
    ],
  },
];

export const fitnessTargets = {
  activeCalories: 500,
  minutes: 90,
  steps: 8500,
  recovery: 100,
};

export function activityFromWorkout(workout: WorkoutEntry, distanceUnit: DistanceUnit = "mi"): ActivityRecord {
  const category = workout.category.toLowerCase();
  const isCardio = /cardio|run|walk|ride|bike|swim|row|hike|elliptical/.test(category);
  const isMobility = /mobility|yoga|pilates|stretch/.test(category);
  const isStrength = /strength|lift|resistance|weight/.test(category);
  const Icon = isMobility ? HeartPulse : isCardio ? Bike : isStrength ? Dumbbell : Activity;
  const time = formatClockTime(workout.loggedAt);
  // Sessions logged from a library workout carry ids like
  // "live-<workout-id>-<timestamp>"; recover the detail-page link from them.
  const libraryId = workout.id.match(/^(?:live|workout)-(.+)-\d+$/)?.[1];

  return {
    id: workout.id,
    type: isMobility ? "mobility" : "workout",
    title: workout.name,
    subtitle: workout.notes || workout.category,
    time,
    clock: new Date(workout.loggedAt).getHours() * 60 + new Date(workout.loggedAt).getMinutes(),
    duration: `${workout.durationMin} min`,
    calories: Math.round(workout.calories ?? 0),
    intensity: workout.met && workout.met >= 7 ? "Hard" : workout.met && workout.met >= 5 ? "Moderate" : "Easy",
    source: workout.source === "coach" ? "Logged" : workout.source === "database" ? "Logged" : "Estimated",
    icon: Icon,
    workoutHref: libraryId ? `/app/workouts/${libraryId}` : undefined,
    items: [
      { label: "Time", value: `${workout.durationMin} min`, tone: "neutral" },
      {
        label: "Burn",
        value: Math.round(workout.calories ?? 0) > 0 ? `${Math.round(workout.calories ?? 0)} kcal` : "—",
        tone: "neutral",
      },
      { label: workout.distanceMiles ? "Distance" : "Type", value: workout.distanceMiles ? formatDistance(workout.distanceMiles, distanceUnit) : workout.category, tone: "neutral" },
      { label: "Source", value: workout.source === "coach" ? "Coach" : workout.source === "database" ? "Plan" : "Manual", tone: "neutral" },
    ],
  };
}

export function buildActivityLog({ workouts, includeSamples, distanceUnit = "mi" }: ActivitySource) {
  const logged = workouts.map((workout) => activityFromWorkout(workout, distanceUnit));
  if (!includeSamples) return logged;
  const samples = distanceUnit === "mi"
    ? baseActivityLog
    : baseActivityLog.map((record) => (record.id === "morning-walk" ? { ...record, subtitle: sampleWalkSubtitle(distanceUnit) } : record));
  return [...logged, ...samples];
}

/** Steps for the day from the one source: the wearable if connected, else logged walks plus the sample walk. */
export function daySteps(source: ActivitySource, integration?: IntegrationDailySummary): StepsReading | null {
  const reading = stepsToday({
    integration,
    workouts: source.includeSamples ? [...source.workouts, SAMPLE_WALK_WORKOUT] : source.workouts,
  });
  if (reading?.origin === "estimated" && source.includeSamples) {
    return { ...reading, sourceLabel: "Estimated from walks, sample walk included" };
  }
  return reading;
}

export type ActivityInputs = { count: number; minutes: number; steps: StepsReading | null; connected: boolean };

/** What Today's Activity input and the Movement page count for the day. */
export function dayActivityInputs(source: ActivitySource, integration?: IntegrationDailySummary): ActivityInputs {
  const totals = calculateFitnessTotals(buildActivityLog(source));
  const done = buildActivityLog(source).filter((record) => record.source !== "Planned").length;
  return {
    count: done,
    minutes: totals.minutes,
    steps: daySteps(source, integration),
    connected: integration?.status === "connected" || integration?.status === "preview_sample",
  };
}

/** Today's "Workout" line, from the same records the Movement timeline shows (cohesion audit #13). */
export function dayWorkoutSummary(source: ActivitySource): { text: string; sample: boolean } | null {
  const done = buildActivityLog(source)
    .filter((record) => record.source !== "Planned")
    .sort((a, b) => a.clock - b.clock);
  if (done.length === 0) return null;
  const own = new Set(source.workouts.map((workout) => workout.id));
  return {
    text: `${done[0].title} · ${done[0].duration}${done.length > 1 ? ` · ${done.length - 1} more` : ""}`,
    sample: done.some((record) => !own.has(record.id)),
  };
}

export function useActivitySource(): ActivitySource & {
  persistence: WorkoutLogPersistence;
  logState: ActivityLogState;
} {
  const { workouts, persistence } = useWorkoutLog();
  const preview = usePreviewIdentity();
  const owner = useSessionOwner();
  const newPreviewUser = useIsNewPreviewUser();
  const distanceUnit = distanceUnitFor(useUnits().units);
  const source = useMemo(
    () => ({ ...resolveActivitySource({ preview, owner, persistence, workouts, newPreviewUser }), distanceUnit }),
    [preview, owner, persistence, workouts, newPreviewUser, distanceUnit]
  );
  const logState = resolveActivityLogState({ preview, owner, persistence });
  return { ...source, persistence, logState };
}

/**
 * Planned activities have not happened yet, so they are tallied separately —
 * "Active burn" and net calories only count completed (logged/estimated)
 * movement, with planned burn surfaced as an expected-later figure.
 */
export function calculateFitnessTotals(activities: ActivityRecord[]) {
  return activities.reduce(
    (total, activity) => {
      const minutes = Number.parseInt(activity.duration, 10) || 0;
      if (activity.source === "Planned") {
        return {
          ...total,
          plannedCalories: total.plannedCalories + activity.calories,
          plannedMinutes: total.plannedMinutes + minutes,
        };
      }
      return {
        ...total,
        calories: total.calories + activity.calories,
        minutes: total.minutes + minutes,
      };
    },
    { calories: 0, minutes: 0, plannedCalories: 0, plannedMinutes: 0 }
  );
}
