"use client";

import { useId } from "react";
import { Check as CheckIcon, ChevronRight, Search, ThumbsUp, UtensilsCrossed } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Check } from "@/components/ui/check";
import { EmptyState } from "@/components/ui/empty-state";
import { Toggle } from "@/components/ui/toggle";
import { FacetChoices } from "@/components/patterns/facet-bar";
import { Plate } from "@/components/patterns/plate";
import { cn } from "@/lib/utils/cn";
import { formatMealType, type MealType } from "@/lib/fuelwell-data";
import { TIME_BINS, type BestFit, type CollectionId, type FacetFix, type MacrosLeft } from "@/lib/recipe-browse";
import type { Recipe } from "@/lib/recipes-data";
import type { DietFilter } from "@/lib/use-preferences";
import { MacroMeter, pct, type MacroKey } from "./recipe-bits";
import { recipePlate } from "./recipe-card";

/* ------------------------------------------------------------ left today -- */

/** RCP-11: four figures and meters for the day's budget. */
export function LeftTodayCard({
  left,
  targets,
  toGo,
}: {
  left: MacrosLeft;
  targets: MacrosLeft;
  toGo: string;
}) {
  const cells: Array<{ key: MacroKey; label: string; value: string }> = [
    { key: "calories", label: "kcal", value: left.calories.toLocaleString() },
    { key: "protein", label: "protein", value: `${left.protein}g` },
    { key: "carbs", label: "carbs", value: `${left.carbs}g` },
    { key: "fat", label: "fat", value: `${left.fat}g` },
  ];
  return (
    <section aria-labelledby="left-today" className="rounded-card border border-hairline bg-surface p-4 shadow-e2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <h2 id="left-today" className="type-eyebrow text-primary-700">
          Left today
        </h2>
        <p className="type-meta text-ink-muted">{toGo}</p>
      </div>
      <dl className="mt-2.5 grid grid-cols-4 gap-2.5">
        {cells.map((cell) => {
          const target = targets[cell.key];
          const used = target > 0 ? (target - left[cell.key]) / target : 0;
          return (
            <div key={cell.key} className="min-w-0">
              <dd className="font-heading text-[19px] leading-[1.05] font-medium text-ink">{cell.value}</dd>
              <dt className="mt-0.5 mb-1.5 text-xs text-ink-muted">{cell.label}</dt>
              <MacroMeter macro={cell.key} ratio={Math.max(0, Math.min(used, 1))} />
            </div>
          );
        })}
      </dl>
    </section>
  );
}

/** RCP-11 on desktop: the same four figures on one slim line, so recipes reach the first screen. */
export function LeftTodayLine({ left, targets, toGo }: { left: MacrosLeft; targets: MacrosLeft; toGo: string }) {
  const cells: Array<{ key: MacroKey; label: string; value: string }> = [
    { key: "calories", label: "kcal", value: left.calories.toLocaleString() },
    { key: "protein", label: "protein", value: `${left.protein}g` },
    { key: "carbs", label: "carbs", value: `${left.carbs}g` },
    { key: "fat", label: "fat", value: `${left.fat}g` },
  ];
  return (
    <section aria-labelledby="left-today-line" className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-2">
      <h2 id="left-today-line" className="type-eyebrow text-primary-700">
        Left today
      </h2>
      <dl className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-2">
        {cells.map((cell) => {
          const target = targets[cell.key];
          const used = target > 0 ? (target - left[cell.key]) / target : 0;
          return (
            <div key={cell.key} className="flex items-center gap-2">
              <dd className="font-heading text-[17px] leading-none font-medium text-ink">{cell.value}</dd>
              <dt className="text-xs text-ink-muted">{cell.label}</dt>
              <MacroMeter macro={cell.key} ratio={Math.max(0, Math.min(used, 1))} className="w-10" />
            </div>
          );
        })}
      </dl>
      <p className="type-meta text-ink-muted">{toGo}</p>
    </section>
  );
}

/* -------------------------------------------------------------- best fit -- */

/** RCP-08: the best recipe for the next meal, logged in one tap. */
export function BestFitBlock({
  pick,
  left,
  onLog,
  onOpen,
  busy,
}: {
  pick: BestFit | null;
  left: MacrosLeft;
  onLog: (recipe: Recipe, slot: MealType) => void;
  onOpen: (recipe: Recipe) => void;
  busy: boolean;
}) {
  if (!pick) {
    return (
      <section className="rounded-card border border-mint-line bg-mint-block p-4">
        <p className="type-eyebrow text-primary-700">Best fit</p>
        <p className="mt-1 text-sm text-ink-muted">
          Nothing left in the catalogue fits what is left today without going over. Try a smaller snack below.
        </p>
      </section>
    );
  }
  const { recipe, slot } = pick;
  const slotName = formatMealType(slot).toLowerCase();
  const when = slot === "dinner" ? "dinner tonight" : slot === "snack" ? "a snack" : slotName;
  return (
    <section aria-labelledby="best-fit-title" className="rounded-card border border-mint-line bg-mint-block p-4">
      <div className="flex items-center gap-3.5">
        <div className="h-[60px] w-24 shrink-0 overflow-hidden">{recipePlate(recipe)}</div>
        <div className="min-w-0">
          <p className="type-eyebrow text-primary-700">Best fit for {when}</p>
          <h2 id="best-fit-title" className="type-card-title mt-1 text-[20px] break-words text-ink">
            {recipe.title}
          </h2>
        </div>
      </div>
      <p className="mt-3 text-[15px] leading-normal text-ink-muted">
        {recipe.minutes} min. {recipe.perServing.calories} kcal leaves {pick.kcalLeftAfter.toLocaleString()}, and{" "}
        {recipe.perServing.protein}g covers {pct(pick.proteinShare)}% of the protein left.
      </p>
      <div className="mt-3 flex items-center gap-2">
        <Button size="lg" className="min-w-0 flex-1" disabled={busy} loading={busy} onClick={() => onLog(recipe, slot)}>
          {!busy && <UtensilsCrossed aria-hidden="true" className="size-4" strokeWidth={2.4} />}
          <span className="truncate">Log as {slotName}</span>
          <span className="sr-only">: {recipe.title}</span>
        </Button>
        <Button variant="secondary" size="lg" className="shrink-0" onClick={() => onOpen(recipe)}>
          Open<span className="sr-only"> {recipe.title}</span>
        </Button>
      </div>
      <p className="type-meta mt-2.5 text-ink-muted">
        Skips what you logged today and what is already planned. {left.calories.toLocaleString()} kcal left now.
      </p>
    </section>
  );
}

/** RCP-08 on desktop: the pane opens on the best fit and says why. */
export function BestFitBanner({ pick }: { pick: BestFit }) {
  const { recipe, slot } = pick;
  const when = slot === "dinner" ? "dinner tonight" : slot === "snack" ? "a snack" : formatMealType(slot).toLowerCase();
  return (
    <div className="border-b border-hairline px-4 py-3">
      <p className="type-eyebrow text-primary-700">Best fit for {when}</p>
      <p className="type-meta mt-1 text-ink-muted">
        {recipe.perServing.calories} kcal leaves {pick.kcalLeftAfter.toLocaleString()}, and {recipe.perServing.protein}g covers{" "}
        {pct(pick.proteinShare)}% of the protein left. Skips what you logged today and what is already planned.
      </p>
    </div>
  );
}

/* ----------------------------------------------------------- collections -- */

export type CollectionTile = {
  id: string;
  label: string;
  count: number;
  subject: string;
  apply: () => void;
};

/** RCP-07: picture shortcuts, each setting the facets in one tap. `compact` is one row of pills for desktop. */
export function CollectionsGrid({ tiles, compact = false }: { tiles: CollectionTile[]; compact?: boolean }) {
  const shown = tiles.filter((tile) => tile.count > 0);
  if (compact) {
    return (
      <section aria-labelledby="start-here" className="flex min-w-0 items-center gap-3">
        <h2 id="start-here" className="type-eyebrow shrink-0 text-primary-700">
          Start here
        </h2>
        <div className="flex min-w-0 gap-2 overflow-x-auto py-0.5 [scrollbar-width:thin]">
          {shown.map((tile) => (
            <button
              key={tile.id}
              type="button"
              onClick={tile.apply}
              disabled={tile.count === 0}
              className="fw-press inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-hairline-strong bg-surface px-4 text-sm font-bold text-primary-700 transition-colors hover:bg-primary-50 disabled:opacity-60"
            >
              {tile.label}
              <span className="text-xs font-semibold text-ink-subtle">{tile.count.toLocaleString()}</span>
            </button>
          ))}
        </div>
      </section>
    );
  }
  return (
    <section aria-labelledby="start-here" className="flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="start-here" className="type-eyebrow text-primary-700">
          Start here
        </h2>
        <p className="type-meta text-ink-muted">Each one sets the filters</p>
      </div>
      <ul className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2 2xl:grid-cols-3">
        {shown.map((tile) => (
          <li key={tile.id}>
            <button
              type="button"
              onClick={tile.apply}
              disabled={tile.count === 0}
              className="fw-press flex min-h-14 w-full items-center gap-2.5 rounded-inner border border-hairline bg-surface py-2 pr-2.5 pl-2 text-left transition-colors hover:border-primary-200 disabled:opacity-60"
            >
              <span className="h-10 w-11 shrink-0 overflow-hidden rounded-[10px] bg-mint-block">
                <Plate kind="food" subject={tile.subject} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] leading-tight font-bold text-ink">{tile.label}</span>
                <span className="text-xs text-ink-muted">
                  {tile.count.toLocaleString()} {tile.count === 1 ? "recipe" : "recipes"}
                </span>
              </span>
              <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-ink-muted" strokeWidth={2.2} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* --------------------------------------------------------- facet bodies -- */

export function TimeFacetContent({
  histogram,
  maxMinutes,
  choices,
  onChange,
  compact = false,
}: {
  histogram: Array<(typeof TIME_BINS)[number] & { count: number }>;
  maxMinutes: number | null;
  choices: Array<{ value: string; label: string; count: number }>;
  onChange: (value: number | null) => void;
  compact?: boolean;
}) {
  const peak = Math.max(1, ...histogram.map((bin) => bin.count));
  const bars = (
    <div className={cn("flex items-end gap-1.5", compact ? "h-14" : "h-[76px]")}>
      {histogram.map((bin) => {
        const on = maxMinutes === null || bin.max <= maxMinutes;
        return (
          <span
            key={bin.label}
            className={cn("flex-1 rounded-t-lg rounded-b-[3px]", on ? "bg-primary-700" : "bg-track")}
            style={{ height: `${Math.max(8, (bin.count / peak) * 100)}%` }}
          />
        );
      })}
    </div>
  );
  return (
    <div className="flex flex-col gap-3.5">
      <figure
        className={cn(!compact && "rounded-card border border-hairline bg-surface p-4 shadow-e2")}
        aria-label={`Recipes by cooking time: ${histogram.map((bin) => `${bin.label} ${bin.count}`).join(", ")}`}
      >
        <div aria-hidden="true">
          {bars}
          {!compact && (
            <div className="type-meta mt-1.5 grid gap-1.5 text-center text-ink-muted max-[379px]:text-[11px]" style={{ gridTemplateColumns: `repeat(${histogram.length}, minmax(0, 1fr))` }}>
              {histogram.map((bin) => (
                <span key={bin.label} className="whitespace-nowrap">
                  {bin.label.replace(" min", "")}
                </span>
              ))}
            </div>
          )}
        </div>
      </figure>
      <FacetChoices
        label="Time"
        mode="single"
        choices={choices}
        selected={[maxMinutes === null ? "any" : String(maxMinutes)]}
        onChange={(next) => onChange(next[0] && next[0] !== "any" ? Number(next[0]) : null)}
      />
    </div>
  );
}

/** RCP-10: diet chips with counts, saved to the profile. */
export function DietFacetContent({
  choices,
  selected,
  onToggle,
  rows = false,
}: {
  choices: Array<{ value: DietFilter; label: string; count: number }>;
  selected: readonly DietFilter[];
  onToggle: (diet: DietFilter) => void;
  rows?: boolean;
}) {
  const baseId = useId();
  return (
    <div className="flex flex-col gap-2">
      {rows ? (
        <div className="flex flex-col">
          {choices.map((choice) => {
            const id = `${baseId}-${choice.value}`;
            const on = selected.includes(choice.value);
            return (
              <div key={choice.value} className="flex min-h-9 items-center gap-3">
                <Check id={`${id}-box`} size="sm" aria-labelledby={id} checked={on} onCheckedChange={() => onToggle(choice.value)} />
                <label id={id} htmlFor={`${id}-box`} className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 text-sm font-semibold text-ink">
                  <span className="truncate">{choice.label}</span>
                  <span className="text-xs font-semibold text-ink-subtle">{choice.count.toLocaleString()}</span>
                </label>
              </div>
            );
          })}
        </div>
      ) : (
        <div role="group" aria-label="Diet" className="flex flex-wrap gap-2 py-0.5">
          {choices.map((choice) => {
            const on = selected.includes(choice.value);
            return (
              <button
                key={choice.value}
                type="button"
                aria-pressed={on}
                onClick={() => onToggle(choice.value)}
                className={cn(
                  "fw-press relative inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-3.5 text-[13px] font-bold whitespace-nowrap transition-colors after:absolute after:inset-x-0 after:-inset-y-0.5 after:content-['']",
                  on ? "bg-primary-950 text-white" : "bg-surface text-ink ring-1 ring-inset ring-hairline-strong hover:bg-primary-50",
                  !on && choice.count === 0 && "text-ink-subtle",
                )}
              >
                {on && <CheckIcon aria-hidden="true" className="size-3.5" strokeWidth={3} />}
                {choice.label}
                <span className={cn("font-semibold", on ? "text-white/70" : "text-ink-subtle")}>{choice.count.toLocaleString()}</span>
              </button>
            );
          })}
        </div>
      )}
      <p className="type-meta text-ink-muted">Saved to your profile, so Coach and Log use it too.</p>
    </div>
  );
}

/** Meal as radio rows with counts, for the desktop rail (RCP-04). */
export function MealRadioRows({
  choices,
  value,
  onChange,
}: {
  choices: Array<{ value: string; label: string; count: number }>;
  value: string;
  onChange: (value: string) => void;
}) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label="Meal" className="flex flex-col">
      {choices.map((choice) => {
        const on = choice.value === value;
        return (
          <label key={choice.value} className="flex min-h-9 cursor-pointer items-center gap-3 text-sm font-semibold text-ink">
            <input
              type="radio"
              name={name}
              value={choice.value}
              checked={on}
              onChange={() => onChange(choice.value)}
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              className={cn(
                "size-5 shrink-0 rounded-full bg-surface peer-focus-visible:ring-2 peer-focus-visible:ring-primary-500 peer-focus-visible:ring-offset-2",
                on ? "shadow-[inset_0_0_0_6px_var(--color-primary-700)]" : "shadow-[inset_0_0_0_1.5px_var(--color-hairline-strong)]",
              )}
            />
            <span className="min-w-0 flex-1 truncate">{choice.label}</span>
            <span className="text-xs font-semibold text-ink-subtle">{choice.count.toLocaleString()}</span>
          </label>
        );
      })}
    </div>
  );
}

export function FitsToggleRow({
  checked,
  onChange,
  left,
  count,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  left: MacrosLeft;
  count?: number;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <span id={id} className="type-label text-ink">
          Fits what&apos;s left
          {count !== undefined && <span className="ml-2 text-xs font-semibold text-ink-subtle">{count.toLocaleString()}</span>}
        </span>
        <Toggle aria-labelledby={id} checked={checked} onCheckedChange={onChange} />
      </div>
      <p className="type-meta text-ink-muted">
        One serving within the {left.calories.toLocaleString()} kcal, {left.carbs}g carbs and {left.fat}g fat left today.
      </p>
    </div>
  );
}

/* ----------------------------------------------------------- empty state -- */

/** RCP-13: names the clash and offers the one change that brings recipes back. */
export function RecipesEmpty({
  clash,
  fixes,
  onFix,
  onClearAll,
}: {
  clash: string;
  fixes: FacetFix[];
  onFix: (fix: FacetFix) => void;
  onClearAll: () => void;
}) {
  return (
    <EmptyState
      icon={Search}
      title={clash}
      description={fixes.length > 0 ? "One change brings recipes back." : "No single change brings recipes back. Clear the filters to start again."}
    >
      <div className="mt-1 flex w-full max-w-sm flex-col gap-2">
        {fixes.map((fix) => (
          <button
            key={fix.id}
            type="button"
            onClick={() => onFix(fix)}
            className="fw-press flex min-h-11 items-center justify-between gap-3 rounded-full bg-surface px-[18px] text-left text-sm font-bold text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50"
          >
            <span className="min-w-0 truncate">{fix.label}</span>
            <span className="shrink-0 font-semibold text-ink-muted">
              {fix.count.toLocaleString()} {fix.count === 1 ? "recipe" : "recipes"}
            </span>
          </button>
        ))}
        {fixes.length === 0 && (
          <Button variant="secondary" onClick={onClearAll}>
            Clear all filters
          </Button>
        )}
      </div>
    </EmptyState>
  );
}

/* ---------------------------------------------------------------- yours -- */

export type CookedEntry = { recipe: Recipe; slot: MealType; when: string };

export function CookedList({ entries, onLog, onOpen }: { entries: CookedEntry[]; onLog: (entry: CookedEntry) => void; onOpen: (recipe: Recipe) => void }) {
  return (
    <ul className="overflow-hidden rounded-card border border-hairline bg-surface shadow-e2">
      {entries.map((entry) => (
        <li key={entry.recipe.id} className="flex items-center gap-3 border-b border-hairline-soft px-4 py-3 last:border-b-0">
          <span className="h-10 w-11 shrink-0 overflow-hidden rounded-[10px] bg-mint-block">{recipePlate(entry.recipe)}</span>
          <button type="button" onClick={() => onOpen(entry.recipe)} className="min-w-0 flex-1 text-left">
            <span className="type-label block break-words text-ink">{entry.recipe.title}</span>
            <span className="type-meta text-ink-muted">{entry.when}</span>
          </button>
          <Button variant="secondary" size="sm" className="shrink-0" onClick={() => onLog(entry)}>
            Log again<span className="sr-only">: {entry.recipe.title}</span>
          </Button>
        </li>
      ))}
    </ul>
  );
}

export function LikedEmpty() {
  return (
    <EmptyState
      icon={ThumbsUp}
      size="inline"
      title="Tap the thumb on a recipe to keep it here."
      description="Liked recipes also rank first in every list."
    />
  );
}

export function SectionHead({ id, title, count }: { id: string; title: string; count: number }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 id={id} className="type-eyebrow text-primary-700">
        {title}
      </h2>
      <span className="type-meta text-ink-muted">
        {count} {count === 1 ? "recipe" : "recipes"}
      </span>
    </div>
  );
}

export const COLLECTION_SUBJECT: Record<CollectionId | "quick" | "protein", string> = {
  quick: "stirfry",
  protein: "seared",
  grocery: "traybake",
  "no-cook": "salad",
  "post-workout": "smoothie",
  batch: "soup",
};
