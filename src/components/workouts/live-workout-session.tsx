"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Dumbbell,
  Image as ImageIcon,
  PlayCircle,
  Save,
  Timer,
  UtensilsCrossed,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Button,
  buttonBaseStyles,
  buttonSizeStyles,
  buttonVariantStyles,
} from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { MintBlock } from "@/components/ui/mint-block";
import { Timeline, TimelineItem } from "@/components/ui/timeline";
import { cn } from "@/lib/utils/cn";
import { getExerciseDiagram } from "@/lib/exercise-diagrams";
import { useWorkoutLog } from "@/lib/use-workout-log";
import type { WorkoutExercise, WorkoutType } from "@/lib/workout-library";

type LiveWorkout = {
  id: string;
  title: string;
  duration: string;
  intensity: string;
  summary: string;
  workoutType: WorkoutType;
  estimatedBurn: string;
  equipment: string;
};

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

/**
 * Radial meter. `size` is the rendered box in px; `thickness` is in the SVG's
 * own 100-unit space so the ring stays proportionally heavy at every size —
 * a hairline arc is unreadable at arm's length mid-set.
 */
function ProgressRing({
  fraction,
  size,
  label,
  children,
  track = "var(--color-track)",
  stroke = "var(--color-primary-500)",
  thickness = 10,
}: {
  fraction: number;
  size: number;
  label: string;
  children: React.ReactNode;
  track?: string;
  stroke?: string;
  thickness?: number;
}) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(fraction) ? fraction : 0));
  const radius = 44;
  const circumference = 2 * Math.PI * radius;

  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      role="img"
      aria-label={label}
    >
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r={radius} fill="none" stroke={track} strokeWidth={thickness} />
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke={stroke}
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - clamped)}
          className="transition-[stroke-dashoffset] duration-600 ease-out-soft"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
        {children}
      </div>
    </div>
  );
}

/** One tile in the sets / reps / time row. Neutral: these are counts, not nutrients. */
function splitFigureUnit(value: string | number): [string, string | null] {
  const match = /^(\d\S*)\s+(.+)$/.exec(String(value));
  return match ? [match[1], match[2]] : [String(value), null];
}

function ExerciseStat({ value, label }: { value: string | number; label: string }) {
  // "45-60 sec" is two words of different weight: at 390 the serif unit broke onto its own line.
  const [figure, unit] = splitFigureUnit(value);
  return (
    <div className="min-w-0 rounded-inner bg-page px-2 py-3 text-center">
      <p className="break-words type-figure text-[19px] leading-tight text-ink">
        <span className="whitespace-nowrap">{figure}</span>
        {unit && <span className="whitespace-nowrap font-sans text-xs font-normal text-ink-muted"> {unit}</span>}
      </p>
      <p className="mt-1 text-xs text-ink-muted">{label}</p>
    </div>
  );
}

export function LiveWorkoutSession({
  workout,
  exercises,
}: {
  workout: LiveWorkout;
  exercises: WorkoutExercise[];
}) {
  const { addWorkout } = useWorkoutLog();
  // Mobility, cardio, and recovery plans are timed flows; a "Weight used"
  // field on a stretch or a walk contradicts the session's own copy.
  const tracksWeight = !["Mobility", "Cardio", "Recovery"].includes(workout.workoutType);
  const [started, setStarted] = useState(false);
  const [completedSets, setCompletedSets] = useState<Set<string>>(() => new Set());
  const [expandedGraphics, setExpandedGraphics] = useState<Set<string>>(() => new Set());
  const [weights, setWeights] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);

  const totalSets = useMemo(
    () => exercises.reduce((sum, exercise) => sum + Math.max(1, exercise.sets), 0),
    [exercises]
  );
  const completedCount = completedSets.size;
  const progress = totalSets === 0 ? 0 : Math.round((completedCount / totalSets) * 100);

  function setKey(exerciseId: string, index: number) {
    return `${exerciseId}-${index}`;
  }

  function toggleSet(exerciseId: string, index: number) {
    const key = setKey(exerciseId, index);
    setCompletedSets((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleGraphic(exerciseId: string) {
    setExpandedGraphics((current) => {
      const next = new Set(current);
      if (next.has(exerciseId)) next.delete(exerciseId);
      else next.add(exerciseId);
      return next;
    });
  }

  function saveWorkout() {
    addWorkout({
      id: `live-${workout.id}-${Date.now()}`,
      name: workout.title,
      category: workout.workoutType,
      durationMin: parseMinutes(workout.duration),
      calories: parseEstimatedCalories(workout.estimatedBurn),
      source: "database",
      loggedAt: new Date().toISOString(),
      exercises: exercises.map((exercise) => ({
        name: exercise.name,
        sets: exercise.sets,
        reps: Number.parseInt(exercise.reps, 10) || undefined,
        weightKg:
          Number.parseFloat(weights[exercise.id] ?? "") > 0
            ? Math.round((Number.parseFloat(weights[exercise.id] ?? "0") / 2.20462) * 10) / 10
            : undefined,
      })),
      notes: Object.entries(notes)
        .filter(([, value]) => value.trim())
        .map(([id, value]) => `${exercises.find((exercise) => exercise.id === id)?.name}: ${value}`)
        .join("\n"),
    });
    setSaved(true);
  }

  const inputClass =
    "mt-1.5 w-full rounded-full bg-surface px-4 py-3 text-base text-ink outline-none ring-1 ring-inset ring-hairline-strong transition placeholder:text-ink-subtle focus-visible:ring-2 focus-visible:ring-primary-500";
  const fieldLabelClass = "text-[13px] font-semibold text-ink";
  // The first unfinished exercise is "now": it takes the screen's one mint
  // block once the session is running.
  const currentIndex = exercises.findIndex((exercise) => {
    const setCount = Math.max(1, exercise.sets);
    return Array.from({ length: setCount }).some(
      (_, index) => !completedSets.has(setKey(exercise.id, index))
    );
  });

  return (
    <div className="min-w-0 space-y-5 px-4 pt-2 md:space-y-6 md:px-9 md:pt-8">
      <Link
        href={`/app/workouts/${workout.id}`}
        className="fw-press -ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-sm font-bold text-primary-700 hover:bg-primary-50"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={2} />
        Workout preview
      </Link>

      <header className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_352px] lg:items-end lg:gap-10">
        <div className="min-w-0">
          <p className="type-eyebrow text-primary-700">Live workout</p>
          <h1 className="mt-2 type-display text-ink">{workout.title}</h1>
          <p className="mt-1.5 max-w-3xl text-sm leading-normal text-ink-muted md:text-[15px]">
            {workout.summary}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {[workout.duration, workout.intensity, workout.equipment].map((chip) => (
              <span
                key={chip}
                className="max-w-full truncate rounded-full bg-teal-50 px-2.5 py-1 text-xs font-bold text-teal-700"
              >
                {chip}
              </span>
            ))}
          </div>
        </div>

        <Card padding="sm" className="min-w-0">
          <div className="flex items-baseline justify-between gap-3">
            <p className="type-hero-figure text-ink">
              {completedCount}
              <span className="text-ink-muted">/{totalSets}</span>
              <span className="ml-1.5 font-sans text-[13px] font-semibold tracking-normal text-ink-muted">
                sets checked
              </span>
            </p>
            <p className="shrink-0 whitespace-nowrap text-[13px] font-bold text-primary-700">
              {progress}% done
            </p>
          </div>
          <div
            className="mt-3 h-[9px] overflow-hidden rounded-full bg-track"
            role="img"
            aria-label={`Workout progress: ${completedCount} of ${totalSets} sets complete, ${progress} percent`}
          >
            <div
              className="h-full rounded-full bg-primary-500 transition-[width] duration-600 ease-out-soft"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-ink-muted">
            {started ? "Tap a set the moment you rack the weight." : "Not started yet."}
          </p>
        </Card>
      </header>

      {!started && exercises.length > 0 && (
        <MintBlock as="section" className="grid gap-4 md:grid-cols-[1fr_auto] md:items-center">
          <div className="min-w-0">
            <h2 className="type-statement text-[22px] text-ink">
              Review the whole workout before you begin
            </h2>
            <p className="mt-1.5 text-sm leading-normal text-neutral-600">
              {exercises.length} exercises · {workout.duration} · {workout.equipment}. Open any form graphic once you start, then check off sets as you complete them.
            </p>
          </div>
          <Button type="button" size="lg" onClick={() => setStarted(true)} className="w-full md:w-auto">
            <PlayCircle className="h-4 w-4" strokeWidth={2.4} />
            Begin
          </Button>
        </MintBlock>
      )}

      {exercises.length === 0 ? (
        <EmptyState
          icon={Dumbbell}
          size="inline"
          title="No exercises in this plan yet"
          description="This session has no exercise breakdown to check off. Pick another workout from the library and start there."
          action={{ label: "Browse workouts", href: "/app/workouts" }}
        />
      ) : (
        <Timeline>
          {exercises.map((exercise, exerciseIndex) => {
            const setCount = Math.max(1, exercise.sets);
            const completedForExercise = Array.from({ length: setCount }).filter((_, index) =>
              completedSets.has(setKey(exercise.id, index))
            ).length;
            const exerciseComplete = completedForExercise === setCount;
            const isCurrent = started && exerciseIndex === currentIndex;
            const graphicOpen = expandedGraphics.has(exercise.id);
            const diagram = getExerciseDiagram(exercise.name);

            return (
              <TimelineItem
                key={exercise.id}
                state={exerciseComplete ? "done" : exerciseIndex === currentIndex ? "open" : "later"}
                className="pb-3"
              >
                <div
                  className={cn(
                    "min-w-0 rounded-card border p-4 md:p-[18px]",
                    isCurrent
                      ? "border-mint-line bg-mint-block"
                      : "border-hairline bg-surface shadow-e2"
                  )}
                >
                  <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="type-eyebrow text-primary-700">
                            Exercise {exerciseIndex + 1}
                            <span className="text-ink-muted"> / {exercises.length}</span>
                          </p>
                          <h2 className="mt-2 type-card-title text-[21px] text-ink">
                            {exercise.name}
                          </h2>
                          <p className="mt-1 text-sm leading-normal text-ink-muted">
                            {exercise.target}
                          </p>
                        </div>
                        <Badge variant={exerciseComplete ? "success" : "neutral"} dot={exerciseComplete}>
                          <span>
                            {completedForExercise}/{setCount}
                          </span>
                          <span className="ml-1">done</span>
                        </Badge>
                      </div>

                      {/* Per-exercise completion, drawn from the same counts as
                          the badge — no second source of truth. */}
                      <div
                        className="mt-3 h-[9px] overflow-hidden rounded-full bg-track"
                        role="img"
                        aria-label={`${exercise.name}: ${completedForExercise} of ${setCount} sets complete`}
                      >
                        <div
                          className="h-full rounded-full bg-primary-500 transition-[width] duration-600 ease-out-soft"
                          style={{ width: `${(completedForExercise / setCount) * 100}%` }}
                        />
                      </div>

                      <div className="mt-4 grid grid-cols-3 gap-2 sm:max-w-md">
                        <ExerciseStat value={exercise.sets} label="sets" />
                        <ExerciseStat value={exercise.reps} label="reps" />
                        <ExerciseStat value={exercise.time} label="time" />
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          aria-expanded={graphicOpen}
                          onClick={() => toggleGraphic(exercise.id)}
                          className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.sm)}
                        >
                          <ImageIcon className="h-3.5 w-3.5" strokeWidth={2.4} />
                          {graphicOpen ? "Hide form graphic" : "Show form graphic"}
                        </button>
                        {exercise.rest && (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-surface px-2.5 py-1 text-xs font-bold text-ink-muted">
                            <Timer className="h-3.5 w-3.5" strokeWidth={2.4} />
                            <span>{exercise.rest}</span> rest
                          </span>
                        )}
                      </div>

                      {graphicOpen && (
                        <div className="mt-3 rounded-inner bg-page p-4">
                          <div className="grid gap-3 sm:grid-cols-[9rem_minmax(0,1fr)]">
                            <div className="overflow-hidden rounded-inner bg-surface">
                              {diagram.imageUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={diagram.imageUrl}
                                  alt={`${diagram.displayName} exercise diagram`}
                                  className="h-32 w-full object-cover"
                                />
                              ) : (
                                <div className="flex h-32 items-center justify-center p-3 text-center text-xs font-semibold leading-5 text-primary-800">
                                  {exercise.graphicHint}
                                </div>
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-ink">{diagram.displayName}</p>
                              <p className="mt-1 text-xs leading-5 text-ink-muted">
                                {diagram.primaryMuscles.join(", ")}
                              </p>
                              <ul className="mt-2 grid gap-1.5 text-sm leading-normal text-ink">
                                {diagram.cues.slice(0, 2).map((cue) => (
                                  <li key={cue} className="flex gap-2">
                                    <span
                                      aria-hidden="true"
                                      className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary-500"
                                    />
                                    <span className="min-w-0">{cue}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 space-y-3">
                      <div className="divide-y divide-hairline-soft overflow-hidden rounded-inner border border-hairline bg-surface">
                        {Array.from({ length: setCount }).map((_, index) => {
                          const done = completedSets.has(setKey(exercise.id, index));
                          return (
                            <button
                              key={index}
                              type="button"
                              onClick={() => toggleSet(exercise.id, index)}
                              disabled={!started}
                              aria-pressed={done}
                              aria-label={`${exercise.name} set ${index + 1}${done ? ", completed" : ", not completed"}`}
                              className={cn(
                                "fw-press flex min-h-12 w-full items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-page",
                                !started && "cursor-not-allowed opacity-50"
                              )}
                            >
                              <span
                                aria-hidden="true"
                                className={cn(
                                  "flex size-6 shrink-0 items-center justify-center rounded-check transition-colors duration-150 ease-out-soft",
                                  done
                                    ? "bg-primary-700 text-white"
                                    : "bg-surface ring-[1.5px] ring-inset ring-ink-subtle"
                                )}
                              >
                                {done && <Check className="h-[13px] w-[13px]" strokeWidth={3} />}
                              </span>
                              <span
                                className={cn(
                                  "min-w-0 truncate text-[15px] font-semibold",
                                  done ? "text-ink-subtle line-through" : "text-ink"
                                )}
                              >
                                Set {index + 1}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {tracksWeight && (
                        <label className="block">
                          <span className={fieldLabelClass}>Weight used</span>
                          <input
                            value={weights[exercise.id] ?? ""}
                            onChange={(event) =>
                              setWeights((current) => ({ ...current, [exercise.id]: event.target.value }))
                            }
                            inputMode="decimal"
                            placeholder="Optional lb"
                            className={cn(inputClass, "h-12 py-0")}
                          />
                        </label>
                      )}

                      <label className="block">
                        <span className={fieldLabelClass}>Notes</span>
                        <textarea
                          value={notes[exercise.id] ?? ""}
                          onChange={(event) =>
                            setNotes((current) => ({ ...current, [exercise.id]: event.target.value }))
                          }
                          placeholder="Form, reps, substitutions..."
                          rows={2}
                          className={cn(inputClass, "resize-none rounded-inner")}
                        />
                      </label>
                    </div>
                  </div>
                </div>
              </TimelineItem>
            );
          })}
        </Timeline>
      )}

      <div className="safe-area-bottom sticky bottom-3 z-10 rounded-card bg-surface p-3 shadow-e3 ring-1 ring-inset ring-hairline-strong">
        {saved ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-3 px-1 py-1">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-700 text-white">
                <Check className="h-4 w-4" strokeWidth={3} />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-ink">Workout logged</p>
                <p className="text-xs leading-5 text-ink-muted">
                  <span>
                    {completedCount}/{totalSets}
                  </span>{" "}
                  sets saved to today&apos;s activity.
                </p>
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Link
                href="/app/fitness"
                className={cn(buttonBaseStyles, buttonVariantStyles.primary, buttonSizeStyles.md, "flex-1")}
              >
                Review in Activity
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.4} />
              </Link>
              <Link
                href="/app/log"
                className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.md, "flex-1")}
              >
                <UtensilsCrossed className="h-3.5 w-3.5" strokeWidth={2.4} />
                Log post-workout protein
              </Link>
              <Link
                href="/app/workouts"
                className={cn(buttonBaseStyles, buttonVariantStyles.ghost, buttonSizeStyles.md)}
              >
                Done
              </Link>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <ProgressRing
                fraction={totalSets === 0 ? 0 : completedCount / totalSets}
                size={44}
                thickness={12}
                label={`${completedCount} of ${totalSets} sets checked`}
              >
                <Timer className="h-4 w-4 text-primary-700" strokeWidth={2.4} aria-hidden="true" />
              </ProgressRing>
              <div className="min-w-0">
                <p className="text-sm font-bold text-ink">
                  <span>
                    {completedCount}/{totalSets}
                  </span>{" "}
                  sets checked
                </p>
                <p className="text-xs leading-5 text-ink-muted">
                  {!started
                    ? "Tap Begin to start checking off sets."
                    : completedCount === 0
                      ? "Check off at least one set to log this workout."
                      : "Progress saves when you log the workout."}
                </p>
              </div>
            </div>
            {started ? (
              <Button
                type="button"
                size="lg"
                onClick={saveWorkout}
                disabled={completedCount === 0}
                className="w-full sm:w-auto"
              >
                <Save className="h-3.5 w-3.5 shrink-0" strokeWidth={2.4} />
                Log completed workout
              </Button>
            ) : (
              <Button
                type="button"
                size="lg"
                onClick={() => setStarted(true)}
                className="w-full sm:w-auto"
                disabled={exercises.length === 0}
              >
                <PlayCircle className="h-4 w-4 shrink-0" strokeWidth={2.4} />
                Begin
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
