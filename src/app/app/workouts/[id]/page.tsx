import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Image as ImageIcon,
  Play,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ListCard, listRowClassName } from "@/components/ui/list-card";
import { SectionHeader } from "@/components/ui/section-header";
import { StatTile } from "@/components/ui/stat-tile";
import {
  buttonBaseStyles,
  buttonSizeStyles,
  buttonVariantStyles,
} from "@/components/ui/button";
import {
  getAdjacentWorkouts,
  getSimilarWorkouts,
  getWorkoutById,
  getWorkoutExercisePlan,
  workoutHref,
  workouts,
  type WorkoutExercise,
  type WorkoutLibraryItem,
} from "@/lib/workout-library";
import { cn } from "@/lib/utils/cn";
import { WorkoutLogAction } from "@/components/workouts/workout-log-actions";
import { getExerciseDiagram, type ExerciseDiagram } from "@/lib/exercise-diagrams";

export function generateStaticParams() {
  return workouts.map((workout) => ({ id: workout.id }));
}

/** Read-only tag (README 8.3). */
const tagClass =
  "inline-flex max-w-full items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold leading-none";

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <Card padding="sm" className="min-w-0">
      <p className="text-xs font-semibold text-ink-muted">{label}</p>
      <p className="mt-1 text-[15px] font-semibold leading-snug text-ink">{value}</p>
    </Card>
  );
}

function WorkoutMiniLink({
  workout,
  label,
  direction,
}: {
  workout: WorkoutLibraryItem;
  label: string;
  direction: "previous" | "next";
}) {
  const Arrow = direction === "previous" ? ChevronLeft : ChevronRight;

  return (
    <Link href={workoutHref(workout.id)} className={listRowClassName(false, true)}>
      {direction === "previous" && (
        <Arrow aria-hidden="true" className="h-4 w-4 shrink-0 text-primary-700" strokeWidth={2} />
      )}
      <span className="min-w-0 flex-1">
        <span className="block type-eyebrow text-primary-700">{label}</span>
        <span className="mt-1 block truncate text-[15px] font-semibold leading-snug text-ink">
          {workout.title}
        </span>
      </span>
      {direction === "next" && (
        <Arrow aria-hidden="true" className="h-4 w-4 shrink-0 text-primary-700" strokeWidth={2} />
      )}
    </Link>
  );
}

function SimilarWorkoutLink({ workout }: { workout: WorkoutLibraryItem }) {
  return (
    <Link href={workoutHref(workout.id)} className={listRowClassName(false, true)}>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold leading-snug text-ink">{workout.title}</span>
        {/* Aligned metadata row: length, effort, kit — the same three facts in
            the same order on every workout link across the surface. */}
        <span className="mt-1.5 flex min-w-0 flex-wrap items-center gap-1.5">
          <Badge size="sm" variant="default">
            {workout.duration}
          </Badge>
          <Badge size="sm" variant="neutral">
            {workout.intensity}
          </Badge>
          <Badge size="sm" variant="neutral" className="min-w-0">
            <span className="truncate">{workout.equipment}</span>
          </Badge>
        </span>
        <span className="mt-1.5 block truncate text-xs text-ink-muted">{workout.focus}</span>
      </span>
      <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-primary-700" strokeWidth={2} />
    </Link>
  );
}

function StartWorkoutLink({ href, variant = "primary" }: { href: string; variant?: "primary" | "secondary" }) {
  return (
    <Link
      href={href}
      className={cn(
        buttonBaseStyles,
        buttonVariantStyles[variant],
        variant === "primary" ? buttonSizeStyles.lg : buttonSizeStyles.sm
      )}
    >
      <Play aria-hidden="true" className="h-3.5 w-3.5 shrink-0 fill-current" strokeWidth={0} />
      Start workout
    </Link>
  );
}

function ExerciseDiagramCard({ diagram }: { diagram: ExerciseDiagram }) {
  return (
    <div className="mt-3 rounded-inner bg-page p-4">
      <div className="grid gap-4 md:grid-cols-[12rem_minmax(0,1fr)]">
        <div className="overflow-hidden rounded-inner bg-surface">
          {diagram.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={diagram.imageUrl}
              alt={`${diagram.displayName} exercise diagram`}
              className="h-40 w-full object-cover"
            />
          ) : (
            <div className="flex h-40 items-center justify-center p-4 text-center text-sm font-semibold leading-normal text-primary-800">
              {diagram.fallbackLabel}
            </div>
          )}
        </div>
        <div className="min-w-0">
          <p className="type-eyebrow text-primary-700">Form diagram</p>
          <h3 className="mt-2 type-card-title text-ink">{diagram.displayName}</h3>
          <p className="mt-2 text-sm leading-normal text-ink-muted">
            {diagram.equipment ?? "As programmed"} · {diagram.primaryMuscles.join(", ")}
          </p>
          <ul className="mt-3 grid gap-2 text-sm leading-normal text-ink">
            {diagram.cues.map((cue) => (
              <li key={cue} className="flex gap-2">
                <span
                  aria-hidden="true"
                  className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary-500"
                />
                <span className="min-w-0">{cue}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-ink-muted">Source: {diagram.sourceLabel}</p>
        </div>
      </div>
    </div>
  );
}

/** Sets / reps / time tile. One shape, one type scale, aligned across rows. */
function PlanStat({ value, label }: { value: string | number; label: string }) {
  // Truncation cut "45-60 sec" to "45-60 …" at 320; the unit drops to a smaller muted run instead.
  const match = /^(\d\S*)\s+(.+)$/.exec(String(value));
  const [figure, unit] = match ? [match[1], match[2]] : [String(value), null];
  return (
    <div className="min-w-0 rounded-inner bg-page px-2 py-2.5 text-center">
      <p className="break-words text-sm font-bold leading-tight text-ink md:text-[15px]">
        <span className="whitespace-nowrap">{figure}</span>
        {unit && <span className="whitespace-nowrap text-xs font-semibold text-ink-muted"> {unit}</span>}
      </p>
      <p className="mt-1 text-xs text-ink-muted">{label}</p>
    </div>
  );
}

function ExerciseDetailRow({ exercise }: { exercise: WorkoutExercise }) {
  const diagram = getExerciseDiagram(exercise.name);

  return (
    <details className="group px-4 py-3">
      <summary className="-mx-2 flex min-h-11 cursor-pointer list-none flex-col justify-center rounded-inner px-2 py-1 transition-colors duration-200 ease-out-soft hover:bg-page">
        <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-center">
          <div className="min-w-0">
            <div className="flex min-w-0 items-start gap-2.5">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <p className="text-[15px] font-semibold leading-snug text-ink">{exercise.name}</p>
                <span className={cn(tagClass, "bg-mint-block text-primary-800")}>
                  <ImageIcon className="h-3.5 w-3.5 shrink-0" strokeWidth={2.4} />
                  <span className="group-open:hidden">View diagram</span>
                  <span className="hidden group-open:inline">Hide diagram</span>
                </span>
                {exercise.rest && (
                  <span className={cn(tagClass, "bg-page text-ink-muted")}>
                    <Clock3 className="h-3.5 w-3.5 shrink-0" strokeWidth={2.4} />
                    <span>{exercise.rest}</span> rest
                  </span>
                )}
              </div>
              {/* The chevron is the disclosure's only always-visible state cue
                  at narrow widths, where the chip row wraps away from view. */}
              <ChevronDown
                aria-hidden="true"
                className="ml-auto mt-0.5 h-4 w-4 shrink-0 text-primary-700 transition-transform duration-200 ease-out-soft group-open:rotate-180 xl:hidden"
                strokeWidth={2}
              />
            </div>
            <p className="mt-1 text-sm leading-normal text-ink-muted">{exercise.target}</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="grid min-w-0 flex-1 grid-cols-3 gap-2">
              <PlanStat value={exercise.sets} label="sets" />
              <PlanStat value={exercise.reps} label="reps" />
              <PlanStat value={exercise.time} label="time" />
            </div>
            <ChevronDown
              aria-hidden="true"
              className="hidden h-4 w-4 shrink-0 text-primary-700 transition-transform duration-200 ease-out-soft group-open:rotate-180 xl:block"
              strokeWidth={2}
            />
          </div>
        </div>
      </summary>
      <ExerciseDiagramCard diagram={diagram} />
    </details>
  );
}

export default async function WorkoutDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const workout = getWorkoutById(id);

  if (!workout) {
    notFound();
  }

  const { previous, next } = getAdjacentWorkouts(workout.id);
  const similarWorkouts = getSimilarWorkouts(workout.id, 3);
  const exercisePlan = getWorkoutExercisePlan(workout);

  return (
    <div className="min-w-0 space-y-5 px-4 pt-2 md:space-y-8 md:px-9 md:pt-8">
      <Link
        href="/app/workouts"
        className="fw-press -ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-sm font-bold text-primary-700 hover:bg-primary-50"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={2} />
        Back to workouts
      </Link>

      <header className="min-w-0">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className={cn(tagClass, "bg-teal-50 text-teal-700")}>{exercisePlan.length} moves</span>
          <span className={cn(tagClass, "bg-page text-ink-muted ring-1 ring-inset ring-hairline-strong")}>
            Preview before logging
          </span>
          <span className={cn(tagClass, "bg-mint-block text-primary-800")}>
            <span className="truncate">{workout.verdict}</span>
          </span>
        </div>
        <h1 className="mt-3 type-display text-ink">{workout.title}</h1>
        <p className="mt-1.5 max-w-3xl text-sm leading-normal text-ink-muted md:text-[15px]">
          {workout.summary}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 md:max-w-[760px]">
          <StatTile label="Duration" value={workout.duration} />
          <StatTile label="Intensity" value={workout.intensity} />
          <StatTile label="Estimated burn" value={workout.estimatedBurn} className="col-span-2 sm:col-span-1" />
        </div>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <StartWorkoutLink href={`${workoutHref(workout.id)}/live`} />
          <WorkoutLogAction
            workout={{
              id: workout.id,
              title: workout.title,
              duration: workout.duration,
              workoutType: workout.workoutType,
              estimatedBurn: workout.estimatedBurn,
              summary: workout.summary,
              equipment: workout.equipment,
              recoveryCost: workout.recoveryCost,
            }}
          />
        </div>
      </header>

      <section className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_352px] lg:gap-10">
        <div className="min-w-0 space-y-5">
          <section className="grid gap-3 sm:grid-cols-2">
            <Metric label="Recovery cost" value={workout.recoveryCost} />
            <Metric label="Goal" value={workout.goal} />
          </section>

          <section className="min-w-0 space-y-3">
            <SectionHeader
              as="h2"
              eyebrow="Workout plan"
              title={`${workout.blocks.length} blocks · ${workout.duration}`}
            />
            <ListCard as="ol">
              {workout.blocks.map((block, blockIndex) => (
                <li key={block.name} className="flex gap-3 px-4 py-3">
                  {/* Ordinal, not a checkmark — nothing here is completed yet,
                      and the running order is the useful signal. */}
                  <span className="w-5 shrink-0 type-figure text-[19px] text-primary-700">
                    {blockIndex + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <p className="text-[15px] font-semibold leading-snug text-ink">{block.name}</p>
                      <Badge size="sm" variant="neutral">
                        {block.time}
                      </Badge>
                    </div>
                    <p className="mt-1 text-sm leading-normal text-ink-muted">{block.detail}</p>
                  </div>
                </li>
              ))}
            </ListCard>
          </section>

          <section className="min-w-0 space-y-3">
            <SectionHeader
              as="h2"
              eyebrow="Exercise detail"
              title={`${exercisePlan.length} moves`}
              action={<StartWorkoutLink href={`${workoutHref(workout.id)}/live`} variant="secondary" />}
            />
            <ListCard>
              {exercisePlan.map((exercise) => (
                <ExerciseDetailRow key={exercise.id} exercise={exercise} />
              ))}
            </ListCard>
          </section>

          <Card padding="sm" className="min-w-0">
            <h2 className="type-card-title text-ink">How this preview is chosen</h2>
            <p className="mt-1.5 text-sm leading-normal text-ink-muted">{workout.why}</p>
          </Card>
        </div>

        <div className="min-w-0 space-y-5">
          <section className="min-w-0 space-y-3">
            <SectionHeader
              as="h2"
              title="Move around"
              description="Jump to the next workout or a close match."
            />
            {previous || next ? (
              <ListCard>
                {previous && (
                  <WorkoutMiniLink workout={previous} label="Previous workout" direction="previous" />
                )}
                {next && <WorkoutMiniLink workout={next} label="Next workout" direction="next" />}
              </ListCard>
            ) : (
              <p className="rounded-card border-[1.5px] border-dashed border-primary-200 p-[18px] text-center text-sm text-ink-muted">
                This is the only workout in its slice of the library right now.
              </p>
            )}
          </section>

          <Card padding="sm" className="min-w-0 space-y-3">
            <SectionHeader
              as="h2"
              title="Summary"
              description="What you should know before logging it."
            />
            <ul className="grid gap-2">
              {workout.bestFor.map((item) => (
                <li key={item} className="flex min-w-0 items-start gap-2 text-sm font-semibold text-ink">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary-700" strokeWidth={2.4} />
                  <span className="min-w-0">{item}</span>
                </li>
              ))}
            </ul>
            <div className="rounded-inner bg-page px-3.5 py-3">
              <p className="text-xs font-semibold text-ink-muted">Equipment</p>
              <p className="mt-1 text-sm font-semibold leading-normal text-ink">{workout.equipment}</p>
            </div>
          </Card>

          <Card padding="sm" className="min-w-0">
            <h2 className="font-sans text-[15px] font-bold text-ink">Fuel guidance</h2>
            <p className="mt-1 text-sm leading-normal text-ink-muted">{workout.fuel}</p>
          </Card>

          <section className="min-w-0 space-y-3">
            <SectionHeader
              as="h2"
              title="Close matches"
              action={
                <Badge variant={similarWorkouts.length > 0 ? "default" : "neutral"}>
                  <span>{similarWorkouts.length}</span>
                  <span className="ml-1">nearby</span>
                </Badge>
              }
            />
            {similarWorkouts.length > 0 ? (
              <ListCard>
                {similarWorkouts.map((similarWorkout) => (
                  <SimilarWorkoutLink key={similarWorkout.id} workout={similarWorkout} />
                ))}
              </ListCard>
            ) : (
              <p className="rounded-card border-[1.5px] border-dashed border-primary-200 p-[18px] text-center text-sm text-ink-muted">
                Nothing else in the library is close enough to call a match. Browse the full
                library to compare options yourself.
              </p>
            )}
          </section>
        </div>
      </section>
    </div>
  );
}
