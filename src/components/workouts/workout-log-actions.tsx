"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import {
  Button,
  buttonBaseStyles,
  buttonSizeStyles,
  buttonVariantStyles,
} from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import { useWorkoutLog } from "@/lib/use-workout-log";
import type { WorkoutType } from "@/lib/workout-library";

function parseMinutes(duration: string) {
  const match = duration.match(/(\d+)/);
  return match ? Number(match[1]) : 30;
}

function parseEstimatedCalories(estimatedBurn: string) {
  const values = Array.from(estimatedBurn.matchAll(/(\d+)/g)).map((match) =>
    Number(match[1])
  );
  if (values.length === 0) return undefined;
  return Math.round(values.reduce((total, value) => total + value, 0) / values.length);
}

type LoggableWorkout = {
  id: string;
  title: string;
  duration: string;
  workoutType: WorkoutType;
  estimatedBurn: string;
  summary: string;
  equipment: string;
  recoveryCost: string;
};

const loggedTagClass =
  "inline-flex min-h-11.5 min-w-0 items-center justify-center gap-2 rounded-full bg-mint-block px-[18px] text-sm font-bold text-primary-800";

export function WorkoutLogAction({ workout }: { workout: LoggableWorkout }) {
  const { addWorkout } = useWorkoutLog();
  const [logged, setLogged] = useState(false);
  const durationMin = useMemo(() => parseMinutes(workout.duration), [workout.duration]);
  const calories = useMemo(
    () => parseEstimatedCalories(workout.estimatedBurn),
    [workout.estimatedBurn]
  );

  if (logged) {
    return (
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row" role="status" aria-live="polite">
        <span className={loggedTagClass}>
          <CheckCircle2 className="h-4 w-4 shrink-0 text-primary-700" strokeWidth={2} />
          <span className="min-w-0 truncate">
            Logged for today
            {/* Echo the numbers that were actually written, so the
                confirmation is verifiable rather than decorative. */}
            <span className="ml-1.5 font-semibold text-ink-muted">
              {durationMin} min{calories !== undefined ? ` · ${calories} kcal` : ""}
            </span>
          </span>
        </span>
        <Link
          href="/app/fitness"
          className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.lg)}
        >
          Review in Activity
          <ArrowRight className="h-3.5 w-3.5 shrink-0" strokeWidth={2.4} />
        </Link>
      </div>
    );
  }

  return (
    <Button
      type="button"
      onClick={() => {
        addWorkout({
          id: `workout-${workout.id}-${Date.now()}`,
          name: workout.title,
          category: workout.workoutType,
          durationMin,
          calories,
          source: "database",
          loggedAt: new Date().toISOString(),
          notes: `${workout.summary} Equipment: ${workout.equipment}. Recovery cost: ${workout.recoveryCost}.`,
        });
        setLogged(true);
      }}
      size="lg"
      variant="secondary"
      className="w-full sm:w-auto"
      aria-label={`Log ${workout.title} for today`}
    >
      Log this workout
    </Button>
  );
}
