"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Activity, Footprints, LibraryBig, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { Sheet } from "@/components/ui/sheet";
import { useUndoToast } from "@/components/ui/toast";
import type { WorkoutEntry } from "@/lib/coach/types";
import { todayIsoDate } from "@/lib/fuelwell-data";
import { useWorkoutLog } from "@/lib/use-workout-log";
import { useLatestWeight } from "@/lib/latest-weight";
import { MD_UP, useMediaQuery } from "@/components/patterns/use-media-query";
import { MANUAL_ACTIVITY_OPTIONS, buildManualWorkoutEntry, estimateWorkoutCalories } from "@/lib/workout-estimates";
import {
  EMPTY_FILTERS,
  QUICK_PICKS,
  compactCategory,
  familyCounts,
  filterWorkouts,
  filtersFromParams,
  type WorkoutFilterContext,
  type WorkoutFilterState,
  type WorkoutSort,
} from "@/lib/workout-filters";
import { activityWeek, movedSummary, repeatCandidates, useWorkoutHistory } from "@/lib/workout-history";
import { buildActivityLog, calculateFitnessTotals, useActivitySource } from "@/components/daily-detail/activity-log";
import { workouts, type WorkoutCategory as Category } from "@/lib/workout-library";
import { LogActivityCard } from "./log-activity-card";
import { DoItAgain, TodayActivity } from "./today-activity";
import { WorkoutLibraryPanel } from "./workout-library-panel";
import {
  BrowseByMovement,
  CoachPickCard,
  OtherOptions,
  QuickPicks,
  WeekStrip,
  type CoachInput,
  type PickReason,
} from "./workout-hub";

interface DailyVerdict {
  label: string;
  detail: string;
  source: string;
  recommendedId: string;
  inputs: CoachInput[];
}

const CATEGORY_LABEL: Record<Category, string> = {
  full: "Full body",
  upper: "Upper body",
  lower: "Lower body",
  core: "Core",
  mobility: "Mobility",
  cardio: "Cardio",
};

function buildCoachRecommendation(logged: readonly WorkoutEntry[]) {
  const recent = logged.slice(-6);
  const counts = new Map<Category, number>();
  for (const entry of recent) {
    const category = compactCategory(`${entry.category} ${entry.name}`);
    if (category) counts.set(category, (counts.get(category) ?? 0) + 1);
  }
  const preferredOrder: Category[] = ["full", "upper", "lower", "mobility", "core", "cardio"];
  const undertrained =
    preferredOrder
      .map((category) => ({ category, count: counts.get(category) ?? 0 }))
      .sort((a, b) => a.count - b.count)[0]?.category ?? "full";
  const recentNames = new Set(recent.map((entry) => entry.name.toLowerCase()));
  const pool = workouts.filter((workout) => {
    if (recentNames.has(workout.title.toLowerCase())) return false;
    if (undertrained === "lower" && workout.intensity === "Hard") return false;
    return workout.category === undertrained || workout.category === "full";
  });
  const pick =
    pool.find((workout) => workout.recoveryCost.toLowerCase().includes("low")) ??
    pool.find((workout) => workout.intensity !== "Hard") ??
    workouts[0];
  const options = workouts
    .filter(
      (workout) =>
        workout.id !== pick.id && (workout.category === pick.category || workout.workoutType === pick.workoutType),
    )
    .slice(0, 3);
  const reason: PickReason =
    recent.length === 0
      ? { label: "Balanced first pick", icon: Scale }
      : { label: `${CATEGORY_LABEL[undertrained]} least trained lately`, icon: Scale };
  return { pick, options, reason };
}

const WALKING = MANUAL_ACTIVITY_OPTIONS.find((option) => option.id === "walking") ?? MANUAL_ACTIVITY_OPTIONS[0];

function scrollAppToTop() {
  document.querySelector("main")?.scrollTo({ top: 0 });
}

export function WorkoutsView({
  verdict,
  initialBodyPart,
  initialWorkoutType,
  initialQuery,
}: {
  verdict: DailyVerdict;
  initialBodyPart?: string;
  initialWorkoutType?: string;
  initialQuery?: string;
}) {
  const params = useSearchParams();
  const deepLinked = Boolean(initialQuery?.trim() || initialBodyPart || initialWorkoutType);
  const showLibrary = params.get("view") === "library" || (deepLinked && params.get("view") !== "hub");
  const [filters, setFilters] = useState<WorkoutFilterState>(() =>
    filtersFromParams({ q: initialQuery, body: initialBodyPart, type: initialWorkoutType }),
  );
  const [sort, setSort] = useState<WorkoutSort>("best");
  const [sheetOpen, setSheetOpen] = useState(false);
  const isDesktop = useMediaQuery(MD_UP);
  const activityOpen = sheetOpen && !isDesktop;
  const desktopCardRef = useRef<HTMLElement>(null);
  const setActivityOpen = (open: boolean) => {
    if (open && isDesktop) {
      desktopCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      desktopCardRef.current?.querySelector<HTMLButtonElement>("button[aria-pressed='true']")?.focus({ preventScroll: true });
      return;
    }
    setSheetOpen(open);
  };
  const libraryHeadingRef = useRef<HTMLHeadingElement>(null);
  const openedInApp = useRef(false);
  const focusLibrary = useRef(false);

  const { workouts: todayEntries, addWorkout, removeWorkout, updateWorkout } = useWorkoutLog();
  const today = todayIsoDate();
  const history = useWorkoutHistory(today);
  const { weight } = useLatestWeight();
  const { showUndo, undoToast } = useUndoToast();

  const allEntries = useMemo(
    () =>
      Object.keys(history.days)
        .sort()
        .flatMap((day) => history.days[day] ?? []),
    [history.days],
  );
  const coach = useMemo(() => buildCoachRecommendation(allEntries), [allEntries]);
  const context = useMemo<WorkoutFilterContext>(() => {
    const recent = allEntries.slice(-8);
    return {
      coachIds: new Set([coach.pick.id, ...coach.options.map((workout) => workout.id)]),
      recentNames: new Set(recent.map((entry) => entry.name.toLowerCase())),
      recentCategories: new Set(
        recent.map((entry) => compactCategory(`${entry.category} ${entry.name}`)).filter((value): value is Category => Boolean(value)),
      ),
    };
  }, [allEntries, coach]);
  const { workouts: sourceWorkouts, includeSamples } = useActivitySource();
  const todayMinutes = useMemo(
    () => calculateFitnessTotals(buildActivityLog({ workouts: sourceWorkouts, includeSamples })).minutes,
    [sourceWorkouts, includeSamples],
  );
  const strip = useMemo(
    () => activityWeek(today, history.days, includeSamples, todayMinutes),
    [history.days, includeSamples, today, todayMinutes],
  );
  const moved = movedSummary(strip);
  const repeats = useMemo(() => repeatCandidates(today, history.days), [history.days, today]);
  const recentActivityNames = useMemo(
    () =>
      [...allEntries]
        .filter((entry) => entry.source === "manual_activity")
        .sort((a, b) => b.loggedAt.localeCompare(a.loggedAt))
        .map((entry) => entry.name),
    [allEntries],
  );
  const familyTotals = useMemo(() => familyCounts(context), [context]);
  const quickCounts = useMemo(
    () =>
      Object.fromEntries(
        QUICK_PICKS.map((pick) => [pick.id, filterWorkouts({ ...EMPTY_FILTERS, ...pick.patch }, context).length]),
      ) as Record<(typeof QUICK_PICKS)[number]["id"], number>,
    [context],
  );

  useEffect(() => {
    if (!showLibrary || !focusLibrary.current) return;
    focusLibrary.current = false;
    const frame = window.requestAnimationFrame(() => {
      scrollAppToTop();
      libraryHeadingRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [showLibrary]);

  const openLibrary = useCallback((patch?: Partial<WorkoutFilterState>) => {
    if (patch) setFilters({ ...EMPTY_FILTERS, ...patch });
    openedInApp.current = true;
    focusLibrary.current = true;
    window.history.pushState(null, "", "?view=library");
  }, []);

  const closeLibrary = useCallback(() => {
    if (openedInApp.current) {
      openedInApp.current = false;
      window.history.back();
    } else {
      window.history.pushState(null, "", window.location.pathname);
    }
    window.requestAnimationFrame(scrollAppToTop);
  }, []);

  const logWithUndo = useCallback(
    async (entry: WorkoutEntry) => {
      const result = await addWorkout(entry);
      if (result.ok) {
        showUndo(`${entry.name}, ${entry.durationMin} min added`, () => void removeWorkout(entry.id));
      }
      return result;
    },
    [addWorkout, removeWorkout, showUndo],
  );

  const deleteWithUndo = useCallback(
    async (entry: WorkoutEntry) => {
      const result = await removeWorkout(entry.id);
      if (result.ok) {
        showUndo(`Removed ${entry.name}, ${entry.durationMin} min`, () => void addWorkout(entry));
      }
      return result;
    },
    [addWorkout, removeWorkout, showUndo],
  );

  const repeatEntry = useCallback(
    (entry: WorkoutEntry) => {
      void logWithUndo({
        ...entry,
        id: `${entry.source === "manual_activity" ? "manual" : "again"}-${entry.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now()}`,
        loggedAt: new Date().toISOString(),
      });
    },
    [logWithUndo],
  );

  const walk30 = () =>
    void logWithUndo(
      buildManualWorkoutEntry({
        option: WALKING,
        minutes: 30,
        calories: estimateWorkoutCalories({ met: WALKING.met, minutes: 30, weightKg: weight?.kg }),
      }),
    );

  if (showLibrary) {
    return (
      <div className="px-4 pt-2 md:px-9 md:pt-8">
        <WorkoutLibraryPanel
          filters={filters}
          onChange={(patch) => setFilters((current) => ({ ...current, ...patch }))}
          onClearAll={() => setFilters(EMPTY_FILTERS)}
          sort={sort}
          onSortChange={setSort}
          context={context}
          coachPickId={coach.pick.id}
          onBack={closeLibrary}
          headingRef={libraryHeadingRef}
        />
        {undoToast}
      </div>
    );
  }

  const sample = includeSamples;
  const verdictLine =
    history.loaded && moved.moved > 0
      ? `Moved ${moved.moved} of ${moved.sofar} ${moved.sofar === 1 ? "day" : "days"} so far this week.`
      : `Today's pick: ${coach.pick.title}`;

  return (
    <div className="space-y-5 px-4 pt-2 md:space-y-6 md:px-9 md:pt-8">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <PageHeader title="Workouts" verdict={verdictLine} />
        <div className="grid grid-cols-2 gap-2.5 md:flex">
          <Button variant="secondary" size="lg" onClick={() => openLibrary()} className="min-w-0 max-[379px]:px-3">
            <LibraryBig aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.2} />
            Library
          </Button>
          <Button
            variant="secondary"
            size="lg"
            onClick={() => setActivityOpen(true)}
            aria-haspopup="dialog"
            className="min-w-0 max-[379px]:px-3 md:hidden"
          >
            <Activity aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.2} />
            Log activity
          </Button>
        </div>
      </div>

      <MovementEntry />

      <div className="grid min-w-0 gap-5 md:gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-8 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-5 md:gap-6">
          <WeekStrip days={strip} sample={sample} onToday={() => setActivityOpen(true)} />
          <CoachPickCard pick={coach.pick} reason={coach.reason} inputs={verdict.inputs} />
          <OtherOptions options={coach.options} />
          <BrowseByMovement
            counts={familyTotals}
            onFamily={(family) => openLibrary({ families: [family] })}
            onLibrary={() => openLibrary()}
          />
        </div>

        <div className="flex min-w-0 flex-col gap-5 md:gap-6">
          <section
            ref={desktopCardRef}
            className="hidden scroll-mt-6 rounded-card border border-hairline bg-surface p-4 shadow-e2 md:block"
            aria-label="Log activity"
          >
            {isDesktop && (
              <LogActivityCard heading="Log activity" recentNames={recentActivityNames} onAdd={logWithUndo} />
            )}
          </section>
          <QuickPicks
            counts={quickCounts}
            onPick={(id) => openLibrary(QUICK_PICKS.find((pick) => pick.id === id)?.patch as Partial<WorkoutFilterState>)}
          />
          <TodayActivity entries={todayEntries} onDelete={deleteWithUndo} onUpdate={updateWorkout} />
          <DoItAgain candidates={repeats} onRepeat={repeatEntry} />
          <section aria-labelledby="something-else-heading" className="md:hidden">
            <h2 id="something-else-heading" className="mb-3 type-card-title text-[21px] text-ink">
              Did something else?
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              <Button variant="secondary" size="lg" onClick={walk30} className="min-w-0 max-[379px]:px-3">
                <Footprints aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.2} />
                Walk 30 min
              </Button>
              <Button variant="secondary" size="lg" onClick={() => setActivityOpen(true)} aria-haspopup="dialog" className="min-w-0">
                Other activity
              </Button>
            </div>
          </section>
        </div>
      </div>

      <Sheet open={activityOpen} onOpenChange={setActivityOpen} title="Log activity" closeLabel="Close Log activity">
        <LogActivityCard
          recentNames={recentActivityNames}
          onAdd={logWithUndo}
          onAdded={() => setActivityOpen(false)}
          search
        />
      </Sheet>
      {undoToast}
    </div>
  );
}

/** The way into Today's movement from the Move tab (DECISIONS lead call D). */
function MovementEntry() {
  const views = [
    { label: "Timeline", href: "/app/activity" },
    { label: "Totals", href: "/app/fitness" },
    { label: "Recovery", href: "/app/recovery" },
  ];
  return (
    <nav
      aria-label="Today's movement"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-card border border-hairline bg-surface px-4 py-3 shadow-e1"
    >
      <span className="font-heading text-[19px] text-ink">Today&apos;s movement</span>
      <span className="flex flex-1 flex-wrap gap-2 md:flex-none">
        {views.map((view) => (
          <Link
            key={view.href}
            href={view.href}
            className="fw-press inline-flex min-h-11 items-center rounded-full bg-track px-4 text-[14px] font-bold text-primary-800 hover:bg-primary-50 md:min-h-9"
          >
            {view.label}
          </Link>
        ))}
      </span>
    </nav>
  );
}
