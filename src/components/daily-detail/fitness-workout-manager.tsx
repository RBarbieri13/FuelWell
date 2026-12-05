"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Pencil,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import {
  Button,
  buttonBaseStyles,
  buttonSizeStyles,
  buttonVariantStyles,
} from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionHeader } from "@/components/ui/section-header";
import { cn } from "@/lib/utils/cn";
import { useWorkoutLog } from "@/lib/use-workout-log";
import {
  MANUAL_ACTIVITY_OPTIONS,
  PROFILE_WEIGHT_LB,
  buildManualWorkoutEntry,
  estimateMinutesFromDistance,
  estimateWorkoutCalories,
} from "@/lib/workout-estimates";

/** One field recipe for every control in this panel (README 8.6). */
const FIELD_CLASS =
  "mt-1.5 h-12 w-full min-w-0 rounded-full bg-surface px-4 text-base text-ink ring-1 ring-inset ring-hairline-strong outline-none transition-shadow duration-200 ease-out-soft placeholder:text-ink-subtle focus-visible:ring-2 focus-visible:ring-primary-500";

const FIELD_LABEL_CLASS = "text-[13px] font-semibold text-ink";

const EDIT_FIELD_CLASS =
  "h-11 min-w-0 rounded-full bg-surface px-3.5 text-base text-ink ring-1 ring-inset ring-hairline-strong outline-none focus-visible:ring-2 focus-visible:ring-primary-500";

const ROW_ACTION_CLASS = cn(buttonBaseStyles, buttonSizeStyles.sm, "ring-1 ring-inset ring-hairline-strong");

export function FitnessWorkoutManager() {
  const { workouts, addWorkout, removeWorkout, updateWorkout } = useWorkoutLog();
  const [activityId, setActivityId] = useState(MANUAL_ACTIVITY_OPTIONS[0].id);
  const [minutes, setMinutes] = useState(30);
  const [distance, setDistance] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editMinutes, setEditMinutes] = useState(0);
  const [editCalories, setEditCalories] = useState(0);

  const option =
    MANUAL_ACTIVITY_OPTIONS.find((activity) => activity.id === activityId) ??
    MANUAL_ACTIVITY_OPTIONS[0];
  const distanceNumber = Number.parseFloat(distance);
  const distanceMinutes = estimateMinutesFromDistance(option, Number.isFinite(distanceNumber) ? distanceNumber : 0);
  const resolvedMinutes = distanceMinutes > 0 ? distanceMinutes : minutes;
  const calories = estimateWorkoutCalories({ met: option.met, minutes: resolvedMinutes });
  const latestWorkouts = useMemo(() => workouts.slice(-4).reverse(), [workouts]);

  function addManualActivity() {
    if (resolvedMinutes <= 0) return;
    addWorkout(
      buildManualWorkoutEntry({
        option,
        minutes: resolvedMinutes,
        distanceMiles: Number.isFinite(distanceNumber) && distanceNumber > 0 ? distanceNumber : undefined,
        calories,
      })
    );
    setDistance("");
    setMinutes(30);
  }

  function beginEdit(workoutId: string, durationMin: number, currentCalories?: number) {
    setEditingId(workoutId);
    setEditMinutes(durationMin);
    setEditCalories(currentCalories ?? 0);
  }

  function saveEdit(workoutId: string) {
    updateWorkout(workoutId, {
      durationMin: Math.max(1, editMinutes),
      calories: Math.max(0, editCalories),
      source: "manual_edit",
    });
    setEditingId(null);
  }

  return (
    <Card className="min-w-0 space-y-4">
      <SectionHeader
        as="h2"
        title="Edit today's activity"
        description="Add real-life movement, adjust minutes or calories, or remove a workout from today's log."
        action={
          <Link
            href="/app/workouts"
            className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.sm)}
          >
            Workout page
            <ArrowRight className="size-3.5" strokeWidth={2.4} />
          </Link>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[1.1fr_0.65fr_0.65fr_auto] xl:items-end">
        <label className="block min-w-0">
          <span className={FIELD_LABEL_CLASS}>Activity</span>
          <select
            value={activityId}
            onChange={(event) => setActivityId(event.target.value)}
            className={FIELD_CLASS}
          >
            {MANUAL_ACTIVITY_OPTIONS.map((activity) => (
              <option key={activity.id} value={activity.id}>
                {activity.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block min-w-0">
          <span className={FIELD_LABEL_CLASS}>Minutes</span>
          <input
            type="number"
            min={1}
            value={minutes}
            onChange={(event) => setMinutes(Number(event.target.value))}
            className={FIELD_CLASS}
          />
        </label>

        <label className="block min-w-0">
          <span className={FIELD_LABEL_CLASS}>Distance</span>
          <input
            type="number"
            min={0}
            step="0.1"
            value={distance}
            onChange={(event) => setDistance(event.target.value)}
            placeholder="Optional mi"
            className={FIELD_CLASS}
          />
        </label>

        <div className="flex min-w-0 flex-col justify-end gap-2">
          {/* The live estimate is a readout, not a control — it is labelled so
              the bare number never reads as another button. */}
          <p className="rounded-inner bg-page px-4 py-2 text-center" aria-live="polite">
            <span className="block text-xs font-semibold text-ink-muted">Estimated burn</span>
            <span className="block type-figure text-[19px] text-ink">
              {calories.toLocaleString()}
              <span className="font-sans text-xs font-normal text-ink-muted"> kcal</span>
            </span>
          </p>
          <Button type="button" onClick={addManualActivity} disabled={resolvedMinutes <= 0}>
            <Plus className="size-3.5" strokeWidth={2.4} />
            Add
          </Button>
        </div>
      </div>

      <p className="text-sm leading-normal text-ink-muted">
        Estimate uses {option.label.toLowerCase()} intensity,{" "}
        <span>{resolvedMinutes}</span> minutes, and the preview profile
        weight of <span>{PROFILE_WEIGHT_LB}</span> lb. Calories can be
        corrected after logging.
      </p>

      {latestWorkouts.length > 0 ? (
        // Rows inside the card: one hairline edge, soft dividers, no second shadow.
        <div className="min-w-0 divide-y divide-hairline-soft overflow-hidden rounded-inner border border-hairline">
          {latestWorkouts.map((workout) => {
            const isEditing = editingId === workout.id;
            return (
              <div
                key={workout.id}
                className="grid min-w-0 gap-3 px-4 py-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center"
              >
                <div className="min-w-0">
                  <p className="break-words text-[15px] font-semibold leading-snug text-ink">{workout.name}</p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {workout.category} · {workout.durationMin} min ·{" "}
                    {workout.calories
                      ? `${workout.calories.toLocaleString()} active kcal`
                      : "burn not estimated"}
                  </p>
                </div>
                {isEditing ? (
                  <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-[minmax(0,6rem)_minmax(0,7rem)_auto]">
                    <input
                      type="number"
                      min={1}
                      value={editMinutes}
                      onChange={(event) => setEditMinutes(Number(event.target.value))}
                      className={EDIT_FIELD_CLASS}
                      aria-label="Edit minutes"
                    />
                    <input
                      type="number"
                      min={0}
                      value={editCalories}
                      onChange={(event) => setEditCalories(Number(event.target.value))}
                      className={EDIT_FIELD_CLASS}
                      aria-label="Edit calories"
                    />
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => saveEdit(workout.id)}
                      className="col-span-2 sm:col-span-1"
                    >
                      <Save className="size-3.5" strokeWidth={2.4} />
                      Save
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2 lg:justify-end">
                    <button
                      type="button"
                      onClick={() => beginEdit(workout.id, workout.durationMin, workout.calories)}
                      aria-label={`Edit ${workout.name}`}
                      className={cn(ROW_ACTION_CLASS, buttonVariantStyles.secondary)}
                    >
                      <Pencil className="size-3.5" strokeWidth={2.4} />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => removeWorkout(workout.id)}
                      aria-label={`Delete ${workout.name}`}
                      className={cn(ROW_ACTION_CLASS, buttonVariantStyles.danger)}
                    >
                      <Trash2 className="size-3.5" strokeWidth={2.4} />
                      Delete
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        // An honest empty well beats an invisible one: the panel used to render
        // nothing at all before the first manual entry.
        <div>
          <EmptyState
            size="inline"
            icon={Activity}
            title="No manual activity logged yet"
            description="Anything you add above lands here, where minutes and calories can be corrected or removed."
          />
        </div>
      )}
    </Card>
  );
}
