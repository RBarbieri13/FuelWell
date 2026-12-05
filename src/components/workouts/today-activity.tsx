"use client";

import { useState } from "react";
import Link from "next/link";
import { Info, Pencil, Repeat2, Save, Trash2, X } from "lucide-react";
import { Plate } from "@/components/patterns/plate";
import { Button } from "@/components/ui/button";
import type { WorkoutEntry } from "@/lib/coach/types";
import type { MutationResult } from "@/lib/use-day-log";
import { cn } from "@/lib/utils/cn";
import type { RepeatCandidate } from "@/lib/workout-history";
import { WorkoutPlate, liveWorkoutHref } from "./workout-cards";

const iconPill =
  "fw-press inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-surface ring-1 ring-inset ring-hairline-strong transition-colors";

const editFieldClass =
  "min-h-11 w-full min-w-0 rounded-full bg-surface px-3.5 text-base text-ink outline-none ring-1 ring-inset ring-hairline-strong focus-visible:ring-2 focus-visible:ring-primary-500";

function entryMeta(entry: WorkoutEntry) {
  const time = new Date(entry.loggedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const burn = entry.calories ? `${entry.calories} active kcal` : "burn not estimated";
  return entry.source === "manual_activity"
    ? `${entry.durationMin} min · ${burn} · ${time}`
    : `${entry.category} · ${entry.durationMin} min · ${burn} · ${time}`;
}

/**
 * Today's logged sessions (MOV-11). Edit and delete are icon pills; delete
 * acts at once and the caller offers Undo (DECISIONS call 5).
 */
export function TodayActivity({
  entries,
  onDelete,
  onUpdate,
  className,
}: {
  entries: readonly WorkoutEntry[];
  onDelete: (entry: WorkoutEntry) => Promise<MutationResult<void>>;
  onUpdate: (id: string, patch: Partial<WorkoutEntry>) => Promise<MutationResult<WorkoutEntry | null>>;
  className?: string;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editMinutes, setEditMinutes] = useState(0);
  const [editCalories, setEditCalories] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const sorted = [...entries].sort((a, b) => b.loggedAt.localeCompare(a.loggedAt));
  const total = entries.reduce((sum, entry) => sum + (entry.durationMin || 0), 0);

  if (entries.length === 0) return null;

  return (
    <section className={cn("min-w-0", className)} data-testid="logged-workouts" aria-labelledby="today-activity-heading">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id="today-activity-heading" className="type-card-title text-[21px] text-ink">
          Today
        </h2>
        <span className="type-meta text-ink-muted">
          {entries.length} logged · {total} min
        </span>
      </div>
      <ul className="divide-y divide-hairline-soft overflow-hidden rounded-card border border-hairline bg-surface shadow-e2">
        {sorted.map((entry) => (
          <li key={entry.id} className="px-4 py-3">
            {editingId === entry.id ? (
              <div className="flex flex-col gap-2.5">
                <p className="truncate text-[15px] font-bold text-ink">{entry.name}</p>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex min-w-0 flex-col gap-1">
                    <span className="text-xs font-semibold text-ink-muted">Minutes</span>
                    <input
                      type="number"
                      min={1}
                      value={editMinutes}
                      onChange={(event) => setEditMinutes(Number(event.target.value))}
                      className={editFieldClass}
                      aria-label="Edit workout minutes"
                    />
                  </label>
                  <label className="flex min-w-0 flex-col gap-1">
                    <span className="text-xs font-semibold text-ink-muted">Active kcal</span>
                    <input
                      type="number"
                      min={0}
                      value={editCalories}
                      onChange={(event) => setEditCalories(Number(event.target.value))}
                      className={editFieldClass}
                      aria-label="Edit workout calories"
                    />
                  </label>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    onClick={() => {
                      void onUpdate(entry.id, {
                        durationMin: Math.max(1, editMinutes),
                        calories: Math.max(0, editCalories),
                        source: "manual_edit",
                      });
                      setEditingId(null);
                    }}
                  >
                    <Save aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={2.4} />
                    Save
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => setEditingId(null)}>
                    <X aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={2.4} />
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-bold leading-snug text-ink">{entry.name}</p>
                  <p className="mt-0.5 text-xs leading-5 text-ink-muted">{entryMeta(entry)}</p>
                </div>
                <button
                  type="button"
                  aria-label={`Edit ${entry.name}`}
                  onClick={() => {
                    setEditingId(entry.id);
                    setEditMinutes(entry.durationMin);
                    setEditCalories(entry.calories ?? 0);
                  }}
                  className={cn(iconPill, "text-primary-700 hover:bg-primary-50")}
                >
                  <Pencil aria-hidden="true" className="size-4" strokeWidth={2.2} />
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${entry.name}`}
                  onClick={async () => {
                    setError(null);
                    const result = await onDelete(entry);
                    if (!result.ok) setError(result.error);
                  }}
                  className={cn(iconPill, "text-accent-700 hover:bg-accent-50")}
                >
                  <Trash2 aria-hidden="true" className="size-4" strokeWidth={2.2} />
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="mt-2 flex items-start gap-2 rounded-inner border border-accent-200 bg-accent-50 px-3.5 py-2.5 text-sm text-accent-700">
          <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" strokeWidth={2} />
          <span className="min-w-0">{error}</span>
        </p>
      )}
    </section>
  );
}

/** Do it again (MOV-11): library sessions reopen, logged activities log again in one tap. */
export function DoItAgain({
  candidates,
  onRepeat,
  className,
}: {
  candidates: readonly RepeatCandidate[];
  onRepeat: (entry: WorkoutEntry) => void;
  className?: string;
}) {
  if (candidates.length === 0) return null;
  return (
    <section className={cn("min-w-0", className)} aria-labelledby="do-it-again-heading">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id="do-it-again-heading" className="type-card-title text-[21px] text-ink">
          Do it again
        </h2>
        <span className="type-meta text-ink-muted">From your last 14 days</span>
      </div>
      <ul className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 [&::-webkit-scrollbar]:hidden">
        {candidates.map(({ key, entry, workout }) => (
          <li
            key={key}
            className="flex w-[46%] min-w-[150px] shrink-0 snap-start flex-col overflow-hidden rounded-card border border-hairline bg-surface shadow-e2 md:w-auto md:min-w-0"
          >
            <div className="relative aspect-[16/10] w-full overflow-hidden bg-mint-block">
              {workout ? (
                <WorkoutPlate workout={workout} />
              ) : (
                <Plate kind="workout" subject={entry.name} hints={{ type: entry.category, text: entry.category }} />
              )}
            </div>
            <div className="flex flex-1 flex-col gap-2.5 p-3">
              <h3 className="line-clamp-2 text-[15px] font-bold leading-snug text-ink">{entry.name}</h3>
              {workout ? (
                <Link
                  href={liveWorkoutHref(workout.id)}
                  aria-label={`Start ${entry.name} again`}
                  className="fw-press mt-auto inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-surface text-sm font-bold text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50"
                >
                  <Repeat2 aria-hidden="true" className="size-4" strokeWidth={2.2} />
                  Again
                </Link>
              ) : (
                <button
                  type="button"
                  aria-label={`Log ${entry.name}, ${entry.durationMin} min again`}
                  onClick={() => onRepeat(entry)}
                  className="fw-press mt-auto inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-surface text-sm font-bold text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50"
                >
                  <Repeat2 aria-hidden="true" className="size-4" strokeWidth={2.2} />
                  Again
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
