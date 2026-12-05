"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Info,
  ListFilter,
  Pencil,
  Plus,
  Search,
  SearchX,
  Save,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  Button,
  buttonBaseStyles,
  buttonSizeStyles,
  buttonVariantStyles,
} from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { ListCard } from "@/components/ui/list-card";
import { MintBlock } from "@/components/ui/mint-block";
import { PageHeader } from "@/components/ui/page-header";
import { SectionHeader } from "@/components/ui/section-header";
import { cn } from "@/lib/utils/cn";
import { useWorkoutLog } from "@/lib/use-workout-log";
import {
  MANUAL_ACTIVITY_OPTIONS,
  PROFILE_WEIGHT_LB,
  PROFILE_AGE,
  buildManualWorkoutEntry,
  estimateMinutesFromDistance,
  estimateWorkoutCalories,
} from "@/lib/workout-estimates";
import {
  searchWorkouts,
  workouts,
  workoutHref,
  getWorkoutLengthBucket,
  type WorkoutCategory as Category,
  type WorkoutLengthBucket,
  type WorkoutType,
} from "@/lib/workout-library";

type BodyPartFilter = "all" | Category;
type WorkoutTypeFilter = "all" | WorkoutType;
type LengthFilter = "all" | WorkoutLengthBucket;
type IntensityFilter = "all" | "Light" | "Easy" | "Moderate" | "Hard";
type QuickFilter = "recent" | "coach" | "low-recovery" | "minimal-equipment";

const WORKOUTS_PER_PAGE = 20;

const bodyPartFilters: { id: BodyPartFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "upper", label: "Upper" },
  { id: "lower", label: "Lower" },
  { id: "full", label: "Full body" },
  { id: "core", label: "Core" },
  { id: "mobility", label: "Mobility" },
  { id: "cardio", label: "Cardio" },
];

const workoutTypeFilters: { id: WorkoutTypeFilter; label: string }[] = [
  { id: "all", label: "All types" },
  { id: "Strength", label: "Strength" },
  { id: "Cardio", label: "Cardio" },
  { id: "Mobility", label: "Mobility" },
  { id: "Recovery", label: "Recovery" },
  { id: "Conditioning", label: "Conditioning" },
];

const lengthFilters: { id: LengthFilter; label: string }[] = [
  { id: "all", label: "Any length" },
  { id: "under-20", label: "<20 min" },
  { id: "20-35", label: "20-35 min" },
  { id: "35-50", label: "35-50 min" },
  { id: "50-plus", label: "50+ min" },
];

const intensityFilters: { id: IntensityFilter; label: string }[] = [
  { id: "all", label: "Any intensity" },
  { id: "Light", label: "Light" },
  { id: "Easy", label: "Easy" },
  { id: "Moderate", label: "Moderate" },
  { id: "Hard", label: "Hard" },
];

const quickFilters: { id: QuickFilter; label: string }[] = [
  { id: "coach", label: "Coach recommended" },
  { id: "recent", label: "Recent workouts" },
  { id: "low-recovery", label: "Low recovery cost" },
  { id: "minimal-equipment", label: "Minimal equipment" },
];

interface DailyVerdict {
  label: string;
  detail: string;
  source: string;
  recommendedId: string;
}

/** Read-only tag (README 8.3): pill, 12/700, tint fill, no ring. */
const tagClass =
  "inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold leading-none";

/** Training is teal everywhere (tones.ts `workout`), so the body-part tag carries it. */
const trainingTagClass = "bg-teal-50 text-teal-700";
const neutralTagClass = "bg-page text-ink-muted";

const filterLabelClass = "text-[13px] font-semibold text-ink";

const filterRowLabelClass = "w-20 shrink-0 text-[13px] font-semibold leading-4 text-ink-muted";

const fieldClass =
  "h-12 w-full min-w-0 rounded-full bg-surface px-4 text-base text-ink outline-none ring-1 ring-inset ring-hairline-strong transition placeholder:text-ink-subtle focus-visible:ring-2 focus-visible:ring-primary-500";

const filterSelectClass = cn(fieldClass, "mt-1.5");

const editFieldClass =
  "min-h-11 w-full min-w-0 rounded-full bg-surface px-3.5 text-base text-ink outline-none ring-1 ring-inset ring-hairline-strong focus-visible:ring-2 focus-visible:ring-primary-500";

const smallSecondaryClass =
  "fw-press inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-surface px-3.5 text-[13px] font-bold text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50 md:min-h-9";

function parseBodyPart(value?: string): BodyPartFilter {
  return bodyPartFilters.some((filter) => filter.id === value)
    ? (value as BodyPartFilter)
    : "all";
}

function parseWorkoutType(value?: string): WorkoutTypeFilter {
  return workoutTypeFilters.some((filter) => filter.id === value)
    ? (value as WorkoutTypeFilter)
    : "all";
}

function compactCategory(category: string): Category | null {
  const lower = category.toLowerCase();
  if (lower.includes("upper") || lower.includes("strength")) return "upper";
  if (lower.includes("lower") || lower.includes("ride") || lower.includes("run")) return "lower";
  if (lower.includes("core")) return "core";
  if (lower.includes("mobility") || lower.includes("recovery")) return "mobility";
  if (lower.includes("cardio") || lower.includes("walk") || lower.includes("bike")) return "cardio";
  if (lower.includes("full")) return "full";
  return null;
}

function buildCoachRecommendation(logged: ReturnType<typeof useWorkoutLog>["workouts"]) {
  const recent = logged.slice(-6);
  const counts = new Map<Category, number>();
  for (const entry of recent) {
    const category = compactCategory(`${entry.category} ${entry.name}`);
    if (category) counts.set(category, (counts.get(category) ?? 0) + 1);
  }
  const preferredOrder: Category[] = ["full", "upper", "lower", "mobility", "core", "cardio"];
  const undertrained = preferredOrder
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
    .filter((workout) => workout.id !== pick.id && (workout.category === pick.category || workout.workoutType === pick.workoutType))
    .slice(0, 3);
  const reason =
    recent.length === 0
      ? "No recent logged workout pattern yet, so FuelWell starts with a balanced, low-risk session."
      : `${undertrained === "full" ? "Full-body" : pick.categoryLabel} is least represented in your last ${recent.length} logged workouts, so this keeps the week balanced without repeating the same stress.`;
  return { pick, options, reason, undertrained };
}

function ManualActivityPlanner({
  onAdd,
}: {
  onAdd: ReturnType<typeof useWorkoutLog>["addWorkout"];
}) {
  const [activityId, setActivityId] = useState(MANUAL_ACTIVITY_OPTIONS[0].id);
  const [minutes, setMinutes] = useState(30);
  const [distance, setDistance] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const option =
    MANUAL_ACTIVITY_OPTIONS.find((activity) => activity.id === activityId) ??
    MANUAL_ACTIVITY_OPTIONS[0];
  const distanceNumber = Number.parseFloat(distance);
  const distanceMinutes = estimateMinutesFromDistance(option, Number.isFinite(distanceNumber) ? distanceNumber : 0);
  const resolvedMinutes = distanceMinutes > 0 ? distanceMinutes : minutes;
  const calories = estimateWorkoutCalories({ met: option.met, minutes: resolvedMinutes });

  return (
    <Card className="space-y-4">
      <SectionHeader
        title="Custom activity details"
        description="Log any activity with minutes, distance, and an estimated burn."
      />

      <div className="grid gap-3">
        <label className="block">
          <span className={filterLabelClass}>Activity type</span>
          <select
            value={activityId}
            onChange={(event) => setActivityId(event.target.value)}
            className={filterSelectClass}
          >
            {MANUAL_ACTIVITY_OPTIONS.map((activity) => (
              <option key={activity.id} value={activity.id}>
                {activity.label}
              </option>
            ))}
          </select>
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block min-w-0">
            <span className={filterLabelClass}>Minutes</span>
            <input
              type="number"
              min={1}
              value={minutes}
              onChange={(event) => setMinutes(Number(event.target.value))}
              className={filterSelectClass}
            />
          </label>
          <label className="block min-w-0">
            <span className={filterLabelClass}>Distance</span>
            <input
              type="number"
              min={0}
              step="0.1"
              value={distance}
              onChange={(event) => setDistance(event.target.value)}
              placeholder="Optional mi"
              className={filterSelectClass}
            />
          </label>
        </div>
      </div>

      <div className="rounded-inner bg-page px-4 py-3">
        <p className="flex flex-wrap items-baseline gap-x-1.5">
          <span className="type-figure text-ink">{calories}</span>
          <span className="text-xs font-semibold text-ink-muted">active kcal</span>
        </p>
        <p className="mt-1.5 text-xs leading-5 text-ink-muted">
          Estimate uses {resolvedMinutes} min, {option.label.toLowerCase()} intensity, preview age {PROFILE_AGE}, and profile weight {PROFILE_WEIGHT_LB} lb.
        </p>
      </div>

      <Button
        type="button"
        loading={isSaving}
        onClick={async () => {
          if (resolvedMinutes <= 0 || isSaving) return;
          setIsSaving(true);
          setSaveError(null);
          const result = await onAdd(
            buildManualWorkoutEntry({
              option,
              minutes: resolvedMinutes,
              distanceMiles:
                Number.isFinite(distanceNumber) && distanceNumber > 0 ? distanceNumber : undefined,
              calories,
            })
          );
          setIsSaving(false);
          if (!result.ok) {
            setSaveError(result.error);
            return;
          }
          setMinutes(30);
          setDistance("");
        }}
        className="w-full"
      >
        {!isSaving && <Plus className="h-3.5 w-3.5 shrink-0" strokeWidth={2.4} />}
        {isSaving ? "Saving activity..." : "Add activity"}
      </Button>
      {saveError && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-inner border border-accent-200 bg-accent-50 px-3.5 py-2.5 text-sm text-accent-700"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
          <span className="min-w-0">{saveError}</span>
        </p>
      )}
    </Card>
  );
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
  const [bodyPart, setBodyPart] = useState<BodyPartFilter>(parseBodyPart(initialBodyPart));
  const [workoutType, setWorkoutType] = useState<WorkoutTypeFilter>(
    parseWorkoutType(initialWorkoutType)
  );
  const [lengthFilter, setLengthFilter] = useState<LengthFilter>("all");
  const [intensityFilter, setIntensityFilter] = useState<IntensityFilter>("all");
  const [activeQuickFilters, setActiveQuickFilters] = useState<QuickFilter[]>([]);
  const [workoutQuery, setWorkoutQuery] = useState(initialQuery ?? "");
  // Auto-expanded: a first-time visitor should see the coach pick, not a
  // page of collapsed accordions (audit W7).
  const [showRecommendation, setShowRecommendation] = useState(true);
  const [showActivityPlanner, setShowActivityPlanner] = useState(false);
  const [showWorkoutLibrary, setShowWorkoutLibrary] = useState(
    () =>
      Boolean(initialQuery?.trim()) ||
      parseBodyPart(initialBodyPart) !== "all" ||
      parseWorkoutType(initialWorkoutType) !== "all"
  );
  const [currentPage, setCurrentPage] = useState(1);
  const [showAllMobileColumns, setShowAllMobileColumns] = useState(false);
  const [tableScrollable, setTableScrollable] = useState(false);
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const libraryRef = useRef<HTMLElement>(null);
  const libraryHeadingRef = useRef<HTMLHeadingElement>(null);
  const shouldFocusLibraryRef = useRef(false);
  // Shared store: workouts logged from Coach chat show up here too (D-gate).
  const {
    workouts: loggedWorkouts,
    addWorkout,
    removeWorkout,
    updateWorkout,
  } = useWorkoutLog();
  const [editingWorkoutId, setEditingWorkoutId] = useState<string | null>(null);
  const [editMinutes, setEditMinutes] = useState(0);
  const [editCalories, setEditCalories] = useState(0);
  const coachRecommendation = useMemo(
    () => buildCoachRecommendation(loggedWorkouts),
    [loggedWorkouts]
  );
  const coachRecommendedIds = useMemo(
    () => new Set([coachRecommendation.pick.id, ...coachRecommendation.options.map((workout) => workout.id)]),
    [coachRecommendation.options, coachRecommendation.pick.id]
  );
  const recentWorkoutNames = useMemo(
    () => new Set(loggedWorkouts.slice(-8).map((workout) => workout.name.toLowerCase())),
    [loggedWorkouts]
  );

  const visible = useMemo(() => {
    const base = workoutQuery.trim() ? searchWorkouts(workoutQuery) : workouts;
    const filtered = base.filter((workout) => {
      const matchesBodyPart = bodyPart === "all" || workout.category === bodyPart;
      const matchesType = workoutType === "all" || workout.workoutType === workoutType;
      const matchesLength = lengthFilter === "all" || getWorkoutLengthBucket(workout) === lengthFilter;
      const matchesIntensity =
        intensityFilter === "all" || workout.intensity === intensityFilter;
      const matchesQuickFilters = activeQuickFilters.every((filter) => {
        if (filter === "coach") return coachRecommendedIds.has(workout.id);
        if (filter === "recent") {
          return (
            recentWorkoutNames.has(workout.title.toLowerCase()) ||
            loggedWorkouts.some((entry) => compactCategory(`${entry.category} ${entry.name}`) === workout.category)
          );
        }
        if (filter === "low-recovery") return workout.recoveryCost.toLowerCase().includes("low");
        if (filter === "minimal-equipment") {
          return /bodyweight|minimal|none|mat|outdoors/i.test(workout.equipment);
        }
        return true;
      });
      return (
        matchesBodyPart &&
        matchesType &&
        matchesLength &&
        matchesIntensity &&
        matchesQuickFilters
      );
    });
    if (!workoutQuery.trim()) return filtered;
    // Curated workouts surface before the generated permutations so a search
    // like "core" leads with the hand-built sessions instead of variant rows.
    return [
      ...filtered.filter((workout) => !workout.id.startsWith("generated-")),
      ...filtered.filter((workout) => workout.id.startsWith("generated-")),
    ];
  }, [
    activeQuickFilters,
    bodyPart,
    coachRecommendedIds,
    intensityFilter,
    lengthFilter,
    loggedWorkouts,
    recentWorkoutNames,
    workoutQuery,
    workoutType,
  ]);
  const totalPages = Math.max(1, Math.ceil(visible.length / WORKOUTS_PER_PAGE));
  const activePage = Math.min(currentPage, totalPages);
  const paginatedWorkouts = useMemo(
    () => visible.slice((activePage - 1) * WORKOUTS_PER_PAGE, activePage * WORKOUTS_PER_PAGE),
    [activePage, visible]
  );

  useEffect(() => {
    const scroller = tableScrollRef.current;
    if (!showWorkoutLibrary || !scroller) return;
    // ResizeObserver fires once on observe, covering the initial measure.
    const observer = new ResizeObserver(() =>
      setTableScrollable(scroller.scrollWidth > scroller.clientWidth + 1)
    );
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [showWorkoutLibrary, showAllMobileColumns, paginatedWorkouts]);

  useEffect(() => {
    if (!showWorkoutLibrary || !shouldFocusLibraryRef.current) return;
    shouldFocusLibraryRef.current = false;
    const frame = window.requestAnimationFrame(() => {
      libraryRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      libraryHeadingRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [showWorkoutLibrary]);

  const recommended = coachRecommendation.pick;
  const hasActiveFilters =
    bodyPart !== "all" ||
    workoutType !== "all" ||
    lengthFilter !== "all" ||
    intensityFilter !== "all" ||
    activeQuickFilters.length > 0 ||
    workoutQuery.trim().length > 0;

  function toggleQuickFilter(filter: QuickFilter) {
    setCurrentPage(1);
    setActiveQuickFilters((current) =>
      current.includes(filter)
        ? current.filter((item) => item !== filter)
        : [...current, filter]
    );
  }

  function openWorkoutLibrary() {
    shouldFocusLibraryRef.current = true;
    if (showWorkoutLibrary) {
      libraryRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      libraryHeadingRef.current?.focus({ preventScroll: true });
      shouldFocusLibraryRef.current = false;
      return;
    }
    setShowWorkoutLibrary(true);
  }

  return (
    <div className="space-y-5 px-4 pt-2 md:space-y-8 md:px-9 md:pt-8">
      <PageHeader
        title="Workouts"
        verdict={`Today's pick: ${recommended.title}`}
        description="Browse on your own, or let your coach pick today."
      />

      <div className="grid min-w-0 gap-4 md:grid-cols-[minmax(0,1fr)_352px] md:items-start md:gap-10">
        {/* Path 1: Coach recommends */}
        <MintBlock as="section" className="min-w-0" data-testid="workout-recommendation">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="type-eyebrow text-primary-700">Coach recommends</h2>
            <span className={cn(tagClass, "hidden bg-surface text-primary-800 sm:inline-flex")}>
              Start here
            </span>
          </div>

          {!showRecommendation ? (
            <Button onClick={() => setShowRecommendation(true)} className="mt-3 w-full">
              Show today&apos;s pick
              <ArrowRight className="h-3.5 w-3.5 shrink-0" strokeWidth={2.4} />
            </Button>
          ) : (
            <>
              <h3 className="mt-2 type-statement text-[22px] text-ink">{recommended.title}</h3>
              <p className="mt-1.5 text-sm leading-normal text-neutral-600 sm:hidden">
                Built from recent workouts, goals, and recovery.
              </p>
              <p className="mt-1.5 hidden text-sm leading-normal text-neutral-600 sm:block">
                Built from your recent workout pattern, current goals, soreness cost, and available body context.
              </p>
              {/* Aligned metadata row: length, effort, kit — the three
                  questions asked before committing to a session. */}
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className={cn(tagClass, "bg-surface text-primary-800")}>{recommended.duration}</span>
                <span className={cn(tagClass, "bg-surface text-primary-800")}>{recommended.intensity}</span>
                <span
                  className={cn(tagClass, "min-w-0 bg-surface text-primary-800")}
                  title={recommended.equipment}
                >
                  <span className="truncate">{recommended.equipment}</span>
                </span>
              </div>
              <p className="mt-3 text-sm leading-normal text-neutral-600">
                {coachRecommendation.reason}
              </p>
              <div className="mt-3 hidden gap-2 sm:grid">
                {coachRecommendation.options.slice(0, 2).map((option) => (
                  <Link
                    key={option.id}
                    href={workoutHref(option.id)}
                    className="fw-press flex min-h-11 items-center justify-between gap-3 rounded-inner bg-surface px-3.5 py-2.5 ring-1 ring-inset ring-hairline-strong hover:ring-primary-200"
                  >
                    <span className="min-w-0 truncate text-sm font-semibold text-ink">{option.title}</span>
                    <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs text-ink-muted">
                      {option.duration}
                      <ChevronRight className="h-4 w-4 text-primary-700" strokeWidth={2} aria-hidden="true" />
                    </span>
                  </Link>
                ))}
              </div>
              <details className="group mt-3 sm:hidden">
                <summary className="fw-press flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-inner bg-surface px-3.5 py-2 text-[13px] font-bold text-primary-800 ring-1 ring-inset ring-hairline-strong">
                  Other options
                  <ChevronDown className="h-4 w-4 shrink-0 transition-transform duration-200 ease-out-soft group-open:rotate-180" strokeWidth={2} />
                </summary>
                <div className="mt-2 grid gap-2">
                  {coachRecommendation.options.slice(0, 2).map((option) => (
                    <Link
                      key={option.id}
                      href={workoutHref(option.id)}
                      className="fw-press flex min-h-11 items-center justify-between gap-3 rounded-inner bg-surface px-3.5 py-2.5 ring-1 ring-inset ring-hairline-strong"
                    >
                      <span className="min-w-0 truncate text-sm font-semibold text-ink">{option.title}</span>
                      <span className="shrink-0 whitespace-nowrap text-xs text-ink-muted">{option.duration}</span>
                    </Link>
                  ))}
                </div>
              </details>
              <Link
                href={workoutHref(recommended.id)}
                className={cn(buttonBaseStyles, buttonVariantStyles.primary, buttonSizeStyles.lg, "mt-4 w-full sm:w-auto")}
              >
                Preview this workout
                <ArrowRight className="h-3.5 w-3.5 shrink-0" strokeWidth={2.4} />
              </Link>
            </>
          )}
          <Link
            href="/app/coach?prompt=Help%20me%20customize%20today%27s%20workout%20recommendation."
            className={cn(
              buttonBaseStyles,
              buttonVariantStyles.secondary,
              buttonSizeStyles.md,
              "mt-2 w-full sm:ml-2 sm:w-auto"
            )}
          >
            <span className="sm:hidden">Customize</span>
            <span className="hidden sm:inline">Customize with Coach</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" strokeWidth={2.4} />
          </Link>
        </MintBlock>

        <div className="grid min-w-0 grid-cols-2 items-stretch gap-3 md:grid-cols-1 md:gap-4">
          {/* Path 2: Pick my own */}
          <Card padding="sm" className="flex min-w-0 flex-col gap-3">
            <div className="flex min-w-0 flex-col items-start gap-2">
              <ListFilter className="h-5 w-5 shrink-0 text-primary-700" strokeWidth={2} aria-hidden="true" />
              <div className="min-w-0">
                <h2 className="type-card-title text-ink">Pick my own</h2>
                <p className="mt-1 hidden text-sm leading-normal text-ink-muted sm:block">
                  Search and filter the full library when you want to choose the session yourself.
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="secondary"
              aria-label={showWorkoutLibrary ? "Hide workout library" : "Browse workout library"}
              aria-expanded={showWorkoutLibrary}
              aria-controls="workout-library"
              onClick={showWorkoutLibrary ? () => setShowWorkoutLibrary(false) : openWorkoutLibrary}
              className="mt-auto w-full px-2 text-[13px] sm:px-4 sm:text-sm"
            >
              {showWorkoutLibrary ? "Hide library" : "Browse library"}
              <ChevronDown
                className={cn(
                  "h-4 w-4 shrink-0 transition-transform duration-200 ease-out-soft",
                  showWorkoutLibrary && "rotate-180"
                )}
                strokeWidth={2.4}
              />
            </Button>
          </Card>

          <Card padding="sm" className="flex min-w-0 flex-col gap-3">
            <div className="flex min-w-0 flex-col items-start gap-2">
              <Activity className="h-5 w-5 shrink-0 text-primary-700" strokeWidth={2} aria-hidden="true" />
              <div className="min-w-0">
                <h2 className="type-card-title text-ink">Activity</h2>
                <p className="mt-1 hidden text-sm leading-normal text-ink-muted sm:block">
                  Log minutes or distance for walking, running, sports, and more.
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="secondary"
              aria-expanded={showActivityPlanner}
              aria-controls="custom-activity-planner"
              onClick={() => setShowActivityPlanner((current) => !current)}
              className="mt-auto w-full px-2 text-[13px] sm:px-4 sm:text-sm"
            >
              {showActivityPlanner ? "Hide activity" : "Log activity"}
              <ChevronDown
                className={cn(
                  "h-4 w-4 shrink-0 transition-transform duration-200 ease-out-soft",
                  showActivityPlanner && "rotate-180"
                )}
                strokeWidth={2.4}
              />
            </Button>
          </Card>

          {showActivityPlanner && (
            <div id="custom-activity-planner" className="col-span-2 min-w-0 md:col-span-1">
              <ManualActivityPlanner onAdd={addWorkout} />
            </div>
          )}
        </div>
      </div>

      {loggedWorkouts.length > 0 && (
        <section className="min-w-0 space-y-3" data-testid="logged-workouts">
          <SectionHeader
            as="h2"
            title="Recent activity"
            action={<Badge variant="default">Editable today</Badge>}
          />
          <ListCard as="ul">
            {loggedWorkouts
              .slice(-5)
              .reverse()
              .map((w) => (
                <li key={w.id} className="grid gap-3 px-4 py-3 md:grid-cols-[1fr_auto] md:items-center">
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-semibold leading-snug text-ink">{w.name}</p>
                    <p className="mt-0.5 text-xs leading-5 text-ink-muted">
                      {w.category} · {w.durationMin} min ·{" "}
                      {w.calories ? <>{w.calories} active kcal</> : "burn not estimated"}
                    </p>
                  </div>
                  {editingWorkoutId === w.id ? (
                    <div className="grid gap-2 sm:grid-cols-[6rem_7rem_auto]">
                      <input
                        type="number"
                        min={1}
                        value={editMinutes}
                        onChange={(event) => setEditMinutes(Number(event.target.value))}
                        className={editFieldClass}
                        aria-label="Edit workout minutes"
                      />
                      <input
                        type="number"
                        min={0}
                        value={editCalories}
                        onChange={(event) => setEditCalories(Number(event.target.value))}
                        className={editFieldClass}
                        aria-label="Edit workout calories"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          updateWorkout(w.id, {
                            durationMin: Math.max(1, editMinutes),
                            calories: Math.max(0, editCalories),
                            source: "manual_edit",
                          });
                          setEditingWorkoutId(null);
                        }}
                        className={cn(buttonBaseStyles, buttonVariantStyles.primary, buttonSizeStyles.sm)}
                      >
                        <Save className="h-3.5 w-3.5 shrink-0" strokeWidth={2.4} />
                        Save
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 md:justify-end">
                      <span className="shrink-0 text-xs text-ink-muted">
                        {new Date(w.loggedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingWorkoutId(w.id);
                          setEditMinutes(w.durationMin);
                          setEditCalories(w.calories ?? 0);
                        }}
                        className={smallSecondaryClass}
                      >
                        <Pencil className="h-3.5 w-3.5 shrink-0" strokeWidth={2.4} />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => removeWorkout(w.id)}
                        className="fw-press inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-bold text-accent-700 hover:bg-accent-50 md:min-h-9"
                      >
                        <Trash2 className="h-3.5 w-3.5 shrink-0" strokeWidth={2.4} />
                        Delete
                      </button>
                    </div>
                  )}
                </li>
              ))}
          </ListCard>
        </section>
      )}

      {showWorkoutLibrary && (
      <section ref={libraryRef} id="workout-library" className="min-w-0 space-y-4">
        {/* main already has a header-height scroll-padding-top, so no extra
            scroll margin here: the focused heading must land within 220px of
            the top on phones (workouts-progressive-disclosure spec). */}
        <div>
          <h2 className="type-eyebrow text-primary-700">Workout library</h2>
          <div className="mt-1 flex items-center justify-between gap-3">
            <h2
              ref={libraryHeadingRef}
              tabIndex={-1}
              className="min-w-0 type-card-title text-[21px] text-ink outline-none"
            >
              Workout database
            </h2>
            <button
              type="button"
              onClick={() => setShowWorkoutLibrary(false)}
              className="fw-press -mr-2 inline-flex min-h-11 shrink-0 items-center rounded-full px-2 text-sm font-bold text-primary-700 hover:bg-primary-50 md:min-h-9"
            >
              Close library
            </button>
          </div>
          <p aria-live="polite" className={cn(tagClass, "mt-1 bg-mint-block text-primary-800")}>
            {visible.length} of {workouts.length} workouts shown
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="min-w-0 text-sm leading-normal text-ink-muted">
            {hasActiveFilters
              ? `Filtering by ${bodyPart === "all" ? "all body parts" : bodyPart}, ${workoutType === "all" ? "all types" : workoutType}${workoutQuery.trim() ? `, and "${workoutQuery.trim()}"` : ""}.`
              : "Use filters to narrow by body part, workout type, or search term before previewing."}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setCurrentPage(1);
                setBodyPart("all");
                setWorkoutType("all");
                setLengthFilter("all");
                setIntensityFilter("all");
                setActiveQuickFilters([]);
                setWorkoutQuery("");
              }}
              className={cn(smallSecondaryClass, "shrink-0 self-start sm:self-center")}
            >
              Clear filters
            </button>
          )}
        </div>

        <div className="grid gap-3 md:hidden">
          <label>
            <span className={filterLabelClass}>Body part</span>
            <select
              aria-label="Body part"
              value={bodyPart}
              onChange={(event) => {
                setCurrentPage(1);
                setBodyPart(event.target.value as BodyPartFilter);
              }}
              className={filterSelectClass}
            >
              {bodyPartFilters.map((filterOption) => <option key={filterOption.id} value={filterOption.id}>{filterOption.label}</option>)}
            </select>
          </label>
          <div className="grid gap-3 min-[360px]:grid-cols-2">
            <label className="min-w-0">
              <span className={filterLabelClass}>Length</span>
              <select
                aria-label="Workout length"
                value={lengthFilter}
                onChange={(event) => {
                  setCurrentPage(1);
                  setLengthFilter(event.target.value as LengthFilter);
                }}
                className={filterSelectClass}
              >
                {lengthFilters.map((filterOption) => <option key={filterOption.id} value={filterOption.id}>{filterOption.label}</option>)}
              </select>
            </label>
            <label className="min-w-0">
              <span className={filterLabelClass}>Intensity</span>
              <select
                aria-label="Intensity"
                value={intensityFilter}
                onChange={(event) => {
                  setCurrentPage(1);
                  setIntensityFilter(event.target.value as IntensityFilter);
                }}
                className={filterSelectClass}
              >
                {intensityFilters.map((filterOption) => <option key={filterOption.id} value={filterOption.id}>{filterOption.label}</option>)}
              </select>
            </label>
          </div>
          {/* Full width on phones: "Coach recommended" clipped in a half-width select. */}
          <div className="grid gap-3 min-[480px]:grid-cols-2">
            <label className="min-w-0">
              <span className={filterLabelClass}>Type</span>
              <select
                aria-label="Workout type"
                value={workoutType}
                onChange={(event) => {
                  setCurrentPage(1);
                  setWorkoutType(event.target.value as WorkoutTypeFilter);
                }}
                className={filterSelectClass}
              >
                {workoutTypeFilters.map((filterOption) => <option key={filterOption.id} value={filterOption.id}>{filterOption.label}</option>)}
              </select>
            </label>
            <label className="min-w-0">
              <span className={filterLabelClass}>Smart filter</span>
              <select
                aria-label="Smart filter"
                value={activeQuickFilters[0] ?? "all"}
                onChange={(event) => {
                  setCurrentPage(1);
                  setActiveQuickFilters(event.target.value === "all" ? [] : [event.target.value as QuickFilter]);
                }}
                className={filterSelectClass}
              >
                <option value="all">All workouts</option>
                {quickFilters.map((filterOption) => <option key={filterOption.id} value={filterOption.id}>{filterOption.label}</option>)}
              </select>
            </label>
          </div>
        </div>

        <div className="hidden space-y-3 md:block">
          <div className="flex flex-wrap items-center gap-2">
            <span className={filterRowLabelClass}>Body part</span>
            {bodyPartFilters.map((filterOption) => (
              <Chip
                key={filterOption.id}
                kind="filter"
                selected={bodyPart === filterOption.id}
                onClick={() => {
                  setCurrentPage(1);
                  setBodyPart(filterOption.id);
                }}
              >
                {filterOption.label}
              </Chip>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={filterRowLabelClass}>Length</span>
            {lengthFilters.map((filterOption) => (
              <Chip
                key={filterOption.id}
                kind="filter"
                selected={lengthFilter === filterOption.id}
                onClick={() => {
                  setCurrentPage(1);
                  setLengthFilter(filterOption.id);
                }}
              >
                {filterOption.label}
              </Chip>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={filterRowLabelClass}>Intensity</span>
            {intensityFilters.map((filterOption) => (
              <Chip
                key={filterOption.id}
                kind="filter"
                selected={intensityFilter === filterOption.id}
                onClick={() => {
                  setCurrentPage(1);
                  setIntensityFilter(filterOption.id);
                }}
              >
                {filterOption.label}
              </Chip>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={filterRowLabelClass}>Type</span>
            {workoutTypeFilters.map((filterOption) => (
              <Chip
                key={filterOption.id}
                kind="filter"
                selected={workoutType === filterOption.id}
                onClick={() => {
                  setCurrentPage(1);
                  setWorkoutType(filterOption.id);
                }}
              >
                {filterOption.label}
              </Chip>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-hairline-soft pt-3">
            <span className={filterRowLabelClass}>Smart</span>
            {quickFilters.map((filterOption) => {
              const active = activeQuickFilters.includes(filterOption.id);
              return (
                <Chip
                  key={filterOption.id}
                  kind="filter"
                  selected={active}
                  onClick={() => toggleQuickFilter(filterOption.id)}
                >
                  {active && <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={3} />}
                  {filterOption.label}
                </Chip>
              );
            })}
          </div>
        </div>

        {/* Filtering is fully client-side; submitting must never navigate
            (a GET to /app/workouts reloads the page and wipes every
            selected filter). Enter/Apply just re-confirm the live results. */}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setCurrentPage(1);
          }}
          className="grid gap-3 lg:grid-cols-[minmax(14rem,1fr)_auto]"
        >
          <label className="block min-w-0">
            <span className={filterLabelClass}>Workout</span>
            <span className="relative mt-1.5 block">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-4 top-1/2 h-[17px] w-[17px] -translate-y-1/2 text-ink-muted"
                strokeWidth={2}
              />
              <input
                name="q"
                value={workoutQuery}
                onChange={(event) => {
                  setCurrentPage(1);
                  setWorkoutQuery(event.target.value);
                }}
                placeholder="Search rows, pull, ride..."
                className={cn(fieldClass, "pl-11")}
              />
            </span>
          </label>

          <Button type="submit" variant="tonal" className="self-end">
            Apply
          </Button>
        </form>

        <div className="min-w-0 overflow-hidden rounded-card border border-hairline bg-surface shadow-e2">
          <div
            className={cn(
              "flex items-center justify-between gap-3 border-b border-hairline-soft bg-page px-3 py-2.5",
              !tableScrollable && "md:hidden"
            )}
          >
            <p className="min-w-0 text-xs leading-5 text-ink-muted md:hidden">
              {showAllMobileColumns ? "Swipe within the table for every detail." : "Tap a workout to preview it; time is shown."}
            </p>
            <p className="hidden min-w-0 text-xs leading-5 text-ink-muted md:block">
              Scroll the table sideways for the equipment and goal columns.
            </p>
            <button
              type="button"
              aria-expanded={showAllMobileColumns}
              aria-controls="workout-results-table"
              onClick={() => setShowAllMobileColumns((current) => !current)}
              className={cn(smallSecondaryClass, "shrink-0 md:hidden")}
            >
              <Columns3 className="h-3.5 w-3.5 shrink-0" strokeWidth={2.4} />
              {showAllMobileColumns ? "Essential only" : "Show all columns"}
            </button>
          </div>
          <div
            id="workout-results-table"
            data-testid="workout-results-scroll"
            ref={tableScrollRef}
            className="max-w-full overflow-x-auto overscroll-x-contain"
          >
            <table
              className={cn(
                "w-full border-collapse bg-surface text-left",
                showAllMobileColumns ? "min-w-[64rem]" : "min-w-0 md:min-w-[64rem]"
              )}
            >
              <thead className="border-b border-hairline-soft text-xs font-semibold text-ink-muted">
                <tr>
                  <th className="px-4 py-3">Workout</th>
                  <th className={cn("whitespace-nowrap px-4 py-3", !showAllMobileColumns && "hidden md:table-cell")}>Body part</th>
                  <th className={cn("whitespace-nowrap px-4 py-3", !showAllMobileColumns && "hidden md:table-cell")}>Type</th>
                  <th className={cn("px-4 py-3", !showAllMobileColumns && "hidden md:table-cell")}>Muscles</th>
                  <th className="whitespace-nowrap px-4 py-3">Duration</th>
                  <th className={cn("whitespace-nowrap px-4 py-3", !showAllMobileColumns && "hidden md:table-cell")}>Intensity</th>
                  <th className={cn("px-4 py-3", !showAllMobileColumns && "hidden md:table-cell")}>Equipment</th>
                  <th className={cn("px-4 py-3", !showAllMobileColumns && "hidden md:table-cell")}>Goal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline-soft">
                {paginatedWorkouts.map((workout) => {
                  const muscles = workout.targetMuscles ?? workout.bestFor.slice(0, 3);
                  const compactRow = !showAllMobileColumns;

                  return (
                    <tr
                      key={workout.id}
                      className="transition-colors duration-200 ease-out-soft hover:bg-page"
                    >
                      <td className="min-w-0 px-4 py-3 align-top">
                        {/* The link's accessible name must start with the
                            title, so the type eyebrow sits outside it. */}
                        <p className={cn("type-eyebrow text-teal-700 md:hidden", !compactRow && "hidden")}>
                          {workout.workoutType}
                        </p>
                        <Link
                          href={workoutHref(workout.id)}
                          className={cn(
                            "group flex min-h-11 items-center gap-2 rounded-inner",
                            compactRow && "mt-1.5 md:mt-0"
                          )}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="break-words type-card-title text-ink">{workout.title}</p>
                            <p className="mt-0.5 hidden text-xs leading-5 text-ink-muted sm:block">
                              {workout.focus}
                            </p>
                            {/* On phones the body-part and intensity columns are
                                hidden, so the same two facts ride along with the
                                title as an aligned tag row instead of vanishing. */}
                            <div
                              className={cn(
                                "mt-1.5 flex flex-wrap items-center gap-1.5 md:hidden",
                                !compactRow && "hidden"
                              )}
                            >
                              <span className={cn(tagClass, trainingTagClass)}>{workout.categoryLabel}</span>
                              <span className={cn(tagClass, neutralTagClass)}>{workout.intensity}</span>
                            </div>
                          </div>
                          <ChevronRight
                            className="hidden h-4 w-4 shrink-0 text-primary-700 sm:block"
                            strokeWidth={2}
                          />
                        </Link>
                      </td>
                      <td className={cn("px-4 py-3 align-top", !showAllMobileColumns && "hidden md:table-cell")}>
                        <span className={cn(tagClass, trainingTagClass)}>
                          {workout.categoryLabel}
                        </span>
                      </td>
                      <td className={cn("whitespace-nowrap px-4 py-3 align-top text-sm text-ink-muted", !showAllMobileColumns && "hidden md:table-cell")}>{workout.workoutType}</td>
                      <td className={cn("max-w-[12rem] px-4 py-3 align-top text-xs leading-5 text-ink-muted", !showAllMobileColumns && "hidden md:table-cell")}>
                        {muscles.slice(0, 3).join(", ")}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 align-top text-sm font-semibold text-ink">{workout.duration}</td>
                      <td className={cn("px-4 py-3 align-top", !showAllMobileColumns && "hidden md:table-cell")}>
                        <span className={cn(tagClass, neutralTagClass)}>
                          {workout.intensity}
                        </span>
                      </td>
                      <td className={cn("max-w-[11rem] px-4 py-3 align-top text-xs leading-5 text-ink-muted", !showAllMobileColumns && "hidden md:table-cell")}>{workout.equipment}</td>
                      <td className={cn("max-w-[12rem] px-4 py-3 align-top text-xs leading-5 text-ink-muted", !showAllMobileColumns && "hidden md:table-cell")}>{workout.goal}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {visible.length === 0 && (
            <div role="status" aria-live="polite" className="p-4">
              <div className="mx-auto max-w-md rounded-card border-[1.5px] border-dashed border-primary-200 p-[18px] text-center">
                <SearchX aria-hidden="true" className="mx-auto mb-2 h-5 w-5 text-primary-700" strokeWidth={2} />
                <p className="text-[15px] font-bold text-ink">Found 0 workouts</p>
                <p className="mt-1.5 text-sm leading-normal text-ink-muted">
                  Nothing in the library matches
                  {workoutQuery.trim() ? ` "${workoutQuery.trim()}" with` : ""} the
                  filters you selected. Try removing a filter or broadening the search.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setCurrentPage(1);
                    setBodyPart("all");
                    setWorkoutType("all");
                    setLengthFilter("all");
                    setIntensityFilter("all");
                    setActiveQuickFilters([]);
                    setWorkoutQuery("");
                  }}
                  className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.md, "mt-4")}
                >
                  Clear all filters
                </button>
              </div>
            </div>
          )}
          {visible.length > 0 && (
            <div className="flex flex-col gap-3 border-t border-hairline-soft px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-center text-xs text-ink-muted sm:text-left" aria-live="polite">
                Page {activePage} of {totalPages} · Showing {(activePage - 1) * WORKOUTS_PER_PAGE + 1}-{Math.min(activePage * WORKOUTS_PER_PAGE, visible.length)} of {visible.length}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                  disabled={activePage === 1}
                  className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.md)}
                >
                  <ChevronLeft className="h-4 w-4 shrink-0" strokeWidth={2.4} />
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
                  disabled={activePage === totalPages}
                  className={cn(buttonBaseStyles, buttonVariantStyles.primary, buttonSizeStyles.md)}
                >
                  Next
                  <ChevronRight className="h-4 w-4 shrink-0" strokeWidth={2.4} />
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
      )}

      <div className="md:grid md:grid-cols-[minmax(0,1fr)_352px] md:gap-10">
        <Card padding="sm">
          <h2 className="type-card-title text-ink">How the suggestion is made</h2>
          <p className="mt-1.5 text-sm leading-normal text-ink-muted">{verdict.source}</p>
        </Card>
      </div>
    </div>
  );
}
