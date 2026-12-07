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
  Search,
  Waves,
  Wind,
  type LucideIcon,
} from "lucide-react";
import { Stepper } from "@/components/patterns/stepper";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { useLatestWeight } from "@/lib/latest-weight";
import { useUnits } from "@/components/settings/use-units";
import type { WorkoutEntry } from "@/lib/coach/types";
import type { MutationResult } from "@/lib/use-day-log";
import { cn } from "@/lib/utils/cn";
import {
  MANUAL_ACTIVITY_OPTIONS,
  buildManualWorkoutEntry,
  distanceUnitFor,
  estimateMinutesFromDistance,
  estimateWorkoutCalories,
  milesFromDistance,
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

function withinOneEdit(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
      continue;
    }
    edits += 1;
    if (edits > 1) return false;
    if (a.length > b.length) i += 1;
    else if (b.length > a.length) j += 1;
    else {
      i += 1;
      j += 1;
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

/** Activities for a typed query: whole-label matches, then word starts, then one-letter typos ("swiming"). */
export function searchActivities(query: string, options = MANUAL_ACTIVITY_OPTIONS) {
  const text = query.trim().toLowerCase();
  if (!text) return [];
  const words = (option: ManualActivityOption) => option.label.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  const rank = (option: ManualActivityOption) => {
    const label = option.label.toLowerCase();
    if (label.startsWith(text)) return 0;
    if (words(option).some((word) => word.startsWith(text))) return 1;
    if (label.includes(text)) return 2;
    if (text.length >= 4 && words(option).some((word) => withinOneEdit(word.slice(0, text.length + 1), text) || withinOneEdit(word, text))) return 3;
    return null;
  };
  return options
    .map((option) => ({ option, score: rank(option) }))
    .filter((item): item is { option: ManualActivityOption; score: number } => item.score !== null)
    .sort((a, b) => a.score - b.score)
    .map((item) => item.option);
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
  search = false,
  className,
}: {
  recentNames: readonly string[];
  onAdd: (entry: WorkoutEntry) => Promise<MutationResult<WorkoutEntry>>;
  onAdded?: (entry: WorkoutEntry) => void;
  /** Visible card heading; omit inside a sheet that already names it. */
  heading?: React.ReactNode;
  /** The Add sheet's search field over every activity (WKT-06). */
  search?: boolean;
  className?: string;
}) {
  const tiles = useMemo(() => activityTileOrder(recentNames), [recentNames]);
  const [activityId, setActivityId] = useState(tiles[0] ?? MANUAL_ACTIVITY_OPTIONS[0].id);
  const [showMore, setShowMore] = useState(false);
  const [query, setQuery] = useState("");
  const [minutes, setMinutes] = useState(30);
  const [distance, setDistance] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const option: ManualActivityOption =
    MANUAL_ACTIVITY_OPTIONS.find((activity) => activity.id === activityId) ?? MANUAL_ACTIVITY_OPTIONS[0];
  const distanceUnit = distanceUnitFor(useUnits().units);
  const typed = Number.parseFloat(distance);
  const distanceMiles = Number.isFinite(typed) && typed > 0 ? milesFromDistance(typed, distanceUnit) : 0;
  const distanceMinutes = estimateMinutesFromDistance(option, distanceMiles);
  const resolvedMinutes = distanceMinutes > 0 ? distanceMinutes : minutes;
  const { weight, text: weightText } = useLatestWeight();
  const calories = estimateWorkoutCalories({ met: option.met, minutes: resolvedMinutes, weightKg: weight?.kg });
  const shownTiles = tiles.includes(option.id) ? tiles : [...tiles.slice(0, 4), option.id];
  const matches = searchActivities(query);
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
      distanceMiles: distanceMiles > 0 ? distanceMiles : undefined,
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
      {search && (
        <label className="flex h-12 min-w-0 items-center gap-2.5 rounded-full border border-hairline-strong bg-surface px-4 focus-within:border-primary-500 focus-within:ring-2 focus-within:ring-primary-500">
          <Search aria-hidden="true" className="size-[18px] shrink-0 text-ink-muted" strokeWidth={2} />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={`Search ${MANUAL_ACTIVITY_OPTIONS.length} activities`}
            aria-label="Search activities"
            aria-controls="activity-matches"
            className="h-full min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-subtle focus-visible:outline-none!"
          />
        </label>
      )}
      {search && query.trim() && (
        <div id="activity-matches" role="group" aria-label="Matching activities" aria-live="polite" className="flex flex-wrap gap-2">
          {matches.length ? (
            matches.map((activity) => (
              <button
                key={activity.id}
                type="button"
                aria-pressed={activity.id === option.id}
                onClick={() => {
                  setActivityId(activity.id);
                  setQuery("");
                }}
                className={cn(
                  "fw-press relative inline-flex h-10 items-center rounded-full px-3.5 text-[13px] font-bold after:absolute after:inset-x-0 after:-inset-y-0.5 after:content-['']",
                  activity.id === option.id
                    ? "bg-primary-700 text-white"
                    : "bg-surface text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50",
                )}
              >
                {activity.label}
              </button>
            ))
          ) : (
            <p className="text-sm text-ink-muted">No activity matches &ldquo;{query.trim()}&rdquo;. Try All {MANUAL_ACTIVITY_OPTIONS.length}.</p>
          )}
        </div>
      )}
      {!heading && <p className="text-[13px] font-semibold text-ink-muted">Recent and common</p>}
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
          <span>All {MANUAL_ACTIVITY_OPTIONS.length}</span>
        </button>
      </div>
      {showMore && (
        <div id="more-activities" role="group" aria-label="All activities" className="flex flex-wrap gap-2">
          {MANUAL_ACTIVITY_OPTIONS.map((activity) => (
            <button
              key={activity.id}
              type="button"
              aria-pressed={activity.id === option.id}
              onClick={() => {
                setActivityId(activity.id);
                setShowMore(false);
              }}
              className={cn(
                "fw-press relative inline-flex h-10 items-center rounded-full px-3.5 text-[13px] font-bold after:absolute after:inset-x-0 after:-inset-y-0.5 after:content-['']",
                activity.id === option.id
                  ? "bg-primary-700 text-white"
                  : "bg-surface text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50",
              )}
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
        typed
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
            placeholder={`Distance in ${distanceUnit === "km" ? "kilometers" : "miles"}, optional`}
            aria-label={`Distance in ${distanceUnit === "km" ? "kilometers" : "miles"}`}
            className="h-full min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-subtle focus-visible:outline-none!"
          />
      </label>

      {calories !== undefined ? (
        <p className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-inner bg-page px-4 py-3" aria-live="polite">
          <span className="flex items-baseline gap-1.5">
            <span className="type-figure text-ink">{calories}</span>
            <span className="text-xs font-semibold text-ink-muted">active kcal</span>
          </span>
          <span className="text-xs text-ink-muted">
            Estimate from {resolvedMinutes} min at {weightText}
          </span>
        </p>
      ) : (
        <p className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-inner bg-page px-4 py-2" aria-live="polite">
          <span className="text-sm text-ink-muted">No weight on record, so no burn estimate.</span>
          <Link href="/app/settings?section=targets" className="inline-flex min-h-11 items-center text-sm font-bold text-primary-700 hover:text-primary-800">
            Add your weight
          </Link>
        </p>
      )}

      <Button type="button" size="lg" loading={isSaving} onClick={add} className="w-full">
        {!isSaving && <Plus aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.4} />}
        {isSaving ? "Saving activity..." : `Add ${option.label.toLowerCase()}, ${resolvedMinutes} min`}
      </Button>
      {saveError && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-inner border border-rose-100 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
        >
          <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" strokeWidth={2} />
          <span className="min-w-0">{saveError}</span>
        </p>
      )}
    </div>
  );
}
