"use client";

import { useMemo, useRef, useState } from "react";
import { ArrowUp, ChevronLeft, SearchX, SlidersHorizontal, X } from "lucide-react";
import { BodyMap, MUSCLE_LABEL, type MuscleGroup } from "@/components/patterns/body-map";
import { FacetBar, FacetChoices, type Facet } from "@/components/patterns/facet-bar";
import { FilterPanel } from "@/components/patterns/filter-panel";
import { MediaCard } from "@/components/patterns/media-card";
import { ResponsiveSheet } from "@/components/patterns/responsive-sheet";
import { useMediaQuery } from "@/components/patterns/use-media-query";
import { Button } from "@/components/ui/button";
import { Tag } from "@/components/ui/badge";
import { SheetFootActions } from "@/components/ui/sheet";
import { cn } from "@/lib/utils/cn";
import {
  INTENSITIES,
  SMART_FILTERS,
  SMART_LABEL,
  TIME_BUCKETS,
  TIME_LABEL,
  WORKOUT_TYPES,
  activeFilterCount,
  describeClash,
  dropOneOptions,
  facetCounts,
  filterWorkouts,
  groupResults,
  sortWorkouts,
  type FacetKey,
  type ResultCard,
  type WorkoutFilterContext,
  type WorkoutFilterState,
  type WorkoutSort,
} from "@/lib/workout-filters";
import {
  FAMILY_LABEL,
  SETTING_LABEL,
  WORKOUT_COUNT,
  WORKOUT_SETTINGS,
  type WorkoutFamily,
  type WorkoutLibraryItem,
} from "@/lib/workout-library";
import { WorkoutGroupCard, WorkoutPlate, WorkoutPreview, WorkoutRow, workoutMeta } from "./workout-cards";

const PAGE = 20;
const LG_UP = "(min-width: 80rem)";

const SORTS: { value: WorkoutSort; label: string }[] = [
  { value: "best", label: "Best fit" },
  { value: "shortest", label: "Shortest first" },
  { value: "longest", label: "Longest first" },
  { value: "az", label: "A to Z" },
];

const BODY_FAMILIES: WorkoutFamily[] = ["push", "pull", "squat", "hinge", "core"];
const SESSION_FAMILIES: WorkoutFamily[] = ["full", "cardio", "mobility", "recovery"];

/** Where each body-region family sits on the map, and the region a tap on any muscle picks. */
const FAMILY_REGION: Record<string, MuscleGroup[]> = {
  push: ["chest", "shoulders"],
  pull: ["back"],
  squat: ["quads"],
  hinge: ["hamstrings", "glutes"],
  core: ["core"],
};
/** Arms and calves carry no family of their own, so they stay picture only. */
const REGION_FAMILY: Partial<Record<MuscleGroup, WorkoutFamily>> = {
  chest: "push",
  shoulders: "push",
  back: "pull",
  quads: "squat",
  hamstrings: "hinge",
  glutes: "hinge",
  core: "core",
};
const FILTER_REGIONS = Object.keys(REGION_FAMILY) as MuscleGroup[];
const LABEL_REGION: Record<string, MuscleGroup> = { push: "chest", core: "core", squat: "quads", pull: "back", hinge: "hamstrings" };

export interface WorkoutLibraryPanelProps {
  filters: WorkoutFilterState;
  onChange: (patch: Partial<WorkoutFilterState>) => void;
  onClearAll: () => void;
  sort: WorkoutSort;
  onSortChange: (sort: WorkoutSort) => void;
  context: WorkoutFilterContext;
  coachPickId: string;
  onBack: () => void;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
}

function toggle<V>(list: readonly V[], value: V) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

export function WorkoutLibraryPanel({
  filters,
  onChange,
  onClearAll,
  sort,
  onSortChange,
  context,
  coachPickId,
  onBack,
  headingRef,
}: WorkoutLibraryPanelProps) {
  const isLg = useMediaQuery(LG_UP);
  const topRef = useRef<HTMLDivElement>(null);
  const [allOpen, setAllOpen] = useState(false);
  const allAnchor = useRef<HTMLButtonElement>(null);
  const [versionPick, setVersionPick] = useState<Record<string, string>>({});
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const listKey = `${JSON.stringify(filters)}|${sort}`;
  const [paging, setPaging] = useState({ key: listKey, shown: PAGE });
  const shown = paging.key === listKey ? paging.shown : PAGE;

  const results = useMemo(() => sortWorkouts(filterWorkouts(filters, context), sort, context), [context, filters, sort]);
  const cards = useMemo(() => groupResults(results), [results]);
  const visibleCards = cards.slice(0, shown);

  const counts = useMemo(
    () => ({
      families: facetCounts("families", [...BODY_FAMILIES, ...SESSION_FAMILIES], filters, context),
      times: facetCounts("times", TIME_BUCKETS, filters, context),
      intensities: facetCounts("intensities", INTENSITIES, filters, context),
      types: facetCounts("types", WORKOUT_TYPES, filters, context),
      settings: facetCounts("settings", WORKOUT_SETTINGS, filters, context),
      smart: facetCounts("smart", SMART_FILTERS, filters, context),
    }),
    [context, filters],
  );

  const versionFor = (card: Extract<ResultCard, { kind: "group" }>) =>
    card.versions.find((version) => version.id === versionPick[card.templateId]) ?? card.versions[0];
  const pickVersion = (templateId: string, id: string) => setVersionPick((current) => ({ ...current, [templateId]: id }));

  const sessionChoices = (
    <FacetChoices
      disableEmpty
      label="Whole sessions"
      choices={SESSION_FAMILIES.map((family) => ({ value: family, label: FAMILY_LABEL[family], count: counts.families[family] }))}
      selected={filters.families.filter((family) => SESSION_FAMILIES.includes(family))}
      onChange={(sessions) =>
        onChange({ families: [...filters.families.filter((family) => BODY_FAMILIES.includes(family)), ...sessions] })
      }
    />
  );
  const bodyMap = (withLabels: boolean) => (
    <BodyMap
      size="md"
      label="Body regions"
      selected={filters.families.flatMap((family) => FAMILY_REGION[family] ?? [])}
      onSelect={(group) => {
        const family = REGION_FAMILY[group];
        if (family) onChange({ families: toggle(filters.families, family) });
      }}
      selectable={FILTER_REGIONS.filter((group) => {
        const family = REGION_FAMILY[group];
        return family && (counts.families[family] > 0 || filters.families.includes(family));
      })}
      names={Object.fromEntries(
        Object.entries(REGION_FAMILY).map(([group, family]) => {
          const count = counts.families[family];
          return [group, `${MUSCLE_LABEL[group as MuscleGroup]}, ${FAMILY_LABEL[family]}, ${count === 1 ? "1 workout" : `${count} workouts`}`];
        }),
      )}
      labels={
        withLabels
          ? Object.fromEntries(
              BODY_FAMILIES.map((family) => [LABEL_REGION[family], `${FAMILY_LABEL[family]} ${counts.families[family]}`]),
            )
          : undefined
      }
    />
  );
  const choices = <K extends FacetKey>(key: K, label: string, values: readonly string[], name: (value: string) => string) => (
    <FacetChoices
      disableEmpty
      label={label}
      choices={values.map((value) => ({ value, label: name(value), count: (counts[key] as Record<string, number>)[value] }))}
      selected={filters[key] as string[]}
      onChange={(selected) => onChange({ [key]: selected } as Partial<WorkoutFilterState>)}
    />
  );

  const focusFacet: Facet = {
    id: "focus",
    label: "Focus",
    eyebrow: "Filter",
    count: filters.families.length,
    onClear: () => onChange({ families: [] }),
    content: (
      <div className="flex flex-col gap-3">
        <p className="text-[13px] font-semibold text-ink-muted">Tap a body region</p>
        <div className="rounded-card border border-hairline bg-surface p-3">{bodyMap(true)}</div>
        <p className="text-[13px] font-semibold text-ink-muted">Or a whole session</p>
        {sessionChoices}
      </div>
    ),
    panelContent: (
      <div className="flex flex-col gap-3">
        {bodyMap(false)}
        <FacetChoices
          disableEmpty
          label="Focus"
          choices={[...BODY_FAMILIES, ...SESSION_FAMILIES].map((family) => ({
            value: family,
            label: FAMILY_LABEL[family],
            count: counts.families[family],
          }))}
          selected={filters.families}
          onChange={(families) => onChange({ families })}
        />
      </div>
    ),
  };
  const timeFacet: Facet = {
    id: "time",
    label: "Time",
    count: filters.times.length,
    onClear: () => onChange({ times: [] }),
    content: choices("times", "Time", TIME_BUCKETS, (value) => TIME_LABEL[value as keyof typeof TIME_LABEL]),
  };
  const intensityFacet: Facet = {
    id: "intensity",
    label: "Intensity",
    count: filters.intensities.length,
    onClear: () => onChange({ intensities: [] }),
    content: choices("intensities", "Intensity", INTENSITIES, (value) => value),
  };
  const typeFacet: Facet = {
    id: "type",
    label: "Type",
    count: filters.types.length,
    onClear: () => onChange({ types: [] }),
    content: choices("types", "Type", WORKOUT_TYPES, (value) => value),
  };
  const settingFacet: Facet = {
    id: "equipment",
    label: "Equipment",
    count: filters.settings.length,
    onClear: () => onChange({ settings: [] }),
    content: choices("settings", "Equipment", WORKOUT_SETTINGS, (value) => SETTING_LABEL[value as keyof typeof SETTING_LABEL]),
  };
  const smartFacet: Facet = {
    id: "smart",
    label: "Smart filter",
    count: filters.smart.length,
    onClear: () => onChange({ smart: [] }),
    content: choices("smart", "Smart filter", SMART_FILTERS, (value) => SMART_LABEL[value as keyof typeof SMART_LABEL]),
  };
  const phoneFacets = [focusFacet, timeFacet, intensityFacet];
  const sheetFacets = [timeFacet, intensityFacet, typeFacet, settingFacet, smartFacet];
  const panelFacets = [focusFacet, timeFacet, intensityFacet, typeFacet, settingFacet, smartFacet];
  const search = {
    value: filters.query,
    onChange: (query: string) => onChange({ query }),
    placeholder: `Search ${WORKOUT_COUNT} workouts`,
  };
  const noun = { one: "workout", other: "workouts" };
  const sortConfig = { value: sort, options: SORTS, onChange: onSortChange };
  const hiddenFromBar = filters.types.length + filters.settings.length + filters.smart.length;
  const allEyebrow =
    filters.families.length > 0
      ? `${filters.families.map((family) => FAMILY_LABEL[family]).join(", ")} selected`
      : "Filter";

  const backToFilters = () => {
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    topRef.current?.querySelector<HTMLInputElement>("main input[type='search'], input[type='search']")?.focus({ preventScroll: true });
  };

  const selectedCard = isLg
    ? (cards.find((card) => card.key === selectedKey) ??
      cards.find((card) => (card.kind === "single" ? card.workout.id === coachPickId : card.versions.some((v) => v.id === coachPickId))) ??
      cards[0])
    : undefined;
  const previewWorkout: WorkoutLibraryItem | undefined = selectedCard
    ? selectedCard.kind === "single"
      ? selectedCard.workout
      : versionFor(selectedCard)
    : undefined;

  const empty = results.length === 0 && (
    <EmptyResults filters={filters} context={context} onChange={onChange} onClearAll={onClearAll} />
  );

  const footer = cards.length > PAGE && (
    <div className="flex flex-col items-center gap-2 rounded-card border border-hairline bg-surface px-4 py-4 shadow-e2">
      <p className="text-[13px] text-ink-muted" aria-live="polite">
        <b className="font-bold text-ink">
          {visibleCards.length} of {cards.length}
        </b>{" "}
        shown
      </p>
      {visibleCards.length < cards.length && (
        <Button
          variant="secondary"
          size="lg"
          className="w-full max-w-md"
          onClick={() => setPaging({ key: listKey, shown: shown + PAGE })}
        >
          Show {Math.min(PAGE, cards.length - visibleCards.length)} more
        </Button>
      )}
      <button
        type="button"
        onClick={backToFilters}
        className="fw-press inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-bold text-primary-700 hover:bg-primary-50"
      >
        <ArrowUp aria-hidden="true" className="size-4" strokeWidth={2.4} />
        Back to filters
      </button>
    </div>
  );

  return (
    <section id="workout-library" className="min-w-0" aria-labelledby="workout-library-heading">
      <div ref={topRef} className="scroll-mt-4">
        <button
          type="button"
          onClick={onBack}
          className="fw-press -ml-2 hidden min-h-9 items-center gap-1 rounded-full px-2 type-eyebrow text-primary-700 hover:bg-primary-50 md:inline-flex"
        >
          <ChevronLeft aria-hidden="true" className="size-4" strokeWidth={2.4} />
          Workouts
        </button>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to workouts"
            className="fw-press -ml-2.5 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-primary-700 hover:bg-primary-50 md:hidden"
          >
            <ChevronLeft aria-hidden="true" className="size-6" strokeWidth={2.2} />
          </button>
          <h1
            id="workout-library-heading"
            ref={headingRef}
            tabIndex={-1}
            className="min-w-0 type-display text-ink outline-none"
          >
            Workout library
          </h1>
        </div>
      </div>

      <div className="mt-4 md:mt-6 md:grid md:grid-cols-[232px_minmax(0,1fr)] md:items-start md:gap-5 xl:grid-cols-[232px_minmax(0,1fr)_minmax(300px,340px)]">
        <FilterPanel className="hidden md:flex" facets={panelFacets} onClearAll={onClearAll} title="Filters" />

        <div className="flex min-w-0 flex-col gap-3">
          <FacetBar
            className="md:hidden"
            wrap
            search={search}
            facets={phoneFacets}
            leading={
              <button
                ref={allAnchor}
                type="button"
                aria-haspopup="dialog"
                aria-expanded={allOpen}
                aria-label={hiddenFromBar ? `All filters, ${hiddenFromBar} more selected` : "All filters"}
                onClick={() => setAllOpen((open) => !open)}
                className={cn(
                  "fw-press relative inline-flex h-10 w-11 shrink-0 items-center justify-center rounded-full after:absolute after:inset-x-0 after:-inset-y-0.5 after:content-['']",
                  hiddenFromBar
                    ? "bg-primary-950 text-white"
                    : "bg-surface text-ink ring-1 ring-inset ring-hairline-strong hover:bg-primary-50",
                )}
              >
                <SlidersHorizontal aria-hidden="true" className="size-[18px]" strokeWidth={2.2} />
              </button>
            }
            resultCount={results.length}
            resultNoun={noun}
            sort={sortConfig}
            onClearAll={onClearAll}
          />
          <FacetBar
            className="hidden md:flex"
            search={search}
            facets={[]}
            resultCount={results.length}
            resultNoun={noun}
            sort={sortConfig}
          />

          {empty}
          {!empty &&
            (isLg ? (
              <ul className="grid grid-cols-2 gap-4" data-testid="workout-results" data-result-count={results.length}>
                {visibleCards.map((card) => {
                  const workout = card.kind === "single" ? card.workout : versionFor(card);
                  const selected = selectedCard?.key === card.key;
                  return (
                    <li
                      key={card.key}
                      className="min-w-0"
                      data-category={workout.category}
                      data-type={workout.workoutType}
                      data-versions={card.kind === "group" ? card.versions.length : 1}
                    >
                      <MediaCard
                        className="h-full"
                        onOpen={() => setSelectedKey(card.key)}
                        selected={selected}
                        plate={<WorkoutPlate workout={workout} />}
                        plateTag={
                          card.kind === "single" && card.workout.id === coachPickId ? (
                            <Tag variant="neutral" className="bg-surface text-ink">Coach pick</Tag>
                          ) : card.kind === "group" ? (
                            <Tag variant="neutral" className="bg-surface text-ink">{card.versions.length} versions</Tag>
                          ) : undefined
                        }
                        title={card.kind === "single" ? card.workout.title : card.title}
                        meta={`${workoutMeta(workout)} · ${SETTING_LABEL[workout.setting]}`}
                      />
                    </li>
                  );
                })}
              </ul>
            ) : (
              <ul className="flex flex-col gap-3" data-testid="workout-results" data-result-count={results.length}>
                {visibleCards.map((card) => (
                  <li
                    key={card.key}
                    className="min-w-0"
                    data-category={(card.kind === "single" ? card.workout : versionFor(card)).category}
                    data-type={(card.kind === "single" ? card.workout : versionFor(card)).workoutType}
                    data-versions={card.kind === "group" ? card.versions.length : 1}
                  >
                    {card.kind === "single" ? (
                      <WorkoutRow workout={card.workout} />
                    ) : (
                      <WorkoutGroupCard
                        title={card.title}
                        versions={card.versions}
                        selectedId={versionFor(card).id}
                        onSelect={(id) => pickVersion(card.templateId, id)}
                      />
                    )}
                  </li>
                ))}
              </ul>
            ))}
          {!empty && footer}
        </div>

        {isLg && previewWorkout && selectedCard && (
          <WorkoutPreview
            workout={previewWorkout}
            group={selectedCard.kind === "group" ? { title: selectedCard.title, versions: selectedCard.versions } : undefined}
            onSelect={(id) => selectedCard.kind === "group" && pickVersion(selectedCard.templateId, id)}
          />
        )}
      </div>

      {allOpen && (
        <ResponsiveSheet
          open
          onOpenChange={setAllOpen}
          anchor={allAnchor}
          title="All filters"
          eyebrow={allEyebrow}
          foot={
            <SheetFootActions
              onClear={() =>
                onChange({ times: [], intensities: [], types: [], settings: [], smart: [] })
              }
              clearLabel="Clear all"
              clearDisabled={activeFilterCount({ ...filters, families: [] }) === 0}
              onDone={() => setAllOpen(false)}
              doneLabel={`Show ${results.length} ${results.length === 1 ? noun.one : noun.other}`}
            />
          }
        >
          <div className="flex flex-col gap-5">
            {sheetFacets.map((facet) => (
              <section key={facet.id} aria-label={facet.label} className="flex flex-col gap-2">
                <h3 className="text-[13px] font-semibold text-ink-muted">{facet.label}</h3>
                {facet.content}
              </section>
            ))}
          </div>
        </ResponsiveSheet>
      )}
    </section>
  );
}

function EmptyResults({
  filters,
  context,
  onChange,
  onClearAll,
}: {
  filters: WorkoutFilterState;
  context: WorkoutFilterContext;
  onChange: (patch: Partial<WorkoutFilterState>) => void;
  onClearAll: () => void;
}) {
  const options = dropOneOptions(filters, context).filter((option) => option.count > 0);
  const withoutSearch = filters.query.trim() ? filterWorkouts({ ...filters, query: "" }, context).length : 0;
  const chip =
    "fw-press relative inline-flex h-10 items-center gap-2 rounded-full bg-surface px-3.5 text-[13px] font-bold text-primary-800 ring-1 ring-inset ring-hairline-strong after:absolute after:inset-x-0 after:-inset-y-0.5 after:content-[''] hover:bg-primary-50";
  return (
    <div role="status" className="flex flex-col items-center gap-3 rounded-card border-[1.5px] border-dashed border-primary-200 bg-mint-block px-4 py-6 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-surface text-primary-700">
        <SearchX aria-hidden="true" className="size-5" strokeWidth={2.2} />
      </span>
      <p className="type-card-title text-[20px] text-ink">{describeClash(filters)}</p>
      {options.length > 0 || withoutSearch > 0 ? (
        <>
          <p className="text-sm text-ink-muted">
            {options.length > 0 ? "Drop one filter to see these." : "Clear the search to see these."}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {withoutSearch > 0 && (
              <button
                type="button"
                aria-label={`Clear search, ${withoutSearch} ${withoutSearch === 1 ? "workout" : "workouts"}`}
                onClick={() => onChange({ query: "" })}
                className={chip}
              >
                <X aria-hidden="true" className="size-3.5" strokeWidth={2.4} />
                Clear search
                <span className="font-semibold text-ink-subtle">{withoutSearch}</span>
              </button>
            )}
            {options.map((option) => (
              <button
                key={`${option.key}-${option.value}`}
                type="button"
                aria-label={`Remove ${option.label}, ${option.count} ${option.count === 1 ? "workout" : "workouts"}`}
                onClick={() =>
                  onChange({ [option.key]: (filters[option.key] as string[]).filter((value) => value !== option.value) })
                }
                className={chip}
              >
                <X aria-hidden="true" className="size-3.5" strokeWidth={2.4} />
                {option.label}
                <span className="font-semibold text-ink-subtle">{option.count}</span>
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-ink-muted">No workout matches that search. Try a shorter word.</p>
          <Button variant="secondary" onClick={onClearAll}>
            Clear search
          </Button>
        </>
      )}
    </div>
  );
}

