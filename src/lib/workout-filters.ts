import {
  FAMILY_LABEL,
  SETTING_LABEL,
  getWorkoutLengthBucket,
  searchWorkouts,
  workouts as LIBRARY,
  type WorkoutCategory,
  type WorkoutFamily,
  type WorkoutLengthBucket,
  type WorkoutLibraryItem,
  type WorkoutSetting,
  type WorkoutType,
} from "@/lib/workout-library";

export type WorkoutIntensity = "Light" | "Easy" | "Moderate" | "Hard";
export type SmartFilter = "minimal-equipment" | "low-recovery" | "coach" | "recent";
export type WorkoutSort = "best" | "shortest" | "longest" | "az";

export interface WorkoutFilterState {
  query: string;
  families: WorkoutFamily[];
  times: WorkoutLengthBucket[];
  intensities: WorkoutIntensity[];
  types: WorkoutType[];
  settings: WorkoutSetting[];
  smart: SmartFilter[];
}

export type FacetKey = Exclude<keyof WorkoutFilterState, "query">;

/** What the smart filters need from the user's own log and today's coach pick. */
export interface WorkoutFilterContext {
  coachIds: ReadonlySet<string>;
  recentNames: ReadonlySet<string>;
  recentCategories: ReadonlySet<WorkoutCategory>;
}

export const EMPTY_FILTERS: WorkoutFilterState = {
  query: "",
  families: [],
  times: [],
  intensities: [],
  types: [],
  settings: [],
  smart: [],
};

export const EMPTY_CONTEXT: WorkoutFilterContext = {
  coachIds: new Set(),
  recentNames: new Set(),
  recentCategories: new Set(),
};

export const TIME_LABEL: Record<WorkoutLengthBucket, string> = {
  "under-20": "Under 20",
  "20-35": "20-35 min",
  "35-50": "35-50",
  "50-plus": "50+",
};
export const TIME_BUCKETS = Object.keys(TIME_LABEL) as WorkoutLengthBucket[];
export const INTENSITIES: WorkoutIntensity[] = ["Light", "Easy", "Moderate", "Hard"];
export const WORKOUT_TYPES: WorkoutType[] = ["Strength", "Cardio", "Mobility", "Recovery", "Conditioning"];
export const SMART_LABEL: Record<SmartFilter, string> = {
  "minimal-equipment": "Minimal equipment",
  "low-recovery": "Low recovery cost",
  coach: "Coach recommended",
  recent: "Recent workouts",
};
export const SMART_FILTERS = Object.keys(SMART_LABEL) as SmartFilter[];

export const FACET_KEYS: FacetKey[] = ["families", "times", "intensities", "types", "settings", "smart"];

export function minutesOf(workout: WorkoutLibraryItem) {
  const match = workout.duration.match(/(\d+)/);
  return match ? Number(match[1]) : 30;
}

export function isMinimalEquipment(workout: WorkoutLibraryItem) {
  return /bodyweight|minimal|none|mat|outdoors/i.test(workout.equipment);
}

export function isLowRecovery(workout: WorkoutLibraryItem) {
  return workout.recoveryCost.toLowerCase().includes("low");
}

/** Maps a logged entry's free-text category and name onto a library category. */
export function compactCategory(text: string): WorkoutCategory | null {
  const lower = text.toLowerCase();
  if (lower.includes("upper") || lower.includes("strength")) return "upper";
  if (lower.includes("lower") || lower.includes("ride") || lower.includes("run")) return "lower";
  if (lower.includes("core")) return "core";
  if (lower.includes("mobility") || lower.includes("recovery")) return "mobility";
  if (lower.includes("cardio") || lower.includes("walk") || lower.includes("bike")) return "cardio";
  if (lower.includes("full")) return "full";
  return null;
}

function matchesSmart(workout: WorkoutLibraryItem, filter: SmartFilter, context: WorkoutFilterContext) {
  if (filter === "coach") return context.coachIds.has(workout.id);
  if (filter === "recent") {
    return context.recentNames.has(workout.title.toLowerCase()) || context.recentCategories.has(workout.category);
  }
  if (filter === "low-recovery") return isLowRecovery(workout);
  return isMinimalEquipment(workout);
}

function matchesFacet(workout: WorkoutLibraryItem, key: FacetKey, state: WorkoutFilterState, context: WorkoutFilterContext) {
  switch (key) {
    case "families":
      return state.families.length === 0 || state.families.includes(workout.family);
    case "times":
      return state.times.length === 0 || state.times.includes(getWorkoutLengthBucket(workout));
    case "intensities":
      return state.intensities.length === 0 || state.intensities.includes(workout.intensity as WorkoutIntensity);
    case "types":
      return state.types.length === 0 || state.types.includes(workout.workoutType);
    case "settings":
      return state.settings.length === 0 || state.settings.includes(workout.setting);
    case "smart":
      return state.smart.every((filter) => matchesSmart(workout, filter, context));
  }
}

function baseList(query: string) {
  return query.trim() ? searchWorkouts(query) : LIBRARY;
}

/**
 * Values within a facet are alternatives (OR); facets narrow each other
 * (AND); smart filters each narrow. `omit` drops one facet, which is how a
 * facet's own choice counts and the "drop this filter" counts are taken.
 */
export function filterWorkouts(
  state: WorkoutFilterState,
  context: WorkoutFilterContext = EMPTY_CONTEXT,
  omit?: FacetKey,
  base: readonly WorkoutLibraryItem[] = baseList(state.query),
): WorkoutLibraryItem[] {
  return base.filter((workout) =>
    FACET_KEYS.every((key) => key === omit || matchesFacet(workout, key, state, context)),
  );
}

/**
 * Result count for each choice of one facet if that choice alone were picked
 * there, with every other facet applied (MOV-02: zero choices grey out).
 */
export function facetCounts<V extends string>(
  key: FacetKey,
  values: readonly V[],
  state: WorkoutFilterState,
  context: WorkoutFilterContext = EMPTY_CONTEXT,
): Record<V, number> {
  const base = baseList(state.query);
  const counts = {} as Record<V, number>;
  if (key === "smart") {
    const rest = filterWorkouts({ ...state, smart: [] }, context, undefined, base);
    for (const value of values) {
      const others = state.smart.filter((filter) => filter !== value);
      counts[value] = rest.filter((workout) =>
        [...others, value as SmartFilter].every((filter) => matchesSmart(workout, filter, context)),
      ).length;
    }
    return counts;
  }
  const rest = filterWorkouts(state, context, key, base);
  for (const value of values) {
    counts[value] = rest.filter((workout) => matchesFacet(workout, key, { ...state, [key]: [value] }, context)).length;
  }
  return counts;
}

export function activeFilterCount(state: WorkoutFilterState) {
  return FACET_KEYS.reduce((sum, key) => sum + state[key].length, 0);
}

export function chipLabel(key: FacetKey, value: string) {
  switch (key) {
    case "families":
      return FAMILY_LABEL[value as WorkoutFamily];
    case "times":
      return TIME_LABEL[value as WorkoutLengthBucket];
    case "settings":
      return SETTING_LABEL[value as WorkoutSetting];
    case "smart":
      return SMART_LABEL[value as SmartFilter];
    default:
      return value;
  }
}

export interface DropOption {
  key: FacetKey;
  value: string;
  label: string;
  count: number;
}

/**
 * MOV-13: one chip per chosen value with the result count you get by
 * removing just that value. Largest gain first.
 */
export function dropOneOptions(state: WorkoutFilterState, context: WorkoutFilterContext = EMPTY_CONTEXT): DropOption[] {
  const base = baseList(state.query);
  const options: DropOption[] = [];
  for (const key of FACET_KEYS) {
    for (const value of state[key] as string[]) {
      const without = { ...state, [key]: (state[key] as string[]).filter((item) => item !== value) };
      options.push({ key, value, label: chipLabel(key, value), count: filterWorkouts(without, context, undefined, base).length });
    }
  }
  return options.sort((a, b) => b.count - a.count);
}

/** "No hard pull workout under 20 min": the clash in words, for the empty state. */
export function describeClash(state: WorkoutFilterState) {
  const intensity = state.intensities.length === 1 ? `${state.intensities[0].toLowerCase()} ` : "";
  const family = state.families.length === 1 ? `${FAMILY_LABEL[state.families[0]].toLowerCase()} ` : "";
  const setting = state.settings.length === 1 ? `${SETTING_LABEL[state.settings[0]].toLowerCase()} ` : "";
  const time =
    state.times.length === 1
      ? state.times[0] === "under-20"
        ? " under 20 min"
        : state.times[0] === "50-plus"
          ? " over 50 min"
          : ` of ${TIME_LABEL[state.times[0]].replace(" min", "")} min`
      : "";
  const query = state.query.trim() ? ` for "${state.query.trim()}"` : "";
  return `No ${intensity}${family}${setting}workout${time}${query}`;
}

export function sortWorkouts(
  list: readonly WorkoutLibraryItem[],
  sort: WorkoutSort,
  context: WorkoutFilterContext = EMPTY_CONTEXT,
): WorkoutLibraryItem[] {
  const indexed = list.map((workout, order) => ({ workout, order }));
  const rank = (workout: WorkoutLibraryItem) => (context.coachIds.has(workout.id) ? 0 : workout.templateId ? 2 : 1);
  indexed.sort((a, b) => {
    if (sort === "shortest") return minutesOf(a.workout) - minutesOf(b.workout) || a.order - b.order;
    if (sort === "longest") return minutesOf(b.workout) - minutesOf(a.workout) || a.order - b.order;
    if (sort === "az") return a.workout.title.localeCompare(b.workout.title);
    return rank(a.workout) - rank(b.workout) || a.order - b.order;
  });
  return indexed.map(({ workout }) => workout);
}

export type ResultCard =
  | { kind: "single"; key: string; workout: WorkoutLibraryItem }
  | { kind: "group"; key: string; templateId: string; title: string; versions: WorkoutLibraryItem[] };

/**
 * MOV-10: the generated versions of one template collapse into one card when
 * more than one of them matches; a lone match stays a plain row. Cards keep
 * the position of their first member, so the sort still holds.
 */
export function groupResults(list: readonly WorkoutLibraryItem[]): ResultCard[] {
  const byTemplate = new Map<string, WorkoutLibraryItem[]>();
  for (const workout of list) {
    if (!workout.templateId) continue;
    const members = byTemplate.get(workout.templateId) ?? [];
    members.push(workout);
    byTemplate.set(workout.templateId, members);
  }
  const cards: ResultCard[] = [];
  const placed = new Set<string>();
  for (const workout of list) {
    const members = workout.templateId ? byTemplate.get(workout.templateId) : undefined;
    if (!members || members.length < 2) {
      cards.push({ kind: "single", key: workout.id, workout });
      continue;
    }
    if (placed.has(workout.templateId!)) continue;
    placed.add(workout.templateId!);
    cards.push({
      kind: "group",
      key: `group-${workout.templateId}`,
      templateId: workout.templateId!,
      title: TEMPLATE_TITLE[workout.templateId!] ?? workout.title,
      versions: members,
    });
  }
  return cards;
}

const TEMPLATE_TITLE: Record<string, string> = Object.fromEntries(
  LIBRARY.filter((workout) => workout.templateId && workout.variantId === "base" && workout.setting === "gym").map(
    (workout) => [workout.templateId!, workout.title.replace(/ gym builder$/, "")],
  ),
);

export const VARIANT_LABEL: Record<string, string> = {
  base: "Builder",
  beginner: "Beginner",
  advanced: "Advanced",
  "low-impact": "Low-impact",
  travel: "Travel",
  "time-crunch": "Time-crunch",
  posture: "Posture",
  metabolic: "Metabolic",
  deload: "Deload",
};

/** Quick picks on the hub (MOV-08): one tap sets one of these and opens the library. */
export const QUICK_PICKS = [
  { id: "under-20", label: "Under 20 min", patch: { times: ["under-20"] } },
  { id: "minimal-equipment", label: "Minimal equipment", patch: { smart: ["minimal-equipment"] } },
  { id: "low-recovery", label: "Low recovery cost", patch: { smart: ["low-recovery"] } },
  { id: "coach", label: "Coach picks today", patch: { smart: ["coach"] } },
] as const satisfies ReadonlyArray<{ id: string; label: string; patch: Partial<WorkoutFilterState> }>;

export function familyCounts(context: WorkoutFilterContext = EMPTY_CONTEXT) {
  return facetCounts("families", Object.keys(FAMILY_LABEL) as WorkoutFamily[], EMPTY_FILTERS, context);
}

/** Reads `?body=`, `?type=`, `?q=` deep links (old body-part values map onto families). */
export function filtersFromParams(params: { q?: string | null; body?: string | null; type?: string | null; focus?: string | null }) {
  const state: WorkoutFilterState = { ...EMPTY_FILTERS, query: params.q ?? "" };
  if (params.body) {
    const families = new Set(LIBRARY.filter((workout) => workout.category === params.body).map((workout) => workout.family));
    state.families = (Object.keys(FAMILY_LABEL) as WorkoutFamily[]).filter((family) => families.has(family));
  }
  if (params.focus && params.focus in FAMILY_LABEL) state.families = [params.focus as WorkoutFamily];
  if (params.type && (WORKOUT_TYPES as string[]).includes(params.type)) state.types = [params.type as WorkoutType];
  return state;
}
