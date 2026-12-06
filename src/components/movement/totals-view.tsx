"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Activity, ChevronRight, Footprints, Pencil, Plus, RefreshCw, Trash2, Dumbbell } from "lucide-react";
import { Tag } from "@/components/ui/badge";
import { Button, buttonBaseStyles, buttonSizeStyles, buttonVariantStyles } from "@/components/ui/button";
import { Ring } from "@/components/ui/ring";
import { Sheet } from "@/components/ui/sheet";
import { Stepper } from "@/components/patterns/stepper";
import { useUndoToast } from "@/components/ui/toast";
import { LogActivityCard } from "@/components/workouts/log-activity-card";
import {
  buildActivityLog,
  calculateFitnessTotals,
  daySteps,
  fitnessTargets,
  useActivitySource,
  type ActivityRecord,
} from "@/components/daily-detail/activity-log";
import type { WorkoutEntry } from "@/lib/coach/types";
import { useGoalContextStore } from "@/lib/use-goal-context";
import { initializeWorkoutLog, useWorkoutLog } from "@/lib/use-workout-log";
import { cn } from "@/lib/utils/cn";
import {
  MANUAL_ACTIVITY_OPTIONS,
  buildManualWorkoutEntry,
  estimateWorkoutCalories,
  formatSteps,
} from "@/lib/workout-estimates";
import { workouts as libraryWorkouts } from "@/lib/workout-library";
import { useLatestWeight } from "@/lib/latest-weight";
import { useReadiness } from "./use-readiness";
import { SampleTag } from "@/components/patterns/sample-tag";

const WALKING = MANUAL_ACTIVITY_OPTIONS.find((option) => option.id === "walking") ?? MANUAL_ACTIVITY_OPTIONS[0];
/** A low-cost session for an empty day; the Workouts hub has the fuller pick. */
const TODAYS_PICK = libraryWorkouts.find((workout) => workout.recoveryCost.toLowerCase().includes("low")) ?? libraryWorkouts[0];

const secondarySm = cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.sm);

function sourceTag(record: ActivityRecord) {
  if (record.source === "Planned") return <Tag variant="neutral" size="sm" className="ring-1 ring-inset ring-hairline-strong">Planned</Tag>;
  if (record.source === "Estimated") return <Tag variant="warning" size="sm">Estimated</Tag>;
  return <Tag variant="success" size="sm">Logged</Tag>;
}

function KindIcon({ record }: { record: ActivityRecord }) {
  const Icon = record.icon;
  const planned = record.source === "Planned";
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-11 shrink-0 items-center justify-center rounded-full",
        planned ? "bg-surface text-ink ring-1 ring-inset ring-hairline-strong" : "bg-teal-50 text-teal-700",
      )}
    >
      <Icon className="size-5" strokeWidth={2} />
    </span>
  );
}

export function TotalsView() {
  const source = useActivitySource();
  const { logState, persistence, workouts } = source;
  const { addWorkout, removeWorkout, updateWorkout } = useWorkoutLog();
  const activityLog = useMemo(() => buildActivityLog(source), [source]);
  const totals = useMemo(() => calculateFitnessTotals(activityLog), [activityLog]);
  const goalContext = useGoalContextStore();
  const steps = daySteps(source, goalContext.integrationSummary);
  const { readiness, basisLine } = useReadiness();
  const { weight } = useLatestWeight();
  const walkKcal = estimateWorkoutCalories({ met: WALKING.met, minutes: 30, weightKg: weight?.kg });
  const { showUndo, undoToast } = useUndoToast();
  const [openId, setOpenId] = useState<string | null>(null);
  // A row opened near the bottom of a phone would put its actions under the tab bar.
  useEffect(() => {
    if (openId) document.getElementById(`row-actions-${openId}`)?.scrollIntoView({ block: "nearest" });
  }, [openId]);
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<WorkoutEntry | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  const byId = useMemo(() => new Map(workouts.map((entry) => [entry.id, entry])), [workouts]);
  const recentNames = useMemo(() => [...workouts].reverse().map((entry) => entry.name), [workouts]);
  const planned = activityLog.filter((record) => record.source === "Planned");

  const addWithUndo = async (entry: WorkoutEntry) => {
    setError(null);
    const result = await addWorkout(entry);
    if (result.ok) {
      showUndo(`${entry.name}, ${entry.durationMin} min added`, () => {
        void removeWorkout(entry.id).then((undone) => !undone.ok && setError(undone.error));
      });
    } else {
      setError(result.error);
    }
    return result;
  };

  const deleteWithUndo = async (entry: WorkoutEntry) => {
    setError(null);
    const result = await removeWorkout(entry.id);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setOpenId(null);
    showUndo(`${entry.name}, ${entry.durationMin} min removed`, () => {
      void addWorkout(entry).then((restored) => !restored.ok && setError(restored.error));
    });
  };

  const retry = () => {
    setRetrying(true);
    void initializeWorkoutLog(true).finally(() => setRetrying(false));
  };

  const rings = [
    { label: "Active burn", value: totals.calories, target: fitnessTargets.activeCalories, unit: "kcal", color: "var(--color-teal-500)", shown: String(totals.calories) },
    { label: "Training", value: totals.minutes, target: fitnessTargets.minutes, unit: "min", color: "var(--color-teal-500)", shown: String(totals.minutes) },
  ];

  const ringBlock = (
    <section aria-labelledby="today-so-far" className="rounded-card border border-hairline bg-surface p-4 shadow-e2 md:p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="today-so-far" className="font-heading text-[22px] text-ink">
          Today so far
        </h2>
        <Tag variant="warning">{steps?.origin === "device" ? steps.sourceLabel : "Estimated"}</Tag>
      </div>
      <ul className="mt-4 grid grid-cols-3 gap-2">
        {rings.map((ring) => (
          <li key={ring.label} className="flex min-w-0 flex-col items-center text-center">
            <Ring value={ring.value} target={ring.target} label={`${ring.label} ${ring.shown} of ${ring.target} ${ring.unit}`} color={ring.color} className="size-[88px] min-[360px]:size-24">
              <span className="font-heading text-[22px] leading-none text-ink">{ring.shown}</span>
              <span className="mt-0.5 text-[11px] font-semibold text-ink-muted">{ring.unit}</span>
            </Ring>
            <span className="mt-2 text-[14px] font-bold text-ink">{ring.label}</span>
            <span className="text-[13px] text-ink-muted">
              {ring.value >= ring.target ? "Target met" : `${ring.target - ring.value} ${ring.unit} left`}
            </span>
          </li>
        ))}
        <li className="flex min-w-0 flex-col items-center text-center">
          <Ring
            value={steps?.steps ?? 0}
            target={fitnessTargets.steps}
            label={steps ? `Steps ${steps.steps} of ${fitnessTargets.steps}` : "Steps not known"}
            color="var(--color-primary-500)"
            className="size-[88px] min-[360px]:size-24"
          >
            <span className="font-heading text-[22px] leading-none text-ink">{steps ? formatSteps(steps.steps) : "–"}</span>
            <span className="mt-0.5 text-[11px] font-semibold text-ink-muted">steps</span>
          </Ring>
          <span className="mt-2 text-[14px] font-bold text-ink">Steps</span>
          <span className="text-[13px] text-ink-muted">
            {steps
              ? steps.steps >= fitnessTargets.steps
                ? "Target met"
                : `${(fitnessTargets.steps - steps.steps).toLocaleString("en-US")} left`
              : "Log a walk or connect"}
          </span>
        </li>
      </ul>
      {planned.length > 0 && (
        <p className="mt-3 text-center text-[13px] text-ink-muted">
          Planned {planned.map((record) => record.title.toLowerCase()).join(" and ")} add about {totals.plannedCalories} kcal and{" "}
          {totals.plannedMinutes} min later.
        </p>
      )}
      {steps?.origin === "estimated" && (
        <p className="mt-2 text-center text-[12px] text-ink-muted">{steps.sourceLabel}.</p>
      )}
    </section>
  );

  const readinessRow = (
    <Link
      href="/app/recovery"
      className="fw-press flex min-h-16 items-center gap-3 rounded-card border border-hairline bg-surface p-3.5 shadow-e1 hover:border-primary-200"
    >
      <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-violet-50 font-heading text-[22px] text-violet-700">
        {readiness ? readiness.score : "?"}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-bold text-ink">
          {readiness ? `Readiness ${readiness.score} of 100 · estimate` : "Readiness needs a check-in"}
        </span>
        <span className="block text-[13px] text-ink-muted">
          {readiness ? `${readiness.verdict}. ${basisLine ?? ""}` : "Add sleep, water or soreness to see it."}
        </span>
      </span>
      <span className={cn(secondarySm, "hidden shrink-0 md:inline-flex")}>
        Recovery
        <ChevronRight aria-hidden="true" className="size-4" strokeWidth={2.2} />
      </span>
      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-ink md:hidden" strokeWidth={2} />
    </Link>
  );

  const row = (record: ActivityRecord) => {
    const entry = byId.get(record.id);
    const open = openId === record.id;
    const isPlanned = record.source === "Planned";
    const minutes = Number.parseInt(record.duration, 10);
    const summary = (
      <>
        <KindIcon record={record} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-semibold text-ink">{record.title}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[13px] text-ink-muted">
            {record.time} · {sourceTag(record)}
            {!entry && <SampleTag />}
          </span>
        </span>
      </>
    );
    return (
      <li key={record.id} className={cn("border-b border-hairline-soft last:border-0", open && "bg-mint-block")}>
        {isPlanned ? (
          <div className="flex min-h-16 items-center gap-3 px-4 py-3">
            {summary}
            {record.workoutHref && (
              <Link href={`${record.workoutHref}/live`} className={cn(secondarySm, "shrink-0 px-4")}>
                Start
              </Link>
            )}
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setOpenId(open ? null : record.id)}
              aria-expanded={open}
              aria-label={`${record.title}, ${record.duration}${record.calories ? `, ${record.calories} kcal` : ""}. Show actions`}
              className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left"
            >
              {summary}
              <span className="shrink-0 text-right">
                <span className="block font-heading text-[20px] leading-tight text-ink">
                  {Number.isFinite(minutes) ? minutes : record.duration}
                  <span className="ml-1 font-sans text-[13px] text-ink-muted">min</span>
                </span>
                {record.calories > 0 && <span className="block text-[13px] font-semibold text-teal-700">{record.calories} kcal</span>}
              </span>
            </button>
            {open && (
              <div id={`row-actions-${record.id}`} className="flex scroll-mb-32 flex-wrap gap-2 px-4 pb-3 pl-[72px] lg:scroll-mb-4">
                {entry && (
                  <Button variant="secondary" size="sm" onClick={() => setEditing(entry)}>
                    <Pencil aria-hidden="true" className="size-4" strokeWidth={2.2} />
                    Edit
                  </Button>
                )}
                {record.workoutHref && (
                  <Link href={record.workoutHref} className={secondarySm}>
                    Open
                  </Link>
                )}
                {entry && (
                  <button
                    type="button"
                    onClick={() => void deleteWithUndo(entry)}
                    aria-label={`Delete ${record.title}`}
                    className={cn(buttonBaseStyles, buttonSizeStyles.sm, "bg-surface text-accent-700 ring-1 ring-inset ring-hairline-strong hover:bg-accent-50")}
                  >
                    <Trash2 aria-hidden="true" className="size-4" strokeWidth={2.2} />
                    Delete
                  </button>
                )}
                {!entry && <p className="self-center text-[13px] text-ink-muted">Sample row. Nothing to change.</p>}
              </div>
            )}
          </>
        )}
      </li>
    );
  };

  const emptyStarts = (
    <section aria-labelledby="nothing-logged" className="rounded-card border-[1.5px] border-dashed border-mint-line bg-mint-block p-4">
      <div className="flex items-center gap-3">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-surface text-primary-700 shadow-e1">
          <Activity aria-hidden="true" className="size-5" strokeWidth={2.2} />
        </span>
        <div className="min-w-0">
          <h2 id="nothing-logged" className="font-heading text-[22px] leading-tight text-ink">
            Nothing logged yet today
          </h2>
          <p className="text-[14px] text-ink-muted">Pick one and it lands here.</p>
        </div>
      </div>
      <ul className="mt-3 flex flex-col gap-2.5">
        <li className="flex min-h-16 items-center gap-3 rounded-inner bg-surface px-3.5 py-3">
          <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700">
            <Footprints className="size-5" strokeWidth={2} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-bold text-ink">Walk 30 min</span>
            <span className="block text-[13px] text-ink-muted">{walkKcal === undefined ? "Add your weight for a burn estimate" : `About ${walkKcal} kcal`}</span>
          </span>
          <Button
            onClick={() => void addWithUndo(buildManualWorkoutEntry({ option: WALKING, minutes: 30, calories: walkKcal }))}
            aria-label="Add a 30 minute walk"
          >
            Add
          </Button>
        </li>
        <li className="flex min-h-16 items-center gap-3 rounded-inner bg-surface px-3.5 py-3">
          <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700">
            <Dumbbell className="size-5" strokeWidth={2} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[16px] font-bold text-ink">{TODAYS_PICK.title}</span>
            <span className="block text-[13px] text-ink-muted">Today&apos;s pick · {TODAYS_PICK.duration}</span>
          </span>
          <Link href={`/app/workouts/${TODAYS_PICK.id}/live`} className={cn(secondarySm, "px-4")} aria-label={`Start ${TODAYS_PICK.title}`}>
            Start
          </Link>
        </li>
        <li>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="fw-press flex min-h-16 w-full items-center gap-3 rounded-inner bg-surface px-3.5 py-3 text-left"
          >
            <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700">
              <Plus className="size-5" strokeWidth={2} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[16px] font-bold text-ink">Something else</span>
              <span className="block text-[13px] text-ink-muted">{MANUAL_ACTIVITY_OPTIONS.length} activities with a burn estimate</span>
            </span>
            <ChevronRight aria-hidden="true" className="size-5 text-ink" strokeWidth={2} />
          </button>
        </li>
      </ul>
    </section>
  );

  const activitySection = (
    <section aria-labelledby="todays-activity" id="edit-activity" className="scroll-mt-24">
      <div className="flex items-center justify-between gap-3">
        <h2 id="todays-activity" className="font-heading text-[22px] text-ink">
          Today&apos;s activity
        </h2>
        {logState === "ready" && activityLog.length > 0 && (
          <Button onClick={() => setAddOpen(true)}>
            <Plus aria-hidden="true" className="size-4" strokeWidth={2.4} />
            Add
          </Button>
        )}
      </div>
      <div className="mt-3">
        {logState === "loading" ? (
          <p role="status" className="rounded-card border border-hairline bg-surface p-4 text-sm text-ink-muted">
            Loading your activity log...
          </p>
        ) : logState === "unavailable" ? (
          <div role="alert" className="rounded-card border border-hairline bg-surface p-4">
            <p className="text-[15px] font-bold text-ink">Activity log could not load</p>
            <p className="mt-1 text-sm text-ink-muted">{persistence.error ?? "Check your connection."}</p>
            <Button variant="secondary" size="sm" onClick={retry} loading={retrying} className="mt-3">
              <RefreshCw aria-hidden="true" className="size-4" strokeWidth={2.2} />
              Try again
            </Button>
          </div>
        ) : activityLog.length === 0 ? (
          emptyStarts
        ) : (
          <ul className="overflow-hidden rounded-card border border-hairline bg-surface shadow-e2">{activityLog.map(row)}</ul>
        )}
        {error && (
          <p role="alert" className="mt-3 rounded-inner border border-rose-100 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            Not saved. {error}
          </p>
        )}
      </div>
      {logState === "ready" && activityLog.length === 0 && (
        <div className="mt-5" aria-hidden="true">
          <p className="font-heading text-[20px] text-ink">Today&apos;s timeline</p>
          <ol className="mt-2 flex flex-col gap-3 text-[15px] text-ink-muted">
            {["Morning · walks and errands", "Afternoon · workouts you start here", "Evening · mobility and stretching"].map((line) => (
              <li key={line} className="flex items-center gap-3">
                <span className="size-6 shrink-0 rounded-full border-2 border-hairline-strong bg-surface" />
                {line}
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );

  return (
    <>
      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-8">
        <div className="flex min-w-0 flex-col gap-4 lg:order-2">
          {logState === "ready" && ringBlock}
          {readinessRow}
        </div>
        <div className="min-w-0 lg:order-1">{activitySection}</div>
      </div>
      <Sheet open={addOpen} onOpenChange={setAddOpen} eyebrow="Add to today" title="What did you do?" closeLabel="Close add activity">
        <LogActivityCard recentNames={recentNames} onAdd={addWithUndo} onAdded={() => setAddOpen(false)} search />
      </Sheet>
      <EditSheet
        entry={editing}
        onClose={() => setEditing(null)}
        onSave={async (patch) => {
          if (!editing) return;
          const before = { durationMin: editing.durationMin, calories: editing.calories, source: editing.source };
          const result = await updateWorkout(editing.id, { ...patch, source: "manual_edit" });
          if (!result.ok) {
            setError(result.error);
            return;
          }
          const id = editing.id;
          setEditing(null);
          showUndo(`${editing.name} updated`, () => {
            void updateWorkout(id, before).then((undone) => !undone.ok && setError(undone.error));
          });
        }}
      />
      {undoToast}
    </>
  );
}

function EditSheet({
  entry,
  onClose,
  onSave,
}: {
  entry: WorkoutEntry | null;
  onClose: () => void;
  onSave: (patch: { durationMin: number; calories: number }) => Promise<void>;
}) {
  const [draft, setDraft] = useState<{ id: string; minutes: number; calories: number } | null>(null);
  const current = entry && draft?.id === entry.id ? draft : entry ? { id: entry.id, minutes: entry.durationMin, calories: Math.round(entry.calories ?? 0) } : null;
  return (
    <Sheet
      open={entry !== null}
      onOpenChange={(open) => !open && onClose()}
      eyebrow="Edit activity"
      title={entry?.name ?? "Activity"}
      closeLabel="Close edit"
      actions={
        <Button
          className="w-full"
          onClick={() => current && void onSave({ durationMin: Math.max(1, current.minutes), calories: Math.max(0, current.calories) })}
        >
          Save
        </Button>
      }
    >
      {current && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[15px] font-semibold text-ink">Minutes</span>
            <Stepper label="Minutes" value={current.minutes} onChange={(minutes) => setDraft({ ...current, minutes })} min={1} max={600} unit="min" repeat typed />
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-[15px] font-semibold text-ink">Calories</span>
            <Stepper label="Calories" value={current.calories} onChange={(calories) => setDraft({ ...current, calories })} min={0} max={5000} step={10} unit="kcal" repeat typed />
          </div>
        </div>
      )}
    </Sheet>
  );
}
