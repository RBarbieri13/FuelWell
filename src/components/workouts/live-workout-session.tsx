"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowLeftRight,
  Check,
  ChevronDown,
  Image as ImageIcon,
  Pause,
  Pencil,
  Play,
  SkipForward,
  Timer,
  Undo2,
  UtensilsCrossed,
} from "lucide-react";
import { usePreviewIdentity, useSessionOwner } from "@/components/auth/preview-identity";
import { isSigningOut } from "@/components/layout/signing-out";
import { ExercisePhoto } from "@/components/patterns/exercise-photo";
import { Stepper } from "@/components/patterns/stepper";
import { useMediaQuery } from "@/components/patterns/use-media-query";
import { useUnits } from "@/components/settings/use-units";
import { Tag } from "@/components/ui/badge";
import { Button, buttonBaseStyles, buttonSizeStyles, buttonVariantStyles } from "@/components/ui/button";
import { Ring } from "@/components/ui/ring";
import { Sheet } from "@/components/ui/sheet";
import { getExerciseDiagram } from "@/lib/exercise-diagrams";
import { AREA_LABEL, SORENESS_LEVELS, sorenessWord, type RecoveryEntry, type SorenessArea } from "@/lib/recovery";
import { readRecoveryEntry, restoreRecoveryEntry, saveRecoveryEntry } from "@/lib/use-recovery-log";
import { readDeviceState, deviceScope } from "@/lib/use-device-state";
import { useWorkoutLog } from "@/lib/use-workout-log";
import { cn } from "@/lib/utils/cn";
import { LB_PER_KG, weightUnitFor } from "@/lib/progress-view";
import { workoutHref, type WorkoutExercise, type WorkoutType } from "@/lib/workout-library";
import {
  adjustRest,
  buildSessionEntry,
  currentPosition,
  doneCount,
  doneSets,
  elapsedMs,
  formatClock,
  markSet,
  minutesLeft,
  newSession,
  pause,
  readSession,
  repsFor,
  restLeft,
  resume,
  sessionBurn,
  sessionMinutes,
  sessionStorageKey,
  setCount,
  setKey,
  setReps,
  totalSets,
  unmarkSet,
  writeSession,
  type SessionState,
} from "@/lib/workout-session";
import type { WorkoutEntry } from "@/lib/coach/types";
import { MoveDetail, SwapSheet, swapsKey } from "./workout-detail";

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

const LG_UP = "(min-width: 64rem)";
/** Phone turned sideways: too short for the stacked layout. */
const LANDSCAPE = "(orientation: landscape) and (max-height: 520px)";
const FINISH_AREAS: Exclude<SorenessArea, "joints">[] = ["upper", "core", "legs"];
const SET_COLUMNS: Record<number, string> = { 1: "grid-cols-1", 2: "grid-cols-2", 3: "grid-cols-3" };

type Logged = {
  entry: WorkoutEntry;
  session: SessionState;
  recoveryBefore: RecoveryEntry | null;
  soreness: Partial<Record<SorenessArea, number>>;
};

type Update = (change: (current: SessionState) => SessionState) => void;

function clockNow() {
  return Date.now();
}

/** Set weights are stored in lb; they show and are entered in the unit chosen in Settings (cohesion audit #8). */
function useSetWeightUnit() {
  const unit = weightUnitFor(useUnits().units);
  const show = (lb: number) => (unit === "kg" ? Math.round((lb / LB_PER_KG) * 10) / 10 : lb);
  const toLb = (value: number) => (unit === "kg" ? value * LB_PER_KG : value);
  return { unit, show, toLb };
}

function isTimed(exercise: WorkoutExercise) {
  return exercise.reps === "steady";
}

function Amount({ exercise, className }: { exercise: WorkoutExercise; className?: string }) {
  return (
    <span className={cn("whitespace-nowrap font-heading leading-none text-ink", className)}>
      {isTimed(exercise) ? (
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

export function LiveWorkoutSession({ workout, exercises }: { workout: LiveWorkout; exercises: WorkoutExercise[] }) {
  const setWeight = useSetWeightUnit();
  const preview = usePreviewIdentity();
  const owner = useSessionOwner();
  const scope = deviceScope(preview, owner);
  const key = scope ? sessionStorageKey(scope, workout.id) : null;
  const desktop = useMediaQuery(LG_UP);
  const landscape = useMediaQuery(LANDSCAPE);
  const { addWorkout, removeWorkout } = useWorkoutLog();
  const plan = exercises;
  const tracksWeight = !["Mobility", "Cardio", "Recovery"].includes(workout.workoutType);

  const [state, setState] = useState<SessionState | null>(null);
  const [now, setNow] = useState(0);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [swapFor, setSwapFor] = useState<WorkoutExercise | null>(null);
  const [finishOpen, setFinishOpen] = useState(false);
  const [soreness, setSoreness] = useState<Partial<Record<SorenessArea, number>>>({});
  const [logError, setLogError] = useState<string | null>(null);
  const [logged, setLogged] = useState<Logged | null>(null);

  // Restored from this device so a reload, or a trip to another page, keeps the clock and the ticked sets.
  // Storage is only readable after mount, and the scope can resolve later than the first render.
  useEffect(() => {
    const at = clockNow();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- device storage read after mount, see above
    setState((previous) => {
      const stored = key ? readSession(key, at) : null;
      if (stored) return stored;
      if (previous) return previous;
      const fresh = newSession(at);
      return scope ? { ...fresh, swaps: readDeviceState<Record<string, string>>(swapsKey(scope, workout.id), {}) } : fresh;
    });
  }, [key, scope, workout.id]);

  useEffect(() => {
    if (key && state && !logged && !isSigningOut(scope)) writeSession(key, state);
  }, [key, scope, state, logged]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(clockNow()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const total = totalSets(plan);
  const done = state ? doneCount(state, plan) : 0;
  const position = state ? currentPosition(state, plan) : { exerciseIndex: 0, setIndex: 0 };
  const focusIndex = useMemo(() => {
    if (!state || !focusId) return null;
    const index = plan.findIndex((exercise) => exercise.id === focusId);
    return index >= 0 && doneSets(state, plan[index]) < setCount(plan[index]) ? index : null;
  }, [focusId, plan, state]);
  const exerciseIndex = focusIndex ?? position?.exerciseIndex ?? null;
  const exercise = exerciseIndex !== null ? plan[exerciseIndex] : null;
  const setIndex =
    exercise && state
      ? Array.from({ length: setCount(exercise) }, (_, index) => index).find((index) => !(setKey(exercise.id, index) in state.sets)) ?? 0
      : 0;
  const nameOf = (item: WorkoutExercise) => state?.swaps[item.id] ?? item.name;
  const restSecondsLeft = state ? restLeft(state, now) : 0;
  const resting = Boolean(state?.rest) && restSecondsLeft > 0;
  const paused = state?.pausedAt != null;
  const clock = state ? formatClock(elapsedMs(state, now || state.startedAt)) : "0:00";
  const left = minutesLeft(workout, total, done);

  const update: Update = (change) => setState((current) => (current ? change(current) : current));

  const doneSet = () => {
    if (!exercise || !state) return;
    const stamp = clockNow();
    const remaining = total - done - 1;
    update((current) => markSet(current, exercise, setIndex, stamp, { lastSet: remaining === 0 }));
    setNow(stamp);
    if (setIndex + 1 >= setCount(exercise)) setFocusId(null);
  };

  const togglePause = () => {
    const stamp = clockNow();
    setNow(stamp);
    update((current) => (current.pausedAt === null ? pause(current, stamp) : resume(current, stamp)));
  };

  const skipRest = () => update((current) => ({ ...current, rest: null }));

  const undoLastSet = () => {
    if (!state?.rest) return;
    const { exerciseId, setIndex: index } = state.rest;
    update((current) => unmarkSet(current, exerciseId, index));
    setFocusId(exerciseId);
  };

  const openFinish = () => {
    setLogError(null);
    setFinishOpen(true);
  };

  const logSession = async () => {
    if (!state || !scope) return;
    const stamp = clockNow();
    const entry = buildSessionEntry({ workout, plan, state, now: stamp });
    if (!entry) return;
    setLogError(null);
    const result = await addWorkout(entry);
    if (!result.ok) {
      setLogError(result.error);
      return;
    }
    const recoveryBefore = readRecoveryEntry(scope);
    if (Object.keys(soreness).length > 0) saveRecoveryEntry(scope, { soreness });
    if (key) writeSession(key, null);
    setLogged({ entry, session: state, recoveryBefore, soreness });
    setFinishOpen(false);
  };

  const undoLog = async () => {
    if (!logged || !scope) return;
    const result = await removeWorkout(logged.entry.id);
    if (!result.ok) {
      setLogError(result.error);
      return;
    }
    if (Object.keys(logged.soreness).length > 0) restoreRecoveryEntry(scope, logged.recoveryBefore);
    setLogError(null);
    setState(logged.session);
    setLogged(null);
  };

  if (!state) {
    return <div className="min-h-[60vh]" aria-busy="true" aria-label="Loading workout" />;
  }

  if (logged) {
    return (
      <div className="mx-auto w-full max-w-xl px-4 pt-4 md:pt-8">
        <LoggedCard logged={logged} total={total} workoutId={workout.id} onUndo={undoLog} error={logError} />
      </div>
    );
  }

  const later = exercise ? plan.slice((exerciseIndex ?? 0) + 1).filter((item) => doneSets(state, item) < setCount(item)) : [];
  const sameMoveNext = Boolean(exercise) && setIndex + 1 < setCount(exercise!);
  const nextUp = resting
    ? exercise
      ? { item: exercise, label: `${nameOf(exercise)} · set ${setIndex + 1}`, title: "Up next" }
      : null
    : sameMoveNext
      ? null
      : later[0]
        ? { item: later[0], label: nameOf(later[0]), title: "Next up" }
        : null;
  const remaining = (resting || sameMoveNext ? later : later.slice(1)).filter((item) => item.id !== nextUp?.item.id);
  const restExercise = state.rest ? plan.find((item) => item.id === state.rest?.exerciseId) : undefined;
  const restSet = state.rest ? state.sets[setKey(state.rest.exerciseId, state.rest.setIndex)] : undefined;
  const restWeight = restSet?.weightLb;
  const primaryLabel = resting ? "Skip rest" : exercise ? (isTimed(exercise) ? "Done" : `Done set ${setIndex + 1}`) : "Finish and log";

  const segments = (
    <div className="flex gap-1.5" aria-hidden="true">
      {plan.map((item) => (
        <span key={item.id} className="h-1.5 flex-1 overflow-hidden rounded-full bg-track">
          <span
            className="block h-full rounded-full bg-primary-500 transition-[width] duration-300"
            style={{ width: `${(doneSets(state, item) / setCount(item)) * 100}%` }}
          />
        </span>
      ))}
    </div>
  );

  const progressLine = (
    <p className="text-[13px] text-ink-muted">
      <strong className="font-bold text-ink">
        {done} of {total} sets
      </strong>
      {total > done ? ` · about ${left} min left` : " · all done"}
    </p>
  );

  const pauseButton = (withLabel: boolean) => (
    <button
      type="button"
      onClick={togglePause}
      aria-label={withLabel ? undefined : paused ? "Resume" : "Pause"}
      className={cn(
        buttonBaseStyles,
        buttonVariantStyles.secondary,
        withLabel ? cn(buttonSizeStyles.lg, "min-h-12 px-5") : landscape ? "size-11 shrink-0" : "size-12 shrink-0",
      )}
    >
      {paused ? <Play aria-hidden="true" className="size-5" strokeWidth={2.2} /> : <Pause aria-hidden="true" className="size-5" strokeWidth={2.2} />}
      {withLabel && (paused ? "Resume" : "Pause")}
    </button>
  );

  const setButtons = exercise && (
    <div className={cn("grid gap-2", SET_COLUMNS[setCount(exercise)] ?? "grid-cols-4")}>
      {Array.from({ length: setCount(exercise) }, (_, index) => {
        const isDone = setKey(exercise.id, index) in state.sets;
        const isNow = index === setIndex && !isDone;
        return (
          <button
            key={index}
            type="button"
            disabled={!isDone && !isNow}
            onClick={() => (isDone ? update((current) => unmarkSet(current, exercise.id, index)) : doneSet())}
            aria-label={isDone ? `Set ${index + 1} done. Tap to undo` : isNow ? `Set ${index + 1}, now` : `Set ${index + 1}, to do`}
            className={cn(
              "fw-press flex items-center justify-center rounded-inner px-2",
              landscape ? "min-h-11 flex-row gap-2" : "min-h-16 flex-col gap-0.5 py-2",
              isDone && "bg-primary-700 text-white",
              isNow && "bg-surface text-ink ring-2 ring-inset ring-primary-500",
              !isDone && !isNow && "bg-surface/70 text-ink-muted ring-1 ring-inset ring-hairline",
            )}
          >
            <span className="font-heading text-[26px] leading-none">{index + 1}</span>
            <span className={cn("text-[13px]", isDone ? "text-white/90" : "text-ink-muted")}>{isDone ? "Done" : isNow ? "Now" : "To do"}</span>
          </button>
        );
      })}
    </div>
  );

  const weightStepper = exercise && tracksWeight && !isTimed(exercise) && (
    <Stepper
      label={`Weight for ${nameOf(exercise)}`}
      value={setWeight.show(state.weights[exercise.id] ?? 0)}
      onChange={(value) => update((current) => ({ ...current, weights: { ...current.weights, [exercise.id]: setWeight.toLb(value) } }))}
      min={0}
      max={setWeight.unit === "kg" ? 270 : 600}
      step={setWeight.unit === "kg" ? 2.5 : 5}
      unit={setWeight.unit}
      repeat
      typed
      className={desktop ? undefined : "flex w-full justify-between"}
    />
  );

  const currentReps = exercise && !isTimed(exercise) ? repsFor(state, exercise, setIndex) : undefined;
  const repsStepper = exercise && currentReps !== undefined && (
    <Stepper
      label={`Reps for set ${setIndex + 1} of ${nameOf(exercise)}`}
      value={currentReps}
      onChange={(value) => update((current) => setReps(current, exercise.id, setIndex, value))}
      min={0}
      max={100}
      unit="reps"
      repeat
      typed
      className={desktop ? undefined : "flex w-full justify-between"}
    />
  );
  const repsRow = repsStepper && (
    <div
      className={cn(
        "flex items-center justify-between gap-3",
        desktop && "rounded-full bg-surface py-1 pl-5 pr-1 ring-1 ring-inset ring-hairline-strong",
      )}
    >
      <span className="shrink-0 text-[15px] text-ink-muted">Set {setIndex + 1}</span>
      <div className={cn("min-w-0", !desktop && "flex-1")}>{repsStepper}</div>
    </div>
  );

  const noteButton = exercise && (
    <button
      type="button"
      onClick={() => setNoteOpen(true)}
      aria-label={state.notes[exercise.id] ? `Edit note for ${nameOf(exercise)}` : `Add a note for ${nameOf(exercise)}`}
      className={cn(buttonBaseStyles, buttonVariantStyles.secondary, landscape ? "relative size-11 shrink-0" : "relative size-12 shrink-0")}
    >
      <Pencil aria-hidden="true" className="size-5" strokeWidth={2} />
      {state.notes[exercise.id] ? <span aria-hidden="true" className="absolute right-2 top-2 size-2 rounded-full bg-primary-500" /> : null}
    </button>
  );

  const swapButton = exercise && !isTimed(exercise) && (
    <button
      type="button"
      onClick={() => setSwapFor(exercise)}
      aria-label={`Swap ${nameOf(exercise)}`}
      className={cn(buttonBaseStyles, buttonVariantStyles.secondary, landscape ? "size-11 shrink-0" : "size-12 shrink-0")}
    >
      <ArrowLeftRight aria-hidden="true" className="size-5" strokeWidth={2} />
    </button>
  );

  const formButton = exercise && (
    <button
      type="button"
      onClick={() => setFormOpen(true)}
      aria-label={`Form for ${nameOf(exercise)}`}
      className={cn(buttonBaseStyles, buttonVariantStyles.secondary, "absolute bottom-3 right-3 min-h-11 gap-2 px-4 text-[15px] shadow-e2")}
    >
      <ImageIcon aria-hidden="true" className="size-4" strokeWidth={2.2} />
      Form
    </button>
  );

  const moveHeading = exercise && (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-primary-700">
          Move {(exerciseIndex ?? 0) + 1} of {plan.length}
        </p>
        <h2 className={cn("mt-0.5 font-heading leading-tight text-ink", landscape ? "text-[22px]" : "text-[28px]")}>{nameOf(exercise)}</h2>
      </div>
      <p className={cn("shrink-0 text-right", landscape && "flex items-baseline gap-1")}>
        <span className={cn("block font-heading leading-none text-ink", landscape ? "text-[26px]" : "text-[32px]")}>{isTimed(exercise) ? exercise.time : exercise.reps}</span>
        {!isTimed(exercise) && <span className="mt-1 block text-[13px] text-ink-muted">reps</span>}
      </p>
    </div>
  );

  const restPanel = state.rest && (
    <div className="flex flex-col items-center gap-3 text-center">
      <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-violet-700">Rest</p>
      <Ring
        value={restSecondsLeft}
        target={state.rest.seconds}
        label={`Rest, ${restSecondsLeft} seconds left`}
        color="var(--color-violet-500)"
        className={landscape ? "size-32" : "size-48"}
      >
        <span className={cn("font-heading leading-none text-ink", landscape ? "text-[32px]" : "text-[44px]")}>{formatClock(restSecondsLeft * 1000)}</span>
        <span className="mt-1 text-[13px] text-ink-muted">of {formatClock(state.rest.seconds * 1000)}</span>
      </Ring>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={() => update((current) => adjustRest(current, -15))}>
          -15 sec
        </Button>
        <Button variant="secondary" onClick={() => update((current) => adjustRest(current, 15))}>
          +15 sec
        </Button>
      </div>
      {restExercise && (
        <p className="text-sm text-ink-muted">
          Set {state.rest.setIndex + 1} of {nameOf(restExercise)} logged
          {restSet?.reps !== undefined ? `, ${restSet.reps} reps` : ""}
          {restWeight ? (
            <>
              {" "}
              at <strong className="font-bold text-ink">{setWeight.show(restWeight)} {setWeight.unit}</strong>
            </>
          ) : null}
          .
        </p>
      )}
      <Button variant="ghost" onClick={undoLastSet}>
        <Undo2 aria-hidden="true" className="size-4" strokeWidth={2.2} />
        Undo set {state.rest.setIndex + 1}
      </Button>
    </div>
  );

  const allDone = !exercise && (
    <div className="flex flex-col items-center gap-2 py-6 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-primary-700 text-white">
        <Check aria-hidden="true" className="size-6" strokeWidth={2.6} />
      </span>
      <h2 className="font-heading text-[26px] text-ink">Every set is done</h2>
      <p className="text-sm text-ink-muted">Finish to log it and say how you feel.</p>
    </div>
  );

  const nextRow = nextUp && (
    <div className="flex items-center gap-3 rounded-card border border-hairline bg-surface p-3 shadow-e1">
      <span className="relative size-12 shrink-0 overflow-hidden rounded-inner">
        <ExercisePhoto name={nameOf(nextUp.item)} label="" className="absolute inset-0" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] text-ink-muted">{nextUp.title}</span>
        <span className="block truncate text-[16px] font-semibold text-ink">{nextUp.label}</span>
      </span>
      {resting && !isTimed(nextUp.item) ? (
        <span className="font-heading text-[22px] text-ink">{nextUp.item.reps}</span>
      ) : (
        <Amount exercise={nextUp.item} className="text-[22px]" />
      )}
    </div>
  );

  const remainingChips = remaining.length > 0 && (
    <div className="flex min-w-0 items-center gap-2">
      <span className="shrink-0 text-[13px] text-ink-muted">Remaining</span>
      {remaining.slice(0, 2).map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => {
            setFocusId(item.id);
            skipRest();
          }}
          className="fw-press inline-flex min-h-11 min-w-0 items-center rounded-full bg-surface px-3 text-[13px] font-bold text-ink ring-1 ring-inset ring-hairline-strong"
        >
          <span className="truncate">{nameOf(item)}</span>
        </button>
      ))}
      {remaining.length > 2 && (
        <span className="inline-flex min-h-8 shrink-0 items-center rounded-full bg-surface px-3 text-[13px] font-bold text-ink ring-1 ring-inset ring-hairline">
          +{remaining.length - 2}
        </span>
      )}
    </div>
  );

  const restHint = exercise && !resting && !isTimed(exercise) && /\d/.test(exercise.rest) && (
    <p className="flex items-center gap-2.5 text-[13px] text-ink-muted">
      <Timer aria-hidden="true" className="size-4 shrink-0 text-ink" strokeWidth={2} />A {exercise.rest} rest timer starts when you tap Done.
    </p>
  );

  const finishButton = (
    <Button variant="secondary" size="lg" onClick={openFinish} className={cn("px-6 text-[16px]", landscape ? "min-h-11" : "min-h-14")}>
      Finish
    </Button>
  );

  const primaryButton = (
    <Button
      size="lg"
      onClick={resting ? skipRest : exercise ? doneSet : openFinish}
      disabled={paused && !resting && Boolean(exercise)}
      className={cn("flex-1 text-[17px]", landscape ? "min-h-11" : "min-h-14")}
    >
      {resting ? (
        <SkipForward aria-hidden="true" className="size-5" strokeWidth={2.2} />
      ) : exercise ? (
        <Check aria-hidden="true" className="size-5" strokeWidth={2.6} />
      ) : null}
      {primaryLabel}
    </Button>
  );

  const sheets = (
    <>
      <Sheet open={formOpen && Boolean(exercise)} onOpenChange={setFormOpen} eyebrow="Form" title={exercise ? nameOf(exercise) : "Form"} closeLabel="Close form">
        {exercise && (
          <MoveDetail
            exercise={exercise}
            name={nameOf(exercise)}
            index={exerciseIndex ?? 0}
            count={plan.length}
            equipment={workout.equipment}
            titled={false}
          />
        )}
      </Sheet>
      <Sheet
        open={noteOpen && Boolean(exercise)}
        onOpenChange={setNoteOpen}
        eyebrow="Note"
        title={exercise ? nameOf(exercise) : "Note"}
        closeLabel="Close note"
        actions={
          <Button onClick={() => setNoteOpen(false)} className="w-full">
            Save note
          </Button>
        }
      >
        {exercise && <NoteField exercise={exercise} state={state} update={update} label={`Note for ${nameOf(exercise)}`} />}
      </Sheet>
      <SwapSheet
        exercise={swapFor}
        current={swapFor ? nameOf(swapFor) : ""}
        planNames={plan.map(nameOf)}
        onClose={() => setSwapFor(null)}
        onPick={(name) => {
          if (!swapFor) return;
          const target = swapFor;
          update((current) => {
            const swaps = { ...current.swaps };
            if (name === target.name) delete swaps[target.id];
            else swaps[target.id] = name;
            return { ...current, swaps };
          });
          setSwapFor(null);
        }}
      />
      <FinishSheet
        open={finishOpen}
        onOpenChange={setFinishOpen}
        workout={workout}
        plan={plan}
        state={state}
        now={now}
        nameOf={nameOf}
        soreness={soreness}
        setSoreness={setSoreness}
        onLog={logSession}
        error={logError}
        canSave={Boolean(scope)}
      />
    </>
  );

  if (desktop) {
    return (
      <div className="px-9 pt-8">
        <div className="flex items-start justify-between gap-6">
          <div className="min-w-0">
            <Link href={workoutHref(workout.id)} className="inline-flex min-h-11 items-center gap-2 text-[15px] font-bold text-primary-700">
              <ArrowLeft aria-hidden="true" className="size-4" strokeWidth={2.4} />
              Workout preview
            </Link>
            <p className="mt-3 text-[11px] font-bold uppercase tracking-[0.16em] text-primary-700">Live workout</p>
            <h1 className="font-heading text-[44px] leading-tight text-ink">{workout.title}</h1>
          </div>
          <div className="flex items-center gap-4 pt-14">
            <div className="text-right">
              <p className="font-heading text-[44px] leading-none text-ink">
                <span className="sr-only">Elapsed </span>
                {clock}
              </p>
              <div className="mt-1">{progressLine}</div>
            </div>
            {pauseButton(true)}
          </div>
        </div>
        <div className="mt-5 grid grid-cols-[minmax(0,0.85fr)_minmax(0,1.9fr)] items-start gap-7">
          <div className="flex flex-col gap-3">
            {segments}
            <ol className="overflow-hidden rounded-card border border-hairline bg-surface shadow-e2">
              {plan.map((item, index) => {
                const count = doneSets(state, item);
                const complete = count >= setCount(item);
                const current = index === exerciseIndex;
                const weight = state.weights[item.id];
                return (
                  <li key={item.id} className={cn("border-b border-hairline-soft last:border-0", current && "bg-mint-block")}>
                    <button
                      type="button"
                      disabled={complete}
                      onClick={() => {
                        setFocusId(item.id);
                        skipRest();
                      }}
                      aria-current={current ? "step" : undefined}
                      className="flex min-h-16 w-full items-center gap-3.5 px-4 py-3 text-left disabled:cursor-default"
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "flex size-6 shrink-0 items-center justify-center rounded-full ring-2 ring-inset",
                          complete ? "bg-primary-700 text-white ring-primary-700" : current ? "ring-primary-500" : "ring-hairline-strong",
                        )}
                      >
                        {complete && <Check className="size-3.5" strokeWidth={3} />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[16px] font-semibold text-ink">{nameOf(item)}</span>
                        <span className="block text-[13px] text-ink-muted">
                          {complete
                            ? "Done"
                            : count > 0
                              ? `${count} of ${setCount(item)} sets${weight ? ` · ${setWeight.show(weight)} ${setWeight.unit}` : ""}`
                              : isTimed(item)
                                ? item.time
                                : `Rest ${item.rest}`}
                        </span>
                      </span>
                      <Amount exercise={item} className="text-[20px]" />
                    </button>
                  </li>
                );
              })}
            </ol>
            <Button variant="secondary" size="lg" onClick={openFinish} className="min-h-12 w-full">
              Finish and log
            </Button>
          </div>
          <section aria-label={resting ? "Rest" : "Current move"} className="rounded-card border border-mint-line bg-mint-block p-4">
            {resting ? (
              <div className="flex flex-col items-center gap-4 py-6">
                {restPanel}
                <Button size="lg" onClick={skipRest} className="min-h-12 px-8">
                  <SkipForward aria-hidden="true" className="size-5" strokeWidth={2.2} />
                  Skip rest
                </Button>
              </div>
            ) : exercise ? (
              <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-5">
                <div>
                  <div className="relative aspect-[16/10] overflow-hidden rounded-inner">
                    <ExercisePhoto name={nameOf(exercise)} className="absolute inset-0" />
                  </div>
                  <ol className="mt-3 flex flex-col gap-2">
                    {getExerciseDiagram(nameOf(exercise)).cues.slice(0, 3).map((cue, index) => (
                      <li key={cue} className="flex items-start gap-2.5 text-[15px] text-ink">
                        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-surface text-[12px] font-bold">{index + 1}</span>
                        {cue}
                      </li>
                    ))}
                  </ol>
                </div>
                <div className="flex min-w-0 flex-col gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-primary-700">
                      Move {(exerciseIndex ?? 0) + 1} of {plan.length}
                    </p>
                    <h2 className="font-heading text-[30px] leading-tight text-ink">{nameOf(exercise)}</h2>
                    <p className="mt-1 text-[15px] text-ink-muted">
                      <span className="font-heading text-[28px] text-ink">{isTimed(exercise) ? exercise.time : exercise.reps}</span>
                      {isTimed(exercise) ? "" : " reps"} · rest {exercise.rest}
                    </p>
                  </div>
                  {setButtons}
                  {repsRow}
                  {weightStepper && (
                    <div className="flex items-center justify-between gap-3 rounded-full bg-surface py-1 pl-5 pr-1 ring-1 ring-inset ring-hairline-strong">
                      <span className="text-[15px] text-ink-muted">Weight</span>
                      {weightStepper}
                    </div>
                  )}
                  <NoteField exercise={exercise} state={state} update={update} label={`Note for ${nameOf(exercise)}`} placeholder="Note for this move" />
                  <Button size="lg" onClick={doneSet} disabled={paused} className="min-h-12 w-full text-[16px]">
                    <Check aria-hidden="true" className="size-5" strokeWidth={2.6} />
                    {primaryLabel}
                  </Button>
                  {!isTimed(exercise) && (
                    <Button variant="ghost" onClick={() => setSwapFor(exercise)} className="self-center">
                      <ArrowLeftRight aria-hidden="true" className="size-4" strokeWidth={2.2} />
                      Swap this move
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center pb-4">
                {allDone}
                <Button size="lg" onClick={openFinish}>
                  Finish and log
                </Button>
              </div>
            )}
          </section>
        </div>
        {sheets}
      </div>
    );
  }

  const header = (
    <div className="flex items-center gap-3">
      <Link
        href={workoutHref(workout.id)}
        aria-label="Back to workout preview. The session keeps its sets"
        className={cn(buttonBaseStyles, buttonVariantStyles.secondary, landscape ? "size-11 shrink-0" : "size-12 shrink-0")}
      >
        <ChevronDown aria-hidden="true" className="size-5" strokeWidth={2.4} />
      </Link>
      <div className={cn("min-w-0 flex-1", landscape && "flex items-baseline gap-3")}>
        <h1 className={cn("truncate font-sans text-[13px] font-normal text-ink-muted", landscape && "sr-only")}>{workout.title}</h1>
        <p className="font-heading text-[30px] leading-none text-ink">
          <span className="sr-only">Elapsed </span>
          {clock}
        </p>
        {landscape && progressLine}
      </div>
      {paused && <Tag variant="warning">Paused</Tag>}
      {pauseButton(false)}
    </div>
  );

  if (landscape) {
    return (
      <div className="-mb-(--fw-main-pad-bottom) grid grid-cols-[minmax(0,0.7fr)_minmax(0,1.2fr)] gap-4 px-4 pt-2 pb-2">
        <div className="relative min-h-60 overflow-hidden rounded-card">
          {exercise ? <ExercisePhoto name={nameOf(exercise)} className="absolute inset-0" /> : null}
          {formButton}
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          {header}
          {segments}
          {resting ? (
            <div className="rounded-card border border-mint-line bg-mint-block p-3">{restPanel}</div>
          ) : exercise ? (
            <>
              <div className="rounded-card border border-mint-line bg-mint-block p-3">
                {moveHeading}
                <div className="mt-2">{setButtons}</div>
              </div>
              <div className="flex items-center gap-2">
                {repsStepper && <div className="min-w-0 flex-1">{repsStepper}</div>}
                <div className="min-w-0 flex-1">{weightStepper}</div>
                {noteButton}
                {swapButton}
              </div>
            </>
          ) : (
            allDone
          )}
          <div className="flex items-center gap-3">
            {finishButton}
            {primaryButton}
          </div>
        </div>
        {sheets}
      </div>
    );
  }

  return (
    <div className="flex min-h-full flex-col px-4 pt-2">
      {header}
      <div className="mt-3 flex flex-col gap-2">
        {segments}
        {progressLine}
      </div>
      <section aria-label={resting ? "Rest" : "Current move"} className="mt-4 rounded-card border border-mint-line bg-mint-block p-4">
        {resting ? (
          restPanel
        ) : exercise ? (
          <div className="flex flex-col gap-4">
            <div className="relative aspect-[16/9] overflow-hidden rounded-inner">
              <ExercisePhoto name={nameOf(exercise)} className="absolute inset-0" />
              {formButton}
            </div>
            {moveHeading}
            {setButtons}
            {repsRow}
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">{weightStepper}</div>
              {noteButton}
              {swapButton}
            </div>
          </div>
        ) : (
          allDone
        )}
      </section>
      <div className="mt-3 flex flex-col gap-3">
        {nextRow}
        {restHint}
        {remainingChips}
      </div>
      <div className="sticky bottom-0 z-20 mt-auto flex items-center gap-3 bg-page pb-2 pt-4 after:absolute after:inset-x-0 after:top-full after:h-(--fw-main-pad-bottom) after:bg-page after:content-['']">
        {finishButton}
        {primaryButton}
      </div>
      {sheets}
    </div>
  );
}

function NoteField({
  exercise,
  state,
  update,
  label,
  placeholder,
}: {
  exercise: WorkoutExercise;
  state: SessionState;
  update: Update;
  label: string;
  placeholder?: string;
}) {
  return (
    <textarea
      aria-label={label}
      placeholder={placeholder ?? "How did it feel? Anything to change next time?"}
      value={state.notes[exercise.id] ?? ""}
      onChange={(event) => {
        const text = event.target.value;
        update((current) => ({ ...current, notes: { ...current.notes, [exercise.id]: text } }));
      }}
      rows={placeholder ? 1 : 4}
      className="min-h-12 w-full resize-none rounded-[24px] bg-surface px-5 py-3 text-[16px] text-ink ring-1 ring-inset ring-hairline-strong placeholder:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
    />
  );
}

function FinishSheet({
  open,
  onOpenChange,
  workout,
  plan,
  state,
  now,
  nameOf,
  soreness,
  setSoreness,
  onLog,
  error,
  canSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workout: LiveWorkout;
  plan: WorkoutExercise[];
  state: SessionState;
  now: number;
  nameOf: (exercise: WorkoutExercise) => string;
  soreness: Partial<Record<SorenessArea, number>>;
  setSoreness: (next: Partial<Record<SorenessArea, number>>) => void;
  onLog: () => Promise<void>;
  error: string | null;
  canSave: boolean;
}) {
  const setWeight = useSetWeightUnit();
  const [saving, setSaving] = useState(false);
  const done = doneCount(state, plan);
  const total = totalSets(plan);
  const minutes = sessionMinutes(state, now || state.startedAt);
  const burn = sessionBurn(workout, minutes);
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      eyebrow="Session done"
      title={workout.title}
      closeLabel="Close summary"
      foot={
        <div className="flex w-full items-center gap-3">
          <Button variant="secondary" size="lg" onClick={() => onOpenChange(false)} className="min-h-12 px-6">
            Keep going
          </Button>
          <Button
            size="lg"
            loading={saving}
            disabled={done === 0 || !canSave}
            onClick={async () => {
              setSaving(true);
              await onLog();
              setSaving(false);
            }}
            className="min-h-12 flex-1"
          >
            <Check aria-hidden="true" className="size-5" strokeWidth={2.6} />
            {done === 0 ? "No sets to log" : `Log ${done} ${done === 1 ? "set" : "sets"}`}
          </Button>
        </div>
      }
    >
      <dl className="grid grid-cols-3 gap-2.5">
        {[
          { label: "Time", value: String(minutes), unit: "min" },
          { label: "Sets", value: String(done), unit: `of ${total}` },
          { label: "Est. burn", value: burn !== undefined ? String(burn) : "–", unit: burn !== undefined ? "kcal" : "" },
        ].map((stat) => (
          <div key={stat.label} className="flex min-w-0 flex-col-reverse rounded-inner border border-hairline bg-surface px-3 py-2.5">
            <dd className="whitespace-nowrap font-heading text-[24px] leading-tight text-ink">
              {stat.value}
              {stat.unit && <span className="ml-1 font-sans text-[12px] text-ink-muted">{stat.unit}</span>}
            </dd>
            <dt className="text-[13px] text-ink-muted">{stat.label}</dt>
          </div>
        ))}
      </dl>
      <ul className="mt-3 divide-y divide-hairline-soft overflow-hidden rounded-card border border-hairline bg-surface">
        {plan.map((item) => {
          const count = doneSets(state, item);
          const of = setCount(item);
          const top = Math.max(0, ...Array.from({ length: of }, (_, index) => state.sets[setKey(item.id, index)]?.weightLb ?? 0));
          return (
            <li key={item.id} className="flex min-h-12 items-center gap-3 px-4 py-2.5">
              <span className={cn("min-w-0 flex-1 truncate text-[15px] font-semibold", count ? "text-ink" : "text-ink-muted")}>{nameOf(item)}</span>
              {top > 0 && <span className="whitespace-nowrap text-[13px] text-ink-muted">{setWeight.show(top)} {setWeight.unit}</span>}
              {count > 0 && count < of && (
                <span className="whitespace-nowrap text-[13px] font-bold text-ink">
                  {count} of {of}
                </span>
              )}
              {count === 0 && <span className="text-[13px] text-ink-muted">Skipped</span>}
              <span className="flex gap-1" role="img" aria-label={`${count} of ${of} sets done`}>
                {Array.from({ length: of }, (_, index) => (
                  <span
                    key={index}
                    className={cn("h-1.5 w-4 rounded-full", setKey(item.id, index) in state.sets ? "bg-primary-500" : "bg-track")}
                  />
                ))}
              </span>
            </li>
          );
        })}
      </ul>
      <fieldset className="mt-5">
        <legend className="text-[17px] font-semibold text-ink">How sore are you now?</legend>
        <p className="mt-1 text-[13px] text-ink-muted">Feeds tomorrow&apos;s Recovery check. Skip if unsure.</p>
        <div className="mt-3 flex flex-col gap-2">
          {FINISH_AREAS.map((area) => (
            <div
              key={area}
              role="radiogroup"
              aria-label={`${AREA_LABEL[area]} soreness`}
              className="grid grid-cols-[3.25rem_repeat(4,minmax(0,1fr))] items-center gap-1.5"
            >
              <span className="text-[14px] text-ink-muted">{AREA_LABEL[area]}</span>
              {SORENESS_LEVELS.map((level) => {
                const checked = soreness[area] === level.value;
                return (
                  <button
                    key={level.label}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    onClick={() => {
                      const next = { ...soreness };
                      if (checked) delete next[area];
                      else next[area] = level.value;
                      setSoreness(next);
                    }}
                    className={cn(
                      "fw-press min-h-11 rounded-full px-1 text-[14px] font-bold ring-inset",
                      !checked && "bg-surface text-ink ring-1 ring-hairline-strong",
                      checked && level.value === 0 && "bg-primary-700 text-white ring-1 ring-primary-700",
                      checked && level.value > 0 && "bg-rose-50 text-rose-700 ring-2 ring-rose-500",
                    )}
                  >
                    {level.label}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </fieldset>
      {!canSave && <p className="mt-3 text-[13px] text-ink-muted">Checking your account before saving.</p>}
      {error && (
        <p role="alert" className="mt-3 rounded-inner border border-rose-100 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
          Not logged. {error}
        </p>
      )}
    </Sheet>
  );
}

function LoggedCard({
  logged,
  total,
  workoutId,
  onUndo,
  error,
}: {
  logged: Logged;
  total: number;
  workoutId: string;
  onUndo: () => void;
  error: string | null;
}) {
  const sets = logged.entry.exercises?.reduce((sum, item) => sum + (item.sets ?? 0), 0) ?? 0;
  const areas = FINISH_AREAS.filter((area) => logged.soreness[area] !== undefined);
  return (
    <section aria-labelledby="workout-logged-title" className="rounded-card border border-mint-line bg-mint-block p-4">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-700 text-white">
          <Check aria-hidden="true" className="size-5" strokeWidth={2.8} />
        </span>
        <div className="min-w-0 flex-1" role="status">
          <h1 id="workout-logged-title" className="font-sans text-[17px] font-bold text-ink">
            Workout logged
          </h1>
          <p className="text-[13px] text-ink-muted">
            {sets} of {total} sets · {logged.entry.durationMin} min
            {logged.entry.calories !== undefined ? ` · ${logged.entry.calories} kcal est.` : ""}
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={onUndo}>
          Undo
        </Button>
      </div>
      {areas.length > 0 && (
        <div className="mt-3">
          <div className="flex flex-wrap gap-2">
            {areas.map((area) => {
              const value = logged.soreness[area] ?? 0;
              return (
                <Tag key={area} variant={value > 0 ? "alert" : "neutral"}>
                  {AREA_LABEL[area]} {sorenessWord(value)}
                </Tag>
              );
            })}
          </div>
          <p className="mt-1.5 text-[13px] text-ink-muted">sent to Recovery</p>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-rose-700">
          Undo failed. {error}
        </p>
      )}
      <div className="mt-4 flex flex-col gap-2.5">
        <Link href="/app/log" className={cn(buttonBaseStyles, buttonVariantStyles.primary, buttonSizeStyles.lg, "min-h-12")}>
          <UtensilsCrossed aria-hidden="true" className="size-4" strokeWidth={2.2} />
          Log post-workout protein
        </Link>
        <div className="grid grid-cols-2 gap-2.5">
          <Link href="/app/fitness" className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.lg, "min-h-12")}>
            Open Activity
          </Link>
          <Link href={workoutHref(workoutId)} className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.lg, "min-h-12")}>
            Done
          </Link>
        </div>
      </div>
    </section>
  );
}
