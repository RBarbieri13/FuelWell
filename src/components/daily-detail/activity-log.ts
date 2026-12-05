"use client";

import { useMemo } from "react";
import { Activity, Bike, Dumbbell, Footprints, HeartPulse, type LucideIcon } from "lucide-react";
import { usePreviewIdentity, useSessionOwner } from "@/components/auth/preview-identity";
import type { Tone } from "@/lib/design/tones";
import type { WorkoutEntry } from "@/lib/coach/types";
import { useWorkoutLog, type WorkoutLogPersistence } from "@/lib/use-workout-log";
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
};

export const baseActivityLog: ActivityRecord[] = [
  {
    id: "morning-walk",
    type: "walk",
    title: "Morning walk",
    subtitle: "Easy neighborhood loop",
    time: "8:10 AM",
    duration: "24 min",
    calories: 118,
    intensity: "Easy",
    source: "Estimated",
    icon: Footprints,
    items: [
      { label: "Steps", value: "2,850", tone: "neutral" },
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

export function activityFromWorkout(workout: WorkoutEntry): ActivityRecord {
  const category = workout.category.toLowerCase();
  const isCardio = /cardio|run|walk|ride|bike|swim|row|hike|elliptical/.test(category);
  const isMobility = /mobility|yoga|pilates|stretch/.test(category);
  const isStrength = /strength|lift|resistance|weight/.test(category);
  const Icon = isMobility ? HeartPulse : isCardio ? Bike : isStrength ? Dumbbell : Activity;
  const time = new Date(workout.loggedAt).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
  // Sessions logged from a library workout carry ids like
  // "live-<workout-id>-<timestamp>"; recover the detail-page link from them.
  const libraryId = workout.id.match(/^(?:live|workout)-(.+)-\d+$/)?.[1];

  return {
    id: workout.id,
    type: isMobility ? "mobility" : "workout",
    title: workout.name,
    subtitle: workout.notes || workout.category,
    time,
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
      { label: workout.distanceMiles ? "Miles" : "Type", value: workout.distanceMiles ? workout.distanceMiles.toFixed(1) : workout.category, tone: "neutral" },
      { label: "Source", value: workout.source === "coach" ? "Coach" : workout.source === "database" ? "Plan" : "Manual", tone: "neutral" },
    ],
  };
}

export function buildActivityLog({ workouts, includeSamples }: ActivitySource) {
  const logged = workouts.map(activityFromWorkout);
  return includeSamples ? [...logged, ...baseActivityLog] : logged;
}

export function useActivitySource(): ActivitySource & {
  persistence: WorkoutLogPersistence;
  logState: ActivityLogState;
} {
  const { workouts, persistence } = useWorkoutLog();
  const preview = usePreviewIdentity();
  const owner = useSessionOwner();
  const source = useMemo(
    () => resolveActivitySource({ preview, owner, persistence, workouts }),
    [preview, owner, persistence, workouts]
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
