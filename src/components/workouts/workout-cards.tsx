"use client";

import Link from "next/link";
import { ArrowRight, ChevronRight, Play } from "lucide-react";
import { ExercisePhoto } from "@/components/patterns/exercise-photo";
import { Plate } from "@/components/patterns/plate";
import { Tag } from "@/components/ui/badge";
import { buttonBaseStyles, buttonSizeStyles, buttonVariantStyles } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { cn } from "@/lib/utils/cn";
import { VARIANT_LABEL, isLowRecovery, minutesOf } from "@/lib/workout-filters";
import {
  SETTING_LABEL,
  WORKOUT_SETTINGS,
  getWorkoutExercisePlan,
  workoutHref,
  type WorkoutExercise,
  type WorkoutFamily,
  type WorkoutLibraryItem,
  type WorkoutSetting,
} from "@/lib/workout-library";
import { FAMILY_POSE, workoutPicture } from "@/lib/workout-picture";

export function liveWorkoutHref(id: string) {
  return `${workoutHref(id)}/live`;
}

export function WorkoutPlate({ workout, label, className }: { workout: WorkoutLibraryItem; label?: string; className?: string }) {
  const picture = workoutPicture(workout);
  if (picture.kind === "photo") {
    return (
      <ExercisePhoto
        name={picture.exercise}
        hints={{ setting: picture.setting }}
        label={label ?? ""}
        className={cn("size-full", className)}
      />
    );
  }
  return (
    <Plate
      kind="workout"
      subject={workout.title}
      spec={{ kind: "movement", family: picture.family, setting: picture.setting, seed: picture.pose, matched: true }}
      label={label}
      className={className}
    />
  );
}

export function FamilyPlate({ family, className }: { family: WorkoutFamily; className?: string }) {
  return (
    <Plate
      kind="workout"
      subject={family}
      spec={{ kind: "movement", family, setting: "none", seed: FAMILY_POSE[family], matched: true }}
      className={className}
    />
  );
}

/** Recovery cost reads as a violet tag only when it is low: that is the reason to pick it. */
export function WorkoutTags({ workout, max = 2 }: { workout: WorkoutLibraryItem; max?: number }) {
  const tags = [
    <Tag key="setting" variant="neutral" className="bg-surface ring-1 ring-inset ring-hairline-strong text-ink">
      {SETTING_LABEL[workout.setting]}
    </Tag>,
    isLowRecovery(workout) ? (
      <Tag key="recovery" variant="recovery" className="whitespace-nowrap">
        Low recovery cost
      </Tag>
    ) : (
      <Tag key="type" variant="neutral" className="bg-surface ring-1 ring-inset ring-hairline-strong text-ink">
        {workout.workoutType}
      </Tag>
    ),
  ];
  return <>{tags.slice(0, max)}</>;
}

export function workoutMeta(workout: WorkoutLibraryItem) {
  return `${workout.duration} · ${workout.intensity}`;
}

/** Phone and tablet list row: plate, serif title, minutes and intensity, two tags (MOV-01). */
export function WorkoutRow({ workout }: { workout: WorkoutLibraryItem }) {
  return (
    <Link
      href={workoutHref(workout.id)}
      className="fw-press group flex min-w-0 items-center gap-3.5 rounded-card border border-hairline bg-surface p-2.5 pr-3 shadow-e2 transition-colors hover:border-primary-200"
    >
      <span className="relative aspect-[16/10] w-[38%] max-w-[150px] shrink-0 max-[359px]:w-[32%] overflow-hidden rounded-inner bg-mint-block">
        <WorkoutPlate workout={workout} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="line-clamp-2 type-card-title text-ink">{workout.title}</span>
        <span className="type-meta truncate text-ink-muted">{workoutMeta(workout)}</span>
        <span className="flex min-w-0 flex-wrap gap-1.5">
          <WorkoutTags workout={workout} />
        </span>
      </span>
      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-ink" strokeWidth={2} />
    </Link>
  );
}

function templateFocus(workout: WorkoutLibraryItem) {
  return workout.detail.match(/^(.*) with .* emphasis\.$/)?.[1] ?? workout.focus;
}

/**
 * Setting switch and version chips for one template's versions (MOV-10).
 * Controlled: `selectedId` is the version that Open and Start use.
 */
export function VersionChooser({
  title,
  versions,
  selectedId,
  onSelect,
  compact = false,
}: {
  title: string;
  versions: readonly WorkoutLibraryItem[];
  selectedId: string;
  onSelect: (id: string) => void;
  compact?: boolean;
}) {
  const selected = versions.find((version) => version.id === selectedId) ?? versions[0];
  const settings = WORKOUT_SETTINGS.filter((setting) => versions.some((version) => version.setting === setting));
  const inSetting = versions.filter((version) => version.setting === selected.setting);
  const pickSetting = (setting: WorkoutSetting) => {
    const sameVariant = versions.find((version) => version.setting === setting && version.variantId === selected.variantId);
    const first = versions.find((version) => version.setting === setting);
    const next = sameVariant ?? first;
    if (next) onSelect(next.id);
  };
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {settings.length > 1 && (
        <SegmentedControl
          label={`${title} setting`}
          options={settings.map((setting) => ({ value: setting, label: SETTING_LABEL[setting] }))}
          value={selected.setting}
          onValueChange={pickSetting}
          className={compact ? "[&_button]:px-1 [&_button]:text-xs" : undefined}
        />
      )}
      <div role="group" aria-label={`${title} versions`} className="flex flex-wrap gap-2">
        {inSetting.map((version) => {
          const on = version.id === selected.id;
          return (
            <button
              key={version.id}
              type="button"
              aria-pressed={on}
              aria-label={`${VARIANT_LABEL[version.variantId ?? "base"]}, ${minutesOf(version)} min`}
              onClick={() => onSelect(version.id)}
              className={cn(
                "fw-press relative inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[13px] font-bold leading-none transition-colors after:absolute after:inset-x-0 after:-inset-y-0.5 after:content-['']",
                on
                  ? "bg-primary-700 text-white hover:bg-primary-800"
                  : "bg-surface text-ink ring-1 ring-inset ring-hairline-strong hover:bg-primary-50",
              )}
            >
              {VARIANT_LABEL[version.variantId ?? "base"]}
              <span className={cn("font-semibold", on ? "text-white/80" : "text-ink-muted")}>{minutesOf(version)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** One card for every generated version of a workout (MOV-10, fault 14). */
export function WorkoutGroupCard({
  title,
  versions,
  selectedId,
  onSelect,
}: {
  title: string;
  versions: readonly WorkoutLibraryItem[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const selected = versions.find((version) => version.id === selectedId) ?? versions[0];
  const perSetting = versions.filter((version) => version.setting === selected.setting).length;
  return (
    <article className="min-w-0 overflow-hidden rounded-card border border-hairline bg-surface shadow-e2">
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-mint-block">
        <WorkoutPlate workout={selected} />
        <span className="absolute top-2.5 left-2.5 inline-flex h-7 items-center rounded-full bg-surface px-3 text-xs font-bold text-ink">
          {perSetting === 1 ? "1 version" : `${perSetting} versions`} {versions.length > perSetting ? "per setting" : ""}
        </span>
      </div>
      <div className="flex flex-col gap-3 px-3.5 pt-3 pb-3.5">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="type-card-title text-ink">{title}</h3>
            <p className="type-meta mt-0.5 text-ink-muted">{templateFocus(selected)}</p>
          </div>
          <span className="inline-flex h-8 shrink-0 items-center rounded-full px-3 text-xs font-bold text-ink ring-1 ring-inset ring-hairline-strong">
            {versions.length} versions
          </span>
        </div>
        <VersionChooser title={title} versions={versions} selectedId={selected.id} onSelect={onSelect} />
        <Link
          href={workoutHref(selected.id)}
          className={cn(buttonBaseStyles, buttonVariantStyles.primary, buttonSizeStyles.lg, "w-full")}
        >
          <span className="min-w-0 truncate">Open {selected.title}</span>
          <ArrowRight aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.4} />
        </Link>
      </div>
    </article>
  );
}

const PREVIEW_EXERCISES = 4;

function exerciseDose(exercise: WorkoutExercise) {
  if (exercise.sets > 1 && exercise.reps) return `${exercise.sets} x ${exercise.reps}`;
  return exercise.time || exercise.reps;
}

/** Desktop preview pane for the selected card (MOV-07). Stops at Open workout. */
export function WorkoutPreview({
  workout,
  group,
  onSelect,
}: {
  workout: WorkoutLibraryItem;
  group?: { title: string; versions: readonly WorkoutLibraryItem[] };
  onSelect: (id: string) => void;
}) {
  const exercises = getWorkoutExercisePlan(workout).slice(0, PREVIEW_EXERCISES);
  return (
    <aside
      aria-label="Workout preview"
      className="flex min-w-0 flex-col gap-4 rounded-card border border-hairline bg-surface p-4 pb-0 shadow-e2 lg:sticky lg:top-6 lg:max-h-[calc(100dvh-4.5rem-48px)] lg:overflow-y-auto"
    >
      <div className="relative aspect-[16/10] w-full shrink-0 overflow-hidden rounded-inner bg-mint-block">
        <WorkoutPlate workout={workout} />
      </div>
      <div>
        <p className="type-eyebrow text-teal-700">
          {workout.workoutType} · {workout.categoryLabel}
        </p>
        <h2 className="mt-1 type-card-title text-[22px] text-ink">{workout.title}</h2>
        <p className="mt-1 text-sm text-ink-muted">{workout.goal}</p>
      </div>
      {group && (
        <VersionChooser compact title={group.title} versions={group.versions} selectedId={workout.id} onSelect={onSelect} />
      )}
      <dl className="grid grid-cols-2 gap-2.5">
        <div className="rounded-inner border border-hairline px-3 py-2.5">
          <dt className="text-xs font-semibold text-ink-muted">Time</dt>
          <dd className="mt-0.5 flex items-baseline gap-1">
            <span className="type-figure text-ink">{minutesOf(workout)}</span>
            <span className="text-xs text-ink-muted">min</span>
          </dd>
        </div>
        <div className="rounded-inner border border-hairline px-3 py-2.5">
          <dt className="text-xs font-semibold text-ink-muted">Estimated burn</dt>
          <dd className="mt-0.5 flex items-baseline gap-1">
            <span className="type-figure text-ink">{workout.estimatedBurn.replace(/\s*kcal$/, "")}</span>
            <span className="text-xs text-ink-muted">kcal</span>
          </dd>
        </div>
      </dl>
      <div className="flex flex-wrap gap-1.5">
        <Tag variant="neutral" className="bg-surface text-ink ring-1 ring-inset ring-hairline-strong">
          {workout.intensity}
        </Tag>
        <Tag variant="neutral" className="bg-surface text-ink ring-1 ring-inset ring-hairline-strong">
          {workout.equipment}
        </Tag>
        <Tag variant="recovery">{workout.recoveryCost} recovery cost</Tag>
      </div>
      <ul className="shrink-0 divide-y divide-hairline-soft rounded-inner border border-hairline">
        {workout.blocks.map((block) => (
          <li key={block.name} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
            <span className="text-sm font-bold text-ink">{block.name}</span>
            <span className="shrink-0 text-xs text-ink-muted">{block.time}</span>
          </li>
        ))}
      </ul>
      {exercises.length > 0 && (
        <section aria-label="Exercises" className="shrink-0">
          <h3 className="type-eyebrow text-ink-muted">Exercises</h3>
          <ul className="mt-2 flex flex-col gap-2">
            {exercises.map((exercise) => (
              <li key={exercise.id} className="flex min-w-0 items-center gap-3">
                <ExercisePhoto
                  name={exercise.name}
                  hints={{ setting: workout.setting }}
                  label=""
                  className="size-11 shrink-0 rounded-inner"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-ink">{exercise.name}</span>
                  <span className="block text-xs text-ink-muted">{exerciseDose(exercise)}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="sticky bottom-0 -mx-4 mt-auto grid shrink-0 grid-cols-2 gap-2 border-t border-hairline-soft bg-surface px-4 pt-3 pb-4">
        <Link
          href={liveWorkoutHref(workout.id)}
          className={cn(buttonBaseStyles, buttonVariantStyles.primary, buttonSizeStyles.lg)}
        >
          <Play aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.4} />
          Start
        </Link>
        <Link
          href={workoutHref(workout.id)}
          className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.lg)}
        >
          Open workout
        </Link>
      </div>
    </aside>
  );
}
