"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Play,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";
import { usePreviewIdentity, useSessionOwner } from "@/components/auth/preview-identity";
import { BodyMap, MUSCLE_LABEL, muscleGroupsFromText, type MuscleGroup } from "@/components/patterns/body-map";
import { ExercisePhoto } from "@/components/patterns/exercise-photo";
import { useMediaQuery } from "@/components/patterns/use-media-query";
import { Tag } from "@/components/ui/badge";
import { Button, buttonBaseStyles, buttonSizeStyles, buttonVariantStyles } from "@/components/ui/button";
import { Check } from "@/components/ui/check";
import { Sheet } from "@/components/ui/sheet";
import { useUndoToast } from "@/components/ui/toast";
import { getExerciseDiagram } from "@/lib/exercise-diagrams";
import { useWorkoutLog } from "@/lib/use-workout-log";
import { deviceScope, useDeviceState } from "@/lib/use-device-state";
import { cn } from "@/lib/utils/cn";
import { averageBurn, parseMinutes } from "@/lib/workout-session";
import {
  FAMILY_LABEL,
  exerciseMuscles,
  getAdjacentWorkouts,
  getSimilarWorkouts,
  getWorkoutById,
  getWorkoutExercisePlan,
  getWorkoutPlanBlocks,
  movesNeeding,
  swapOptions,
  workoutHref,
  workoutKit,
  type WorkoutExercise,
  type WorkoutLibraryItem,
} from "@/lib/workout-library";
import { WorkoutPlate } from "./workout-cards";

/** Desktop puts the move panel beside the plan; below this a move opens in a sheet. */
const LG_UP = "(min-width: 64rem)";

export function swapsKey(scope: string, workoutId: string) {
  return `fuelwell-workout-swaps-v1:${scope}:${workoutId}`;
}

function kitKey(scope: string, workoutId: string) {
  return `fuelwell-workout-kit-v1:${scope}:${workoutId}`;
}

function typeLabel(workout: WorkoutLibraryItem) {
  const family = FAMILY_LABEL[workout.family];
  return workout.workoutType === "Strength" ? `${family} strength` : family === workout.workoutType ? family : `${family} ${workout.workoutType.toLowerCase()}`;
}

function SetsReps({ exercise, className }: { exercise: WorkoutExercise; className?: string }) {
  const timed = exercise.reps === "steady";
  return (
    <span className={cn("whitespace-nowrap font-heading text-[19px] leading-none text-ink", className)}>
      {timed ? (
        exercise.time
      ) : (
        <>
          {exercise.sets}
          <span className="mx-1 font-sans text-[11px] text-ink-muted">×</span>
          {exercise.reps}
        </>
      )}
    </span>
  );
}

export function MoveDetail({
  exercise,
  name,
  index,
  count,
  onSwap,
  equipment,
  titled = true,
}: {
  exercise: WorkoutExercise;
  name: string;
  index: number;
  count: number;
  onSwap?: () => void;
  equipment: string;
  /** False inside a sheet whose own title already names the move. */
  titled?: boolean;
}) {
  const diagram = getExerciseDiagram(name);
  const timed = exercise.reps === "steady";
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="relative aspect-[16/10] overflow-hidden rounded-inner">
        <ExercisePhoto name={name} label={`${name} form`} className="absolute inset-0" />
      </div>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="type-eyebrow text-primary-700">
            Move {index + 1} of {count}
          </p>
          {titled && <h3 className="mt-1 type-card-title text-[24px] text-ink">{name}</h3>}
        </div>
        {onSwap && (
          <Button variant="secondary" size="sm" onClick={onSwap}>
            <ArrowLeftRight aria-hidden="true" className="size-3.5" strokeWidth={2.2} />
            Swap
          </Button>
        )}
      </div>
      <dl className="grid grid-cols-3 gap-2">
        {(timed
          ? [
              ["Time", exercise.time, ""],
              ["Effort", "Steady", ""],
              ["Rest", "As needed", ""],
            ]
          : [
              ["Sets", String(exercise.sets), ""],
              ["Reps", exercise.reps, ""],
              ["Rest", exercise.rest.replace(/\s*sec$/, ""), /sec$/.test(exercise.rest) ? "sec" : ""],
            ]
        ).map(([label, value, unit]) => (
          <div key={label} className="min-w-0 rounded-inner border border-hairline bg-surface px-3 py-2.5">
            <dt className="text-xs font-semibold text-ink-muted">{label}</dt>
            <dd className="mt-1 font-heading text-[20px] leading-none text-ink lg:text-[22px]">
              <span className="whitespace-nowrap">{value}</span>
              {unit && <span className="ml-1 whitespace-nowrap font-sans text-xs text-ink-muted">{unit}</span>}
            </dd>
          </div>
        ))}
      </dl>
      <ol className="flex flex-col gap-2.5">
        {diagram.cues.map((cue, cueIndex) => (
          <li key={cue} className="flex items-start gap-3 text-[15px] leading-snug text-ink">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-page text-xs font-bold text-ink">
              {cueIndex + 1}
            </span>
            {cue}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-1.5">
        {diagram.primaryMuscles.map((muscle) => (
          <Tag key={muscle} variant="info" size="sm">
            {muscle}
          </Tag>
        ))}
        <Tag variant="neutral" size="sm" className="ring-1 ring-inset ring-hairline-strong">
          {diagram.equipment && diagram.equipment !== "As programmed" ? diagram.equipment : equipment}
        </Tag>
      </div>
    </div>
  );
}

export function WorkoutDetail({ id }: { id: string }) {
  const workout = getWorkoutById(id)!;
  const preview = usePreviewIdentity();
  const owner = useSessionOwner();
  const scope = deviceScope(preview, owner);
  const desktop = useMediaQuery(LG_UP);
  const plan = useMemo(() => getWorkoutExercisePlan(workout), [workout]);
  const blocks = useMemo(() => getWorkoutPlanBlocks(workout), [workout]);
  const kit = useMemo(() => workoutKit(workout.equipment), [workout]);
  const { previous, next } = getAdjacentWorkouts(workout.id);
  const similar = getSimilarWorkouts(workout.id, 4).filter((item) => item.id !== next?.id).slice(0, 3);
  const [swaps, setSwaps] = useDeviceState<Record<string, string>>(scope ? swapsKey(scope, workout.id) : null, {});
  const [missing, setMissing] = useDeviceState<string[]>(scope ? kitKey(scope, workout.id) : null, []);
  const [selected, setSelected] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [swapFor, setSwapFor] = useState<WorkoutExercise | null>(null);
  const planRef = useRef<HTMLDivElement>(null);
  const { addWorkout, removeWorkout } = useWorkoutLog();
  const { showUndo, undoToast } = useUndoToast();
  const [logError, setLogError] = useState<string | null>(null);

  const timed = workout.category === "cardio" || workout.category === "mobility";
  const nameOf = (exercise: WorkoutExercise) => swaps[exercise.id] ?? exercise.name;
  const totalSets = plan.reduce((sum, exercise) => sum + Math.max(1, exercise.sets), 0);
  const burn = averageBurn(workout.estimatedBurn);
  const groups = useMemo(() => {
    const hit = muscleGroupsFromText(plan.map((exercise) => getExerciseDiagram(swaps[exercise.id] ?? exercise.name).primaryMuscles.join(", ")));
    return hit;
  }, [plan, swaps]);
  const restGroups = (["quads", "hamstrings", "glutes", "back", "chest", "core"] as MuscleGroup[]).filter((group) => !groups.includes(group));
  const ready = kit.filter((item) => !missing.includes(item)).length;
  const needSwap = missing.flatMap((item) => movesNeeding(item, plan));
  const liveHref = `${workoutHref(workout.id)}/live`;
  const minutes = parseMinutes(workout.duration);
  const selectedExercise = plan[Math.min(selected, plan.length - 1)];

  const openMove = (index: number) => {
    setSelected(index);
    if (!desktop) setFormOpen(true);
  };

  const logOnly = async () => {
    setLogError(null);
    const entry = {
      id: `workout-${workout.id}-${Date.now()}`,
      name: workout.title,
      category: workout.workoutType,
      durationMin: minutes,
      ...(burn !== undefined ? { calories: burn } : {}),
      source: "database" as const,
      loggedAt: new Date().toISOString(),
      notes: `${workout.summary} Equipment: ${workout.equipment}. Recovery cost: ${workout.recoveryCost}.`,
    };
    const result = await addWorkout(entry);
    if (!result.ok) {
      setLogError(result.error);
      return;
    }
    showUndo(`${workout.title} logged, ${minutes} min`, () => {
      void removeWorkout(entry.id);
    });
  };

  const moveRow = (exercise: WorkoutExercise, index: number) => {
    const name = nameOf(exercise);
    const isSelected = desktop && index === selected;
    return (
      <li key={exercise.id} className={cn("relative flex min-w-0 items-center gap-3 py-2.5 pl-2.5 pr-3 lg:px-5 lg:py-3", isSelected && "bg-mint-block")}>
        <span className="relative size-14 shrink-0 overflow-hidden rounded-inner lg:size-[72px]">
          <ExercisePhoto name={name} label="" className="absolute inset-0" />
        </span>
        <button
          type="button"
          onClick={() => openMove(index)}
          aria-pressed={desktop ? isSelected : undefined}
          className="min-w-0 flex-1 text-left after:absolute after:inset-0 after:content-[''] focus-visible:outline-none"
        >
          <span className="block text-[15px] font-semibold leading-snug text-ink lg:text-[17px]">{name}</span>
          <span className="mt-0.5 block text-xs text-ink-muted lg:text-sm">
            <span className="hidden lg:inline">{exerciseMuscles(name)} · </span>
            {!timed ? <span className="block font-semibold text-ink min-[360px]:hidden">{exercise.sets} × {exercise.reps}</span> : null}
            <span className="whitespace-nowrap">{timed ? exercise.time : `Rest ${exercise.rest}`}</span>
          </span>
        </button>
        <SetsReps exercise={exercise} className={cn("lg:text-[22px]", !timed && "max-[359px]:hidden")} />
        {!timed && !desktop ? (
          <button
            type="button"
            onClick={() => setSwapFor(exercise)}
            aria-label={`Swap ${name}`}
            className="relative z-10 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-primary-700"
          >
            <span className="flex size-[34px] items-center justify-center rounded-full bg-surface ring-1 ring-inset ring-hairline-strong">
              <ArrowLeftRight aria-hidden="true" className="size-4" strokeWidth={2} />
            </span>
          </button>
        ) : (
          <ChevronRight aria-hidden="true" className="hidden size-5 shrink-0 text-ink lg:block" strokeWidth={2} />
        )}
      </li>
    );
  };

  const blockHead = (block: (typeof blocks)[number], index: number, inline: boolean) => (
    <div className="flex items-center justify-between gap-3 bg-page px-4 py-2.5 text-xs font-bold text-ink-muted lg:px-6 lg:py-3 lg:text-sm">
      <span className="min-w-0">
        <span className="text-ink">
          {index + 1} · {block.name}
        </span>
        {inline && <span className="hidden lg:inline"> · {block.detail}</span>}
      </span>
      <span className="shrink-0">{block.time}</span>
    </div>
  );

  const planCard = (
    <div ref={planRef} className="overflow-hidden rounded-card border border-hairline bg-surface shadow-e2">
      {blocks.map((block, index) => (
        <div key={block.name} className={cn(index > 0 && "border-t border-hairline-soft")}>
          {blockHead(block, index, !block.main)}
          {block.main ? (
            <ul className="divide-y divide-hairline-soft border-t border-hairline-soft">{plan.map(moveRow)}</ul>
          ) : (
            <p className="border-t border-hairline-soft px-4 py-3 text-sm text-ink-muted lg:hidden">{block.detail}</p>
          )}
        </div>
      ))}
      {!blocks.some((block) => block.main) && (
        <div className="border-t border-hairline-soft">
          <div className="bg-page px-4 py-2.5 text-xs font-bold text-ink lg:px-6 lg:text-sm">The moves</div>
          <ul className="divide-y divide-hairline-soft border-t border-hairline-soft">{plan.map(moveRow)}</ul>
        </div>
      )}
    </div>
  );

  const kitCard = kit.length > 0 && (
    <section aria-labelledby="kit-heading" className="rounded-card border border-hairline bg-surface p-4 shadow-e2 md:p-[18px]">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="kit-heading" className="type-card-title text-[21px] text-ink lg:font-sans lg:text-[17px] lg:font-semibold">
          You need
        </h2>
        <span className="type-meta text-ink-muted lg:hidden">
          {ready} of {kit.length} ready
        </span>
      </div>
      <ul className="mt-2 flex flex-col">
        {kit.map((item) => {
          const have = !missing.includes(item);
          const labelId = `kit-${item.replace(/\W+/g, "-").toLowerCase()}`;
          return (
            <li key={item} className="flex min-h-11 items-center gap-1">
              <Check
                aria-labelledby={labelId}
                checked={have}
                onCheckedChange={(on) => setMissing(on ? missing.filter((x) => x !== item) : [...missing, item])}
                className="-ml-2.5"
              />
              <span id={labelId} className="min-w-0 flex-1 text-base text-ink">
                {item}
              </span>
            </li>
          );
        })}
      </ul>
      {needSwap.length > 0 && !timed && (
        <Button variant="secondary" size="sm" className="mt-2" onClick={() => setSwapFor(needSwap[0])}>
          Swap {needSwap.length} move{needSwap.length === 1 ? "" : "s"}
        </Button>
      )}
    </section>
  );

  const infoRow = (icon: React.ReactNode, title: string, body: React.ReactNode) => (
    <div className="flex items-start gap-3 px-4 py-3.5">
      <span aria-hidden="true" className="mt-0.5 shrink-0 text-ink">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[17px] font-semibold text-ink">{title}</p>
        <div className="mt-0.5 text-[15px] leading-normal text-ink-muted">{body}</div>
      </div>
    </div>
  );

  const startBar = (
    <div className="flex items-center gap-2">
      <Button variant="secondary" size="lg" onClick={logOnly} aria-label={`Log ${workout.title} for today without starting`}>
        Log only
      </Button>
      <Link
        href={liveHref}
        className={cn(buttonBaseStyles, buttonVariantStyles.primary, buttonSizeStyles.lg, "min-w-0 flex-1")}
      >
        <Play aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.2} />
        Start workout
      </Link>
    </div>
  );

  const hero = (
    <div className="relative aspect-[16/10] overflow-hidden rounded-card bg-mint-block">
      <WorkoutPlate workout={workout} label="" className="absolute inset-0" />
      <Tag variant="neutral" className="absolute left-3 top-3 bg-surface text-ink lg:hidden">
        {typeLabel(workout)}
      </Tag>
    </div>
  );

  const strip = (
    <dl className="grid grid-cols-4 rounded-card border border-hairline bg-surface shadow-e2">
      {[
        [String(minutes), "min", "Time"],
        [String(plan.length), "", "Moves"],
        [timed ? "1" : String(totalSets), "", timed ? "Block" : "Sets"],
        [burn !== undefined ? String(burn) : "—", burn !== undefined ? "kcal" : "", "Est. burn"],
      ].map(([value, unit, label], index) => (
        <div key={label} className={cn("flex min-w-0 flex-col-reverse px-1.5 py-3 text-center lg:px-3.5 lg:py-3.5 lg:text-left", index > 0 && "border-l border-hairline-soft")}>
          <dt className="mt-1 text-xs text-ink-muted lg:text-sm">{label}</dt>
          <dd className="whitespace-nowrap font-heading text-[20px] leading-none text-ink lg:text-[24px]">
            {value}
            {unit && <span className="ml-0.5 font-sans text-[11px] text-ink-muted lg:text-xs"> {unit}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );

  return (
    <div className="min-w-0 px-4 pt-2 md:px-9 md:pt-8">
      <Link
        href="/app/workouts"
        className="fw-press -ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-sm font-bold text-primary-700 hover:bg-primary-50"
      >
        <ArrowLeft aria-hidden="true" className="size-4" strokeWidth={2} />
        Workouts
      </Link>

      <div className="mt-3 grid min-w-0 gap-5 lg:mt-5 lg:grid-cols-[minmax(0,1fr)_minmax(300px,400px)] lg:items-start lg:gap-8 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="flex min-w-0 flex-col gap-5">
          <header className="grid min-w-0 gap-4 lg:grid-cols-[minmax(180px,38%)_minmax(0,1fr)] lg:items-center lg:gap-6">
            {hero}
            <div className="min-w-0">
              <Tag variant="neutral" className="hidden bg-surface text-ink ring-1 ring-inset ring-hairline-strong lg:inline-flex">
                {typeLabel(workout)}
              </Tag>
              <h1 className="type-display text-ink lg:mt-2">{workout.title}</h1>
              <p className="mt-1.5 text-[15px] leading-normal text-ink-muted lg:text-base">{workout.summary}</p>
              <div className="mt-4 hidden lg:block">{strip}</div>
            </div>
          </header>
          <div className="lg:hidden">{strip}</div>
          <div className="flex flex-wrap gap-1.5 lg:hidden">
            <Tag variant="neutral" className="bg-surface text-ink ring-1 ring-inset ring-hairline-strong">
              {workout.intensity}
            </Tag>
            <Tag variant="neutral" className="bg-surface text-ink ring-1 ring-inset ring-hairline-strong">
              Recovery cost {workout.recoveryCost.toLowerCase()}
            </Tag>
            <Tag variant="neutral" className="bg-surface text-ink ring-1 ring-inset ring-hairline-strong">
              {workout.goal}
            </Tag>
          </div>

          <section aria-labelledby="plan-heading" className="min-w-0">
            <div className="mb-2 flex items-baseline justify-between gap-3 lg:sr-only">
              <h2 id="plan-heading" className="type-card-title text-[21px] text-ink">
                The plan
              </h2>
              <span className="type-meta text-ink-muted">Tap a move for form</span>
            </div>
            {planCard}
          </section>

          <section aria-labelledby="works-heading" className="rounded-card border border-hairline bg-surface p-4 shadow-e2 md:p-[18px] lg:hidden">
            <h2 id="works-heading" className="type-card-title text-[21px] text-ink">
              What it works
            </h2>
            <div className="mt-3 flex items-center gap-4">
              <BodyMap
                size="sm"
                label={`Muscles this workout trains: ${groups.map((group) => MUSCLE_LABEL[group]).join(", ") || "none mapped"}`}
                highlight={Object.fromEntries(groups.map((group) => [group, 1]))}
              />
              <div className="min-w-0 flex-1">
                <ul className="flex flex-col gap-2">
                  {groups.map((group) => (
                    <li key={group} className="flex items-center gap-2 text-[15px] font-semibold text-ink">
                      <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-primary-700" />
                      {MUSCLE_LABEL[group]}
                    </li>
                  ))}
                </ul>
                {restGroups.length > 0 && (
                  <p className="mt-2 text-[13px] text-ink-muted">
                    {restGroups
                      .slice(0, 2)
                      .map((group, index) => (index === 0 ? MUSCLE_LABEL[group] : MUSCLE_LABEL[group].toLowerCase()))
                      .join(" and ")}{" "}
                    rest today
                  </p>
                )}
              </div>
            </div>
          </section>

          <div className="lg:hidden">{kitCard}</div>

          <div className="divide-y divide-hairline-soft overflow-hidden rounded-card border border-hairline bg-surface shadow-e2 lg:hidden">
            {infoRow(<UtensilsCrossed className="size-5" strokeWidth={1.8} />, "Fuel", workout.fuel)}
            {infoRow(<Sparkles className="size-5" strokeWidth={1.8} />, "Why this one", workout.why)}
            {similar.length > 0 && (
              <details className="group">
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 px-4 py-3.5 [&::-webkit-details-marker]:hidden">
                  <ArrowLeftRight aria-hidden="true" className="size-5 shrink-0 text-ink" strokeWidth={1.8} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[17px] font-semibold text-ink">Close matches</span>
                    <span className="block truncate text-[13px] text-ink-muted">
                      {similar
                        .slice(0, 2)
                        .map((item) => item.title)
                        .join(" · ")}
                      {similar.length > 2 ? ` · ${similar.length - 2} more` : ""}
                    </span>
                  </span>
                  <ChevronRight aria-hidden="true" className="size-[18px] shrink-0 text-primary-700 transition-transform group-open:rotate-90" strokeWidth={2} />
                </summary>
                <ul className="flex flex-col px-4 pb-3 pl-12">
                  {similar.map((item) => (
                    <li key={item.id}>
                      <Link href={workoutHref(item.id)} className="flex min-h-11 items-center justify-between gap-2 text-[15px] text-primary-800 hover:underline">
                        <span className="min-w-0 truncate">{item.title}</span>
                        <ChevronRight aria-hidden="true" className="size-4 shrink-0" strokeWidth={2} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>

          <div className="hidden gap-4 lg:grid lg:grid-cols-3">
            {kitCard}
            <section className="rounded-card border border-hairline bg-surface p-[18px] shadow-e2">
              <h2 className="font-sans text-[17px] font-semibold text-ink">Fuel</h2>
              <p className="mt-2 text-[15px] leading-normal text-ink-muted">{workout.fuel}</p>
            </section>
            <section className="rounded-card border border-hairline bg-surface p-[18px] shadow-e2">
              <h2 className="font-sans text-[17px] font-semibold text-ink">Next up</h2>
              {next ? (
                <Link href={workoutHref(next.id)} className="mt-2 block text-[15px] text-primary-800 hover:underline">
                  {next.title}
                </Link>
              ) : (
                <p className="mt-2 text-[15px] text-ink-muted">End of this slice of the library</p>
              )}
              {similar.length > 0 && (
                <p className="mt-2 text-[15px] text-ink-muted">Close matches · {similar.length}</p>
              )}
              <ul className="mt-1 flex flex-col">
                {similar.map((item) => (
                  <li key={item.id}>
                    <Link href={workoutHref(item.id)} className="flex min-h-9 items-center text-sm text-primary-800 hover:underline">
                      <span className="min-w-0 truncate">{item.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {(previous || next) && (
            <nav aria-label="Other workouts" className="grid grid-cols-2 gap-3 lg:hidden">
              {previous ? (
                <Link href={workoutHref(previous.id)} className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.lg, "min-w-0")}>
                  <ChevronLeft aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.2} />
                  <span className="truncate">{previous.title}</span>
                </Link>
              ) : (
                <span />
              )}
              {next && (
                <Link href={workoutHref(next.id)} className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.lg, "min-w-0")}>
                  <span className="truncate">{next.title}</span>
                  <ChevronRight aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.2} />
                </Link>
              )}
            </nav>
          )}
          {logError && (
            <p role="alert" className="rounded-inner border border-rose-100 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              Not logged. {logError}
            </p>
          )}
        </div>

        <aside aria-label="Selected move" className="hidden min-w-0 flex-col gap-4 lg:sticky lg:top-6 lg:flex">
          {selectedExercise && (
            <div className="rounded-card border border-hairline bg-surface p-[18px] shadow-e2">
              <MoveDetail
                exercise={selectedExercise}
                name={nameOf(selectedExercise)}
                index={selected}
                count={plan.length}
                equipment={workout.equipment}
                onSwap={timed ? undefined : () => setSwapFor(selectedExercise)}
              />
            </div>
          )}
          {startBar}
        </aside>
      </div>

      <div className="sticky bottom-0 z-20 mt-5 rounded-full bg-surface p-2 shadow-e3 ring-1 ring-inset ring-hairline-strong lg:hidden">
        {startBar}
      </div>

      <Sheet
        open={formOpen && !desktop}
        onOpenChange={setFormOpen}
        eyebrow="Form"
        title={selectedExercise ? nameOf(selectedExercise) : "Move"}
        closeLabel="Close form"
      >
        {selectedExercise && (
          <MoveDetail
            exercise={selectedExercise}
            name={nameOf(selectedExercise)}
            index={selected}
            count={plan.length}
            equipment={workout.equipment}
            titled={false}
            onSwap={
              timed
                ? undefined
                : () => {
                    setFormOpen(false);
                    setSwapFor(selectedExercise);
                  }
            }
          />
        )}
      </Sheet>

      <SwapSheet
        exercise={swapFor}
        current={swapFor ? nameOf(swapFor) : ""}
        planNames={plan.map(nameOf)}
        onClose={() => setSwapFor(null)}
        onPick={(name) => {
          if (!swapFor) return;
          const before = swaps;
          const nextSwaps = { ...swaps };
          if (name === swapFor.name) delete nextSwaps[swapFor.id];
          else nextSwaps[swapFor.id] = name;
          setSwaps(nextSwaps);
          setSwapFor(null);
          showUndo(`Swapped to ${name}`, () => setSwaps(before));
        }}
      />
      {undoToast}
    </div>
  );
}

export function SwapSheet({
  exercise,
  current,
  planNames,
  onClose,
  onPick,
}: {
  exercise: WorkoutExercise | null;
  current: string;
  planNames: readonly string[];
  onClose: () => void;
  onPick: (name: string) => void;
}) {
  const options = exercise ? swapOptions(current, planNames) : [];
  const choices = exercise && current !== exercise.name ? [exercise.name, ...options.filter((name) => name !== exercise.name)] : options;
  return (
    <Sheet
      open={exercise !== null}
      onOpenChange={(open) => !open && onClose()}
      eyebrow="Swap move"
      title={current ? `Instead of ${current}` : "Swap"}
      description="Same main muscles. Sets and reps stay as planned."
      closeLabel="Close swap"
    >
      {choices.length === 0 ? (
        <p className="text-sm text-ink-muted">No close match in the library for this move.</p>
      ) : (
        <ul className="divide-y divide-hairline-soft overflow-hidden rounded-inner border border-hairline bg-surface">
          {choices.map((name) => (
            <li key={name}>
              <button
                type="button"
                onClick={() => onPick(name)}
                className="fw-press flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-page"
              >
                <span className="relative size-12 shrink-0 overflow-hidden rounded-inner">
                  <ExercisePhoto name={name} label="" className="absolute inset-0" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold text-ink">
                    {name}
                    {exercise && name === exercise.name && <span className="font-normal text-ink-muted"> · as planned</span>}
                  </span>
                  <span className="block text-xs text-ink-muted">{exerciseMuscles(name)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
