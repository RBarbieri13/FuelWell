"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  Bike,
  Dumbbell,
  Ellipsis,
  Footprints,
  Info,
  Plus,
  Route,
  Waves,
  Wind,
  type LucideIcon,
} from "lucide-react";
import { Stepper } from "@/components/patterns/stepper";
import { Button } from "@/components/ui/button";
import type { WorkoutEntry } from "@/lib/coach/types";
import type { MutationResult } from "@/lib/use-day-log";
import { cn } from "@/lib/utils/cn";
import {
  MANUAL_ACTIVITY_OPTIONS,
  PROFILE_WEIGHT_LB,
  buildManualWorkoutEntry,
  estimateMinutesFromDistance,
  estimateWorkoutCalories,
  type ManualActivityOption,
} from "@/lib/workout-estimates";

const DEFAULT_TILES = ["walking", "biking", "strength-training", "running", "swimming"];
const PRESETS = [15, 30, 45, 60];
const ICONS: Record<string, LucideIcon> = {
  walking: Footprints,
  biking: Bike,
  "strength-training": Dumbbell,
  running: Wind,
  swimming: Waves,
};
const SHORT_LABEL: Record<string, string> = { "strength-training": "Strength" };

/**
 * Tile order for MOV-09: activities the user logged most recently first,
 * then the five defaults, five tiles in all.
 */
export function activityTileOrder(recentNames: readonly string[], options = MANUAL_ACTIVITY_OPTIONS) {
  const byLabel = new Map(options.map((option) => [option.label.toLowerCase(), option.id]));
  const ids: string[] = [];
  for (const name of recentNames) {
    const id = byLabel.get(name.toLowerCase());
    if (id && !ids.includes(id)) ids.push(id);
  }
  for (const id of DEFAULT_TILES) if (!ids.includes(id) && options.some((option) => option.id === id)) ids.push(id);
  return ids.slice(0, 5);
}

/**
 * Log activity (MOV-09): five tiles plus More, a minutes stepper with
 * presets, optional distance and a live burn estimate. Logging is one tap
 * and the caller shows Undo.
 */
export function LogActivityCard({
  recentNames,
  onAdd,
  onAdded,
  heading,
  className,
}: {
  recentNames: readonly string[];
  onAdd: (entry: WorkoutEntry) => Promise<MutationResult<WorkoutEntry>>;
  onAdded?: (entry: WorkoutEntry) => void;
  /** Visible card heading; omit inside a sheet that already names it. */
  heading?: React.ReactNode;
  className?: string;
}) {
  const tiles = useMemo(() => activityTileOrder(recentNames), [recentNames]);
  const [activityId, setActivityId] = useState(tiles[0] ?? MANUAL_ACTIVITY_OPTIONS[0].id);
  const [showMore, setShowMore] = useState(false);
  const [minutes, setMinutes] = useState(30);
  const [distance, setDistance] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const option: ManualActivityOption =
    MANUAL_ACTIVITY_OPTIONS.find((activity) => activity.id === activityId) ?? MANUAL_ACTIVITY_OPTIONS[0];
  const distanceNumber = Number.parseFloat(distance);
  const distanceMinutes = estimateMinutesFromDistance(option, Number.isFinite(distanceNumber) ? distanceNumber : 0);
  const resolvedMinutes = distanceMinutes > 0 ? distanceMinutes : minutes;
  const calories = estimateWorkoutCalories({ met: option.met, minutes: resolvedMinutes });
  const shownTiles = tiles.includes(option.id) ? tiles : [...tiles.slice(0, 4), option.id];
  const others = MANUAL_ACTIVITY_OPTIONS.filter((activity) => !shownTiles.includes(activity.id));
  const label = (activity: ManualActivityOption) => SHORT_LABEL[activity.id] ?? activity.label;

  const tileClass = (on: boolean) =>
    cn(
      "fw-press flex min-h-[76px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-[18px] px-1.5 py-2 text-[13px] font-bold leading-tight transition-colors",
      on
        ? "bg-primary-700 text-white"
        : "bg-surface text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50",
    );

  const add = async () => {
    if (resolvedMinutes <= 0 || isSaving) return;
    setIsSaving(true);
    setSaveError(null);
    const entry = buildManualWorkoutEntry({
      option,
      minutes: resolvedMinutes,
      distanceMiles: Number.isFinite(distanceNumber) && distanceNumber > 0 ? distanceNumber : undefined,
      calories,
    });
    const result = await onAdd(entry);
    setIsSaving(false);
    if (!result.ok) {
      setSaveError(result.error);
      return;
    }
    setDistance("");
    onAdded?.(entry);
  };

  return (
    <div id="custom-activity-planner" className={cn("flex min-w-0 flex-col gap-3", className)}>
      {heading && (
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="type-card-title text-[21px] text-ink">{heading}</h2>
          <span className="type-meta text-ink-muted">Recent first</span>
        </div>
      )}
      <div role="group" aria-label="Activity type" className="grid grid-cols-3 gap-2">
        {shownTiles.map((id) => {
          const activity = MANUAL_ACTIVITY_OPTIONS.find((item) => item.id === id)!;
          const Icon = ICONS[id] ?? Activity;
          const on = id === option.id;
          return (
            <button key={id} type="button" aria-pressed={on} onClick={() => setActivityId(id)} className={tileClass(on)}>
              <Icon aria-hidden="true" className="size-5" strokeWidth={2} />
              <span className="max-w-full truncate">{label(activity)}</span>
            </button>
          );
        })}
        <button
          type="button"
          aria-expanded={showMore}
          aria-controls="more-activities"
          onClick={() => setShowMore((open) => !open)}
          className={tileClass(false)}
        >
          <Ellipsis aria-hidden="true" className="size-5" strokeWidth={2} />
          <span>{others.length} more</span>
        </button>
      </div>
      {showMore && (
        <div id="more-activities" role="group" aria-label="More activities" className="flex flex-wrap gap-2">
          {others.map((activity) => (
            <button
              key={activity.id}
              type="button"
              aria-pressed={false}
              onClick={() => {
                setActivityId(activity.id);
                setShowMore(false);
              }}
              className="fw-press relative inline-flex h-10 items-center rounded-full bg-surface px-3.5 text-[13px] font-bold text-primary-800 ring-1 ring-inset ring-hairline-strong after:absolute after:inset-x-0 after:-inset-y-0.5 after:content-[''] hover:bg-primary-50"
            >
              {activity.label}
            </button>
          ))}
        </div>
      )}

      <Stepper
        label="Minutes"
        unit="min"
        value={minutes}
        onChange={(value) => {
          setMinutes(value);
          setDistance("");
        }}
        min={1}
        max={600}
        repeat
        className="flex w-full justify-between bg-page p-1.5"
      />
      <div role="group" aria-label="Minute presets" className="grid grid-cols-4 gap-2">
        {PRESETS.map((preset) => {
          const on = minutes === preset && distanceMinutes === 0;
          return (
            <button
              key={preset}
              type="button"
              aria-pressed={on}
              aria-label={`${preset} min`}
              onClick={() => {
                setMinutes(preset);
                setDistance("");
              }}
              className={cn(
                "fw-press relative h-10 rounded-full text-[13px] font-bold tabular-nums transition-colors after:absolute after:inset-x-0 after:-inset-y-0.5 after:content-['']",
                on ? "bg-primary-950 text-white" : "bg-surface text-ink ring-1 ring-inset ring-hairline-strong hover:bg-primary-50",
              )}
            >
              {preset}
            </button>
          );
        })}
      </div>

      <label className="flex h-12 min-w-0 items-center gap-2.5 rounded-full border border-hairline-strong bg-surface px-4 focus-within:border-primary-500 focus-within:ring-2 focus-within:ring-primary-500">
          <Route aria-hidden="true" className="size-[17px] shrink-0 text-ink-muted" strokeWidth={2} />
          <input
            type="number"
            inputMode="decimal"
            min={0}
            step="0.1"
            value={distance}
            onChange={(event) => setDistance(event.target.value)}
            placeholder="Distance in miles, optional"
            aria-label="Distance in miles"
            className="h-full min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-subtle focus-visible:outline-none!"
          />
      </label>

      <p className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-inner bg-page px-4 py-3" aria-live="polite">
        <span className="flex items-baseline gap-1.5">
          <span className="type-figure text-ink">{calories}</span>
          <span className="text-xs font-semibold text-ink-muted">active kcal</span>
        </span>
        <span className="text-xs text-ink-muted">
          Estimate from {resolvedMinutes} min at {PROFILE_WEIGHT_LB} lb
        </span>
      </p>

      <Button type="button" size="lg" loading={isSaving} onClick={add} className="w-full">
        {!isSaving && <Plus aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.4} />}
        {isSaving ? "Saving activity..." : `Add ${option.label.toLowerCase()}, ${resolvedMinutes} min`}
      </Button>
      {saveError && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-inner border border-accent-200 bg-accent-50 px-3.5 py-2.5 text-sm text-accent-700"
        >
          <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" strokeWidth={2} />
          <span className="min-w-0">{saveError}</span>
        </p>
      )}
    </div>
  );
}
