// Body map geometry, ported from improvements/MOV/plates.cjs (front and back
// silhouette in a 120x236 box, regions following the muscles), split into
// the muscle groups the app's data can name, plus the mapping from that data.

export type MuscleGroup =
  | "chest"
  | "shoulders"
  | "arms"
  | "core"
  | "quads"
  | "back"
  | "glutes"
  | "hamstrings"
  | "calves";

export type BodySide = "front" | "back";

export const MUSCLE_GROUPS: MuscleGroup[] = ["chest", "shoulders", "arms", "core", "quads", "back", "glutes", "hamstrings", "calves"];

export const MUSCLE_LABEL: Record<MuscleGroup, string> = {
  chest: "Chest",
  shoulders: "Shoulders",
  arms: "Arms",
  core: "Core",
  quads: "Quads",
  back: "Back",
  glutes: "Glutes",
  hamstrings: "Hamstrings",
  calves: "Calves",
};

type Pt = [number, number];

function seg(a: Pt, b: Pt, wa: number, wb: number) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const p = (pt: Pt, w: number, s: number) =>
    `${(pt[0] + ((nx * w) / 2) * s).toFixed(1)} ${(pt[1] + ((ny * w) / 2) * s).toFixed(1)}`;
  const circle = (c: Pt, r: number) =>
    `M${c[0] - r} ${c[1]} a${r} ${r} 0 1 0 ${r * 2} 0 a${r} ${r} 0 1 0 ${-r * 2} 0 Z`;
  return [`M${p(a, wa, 1)} L${p(b, wb, 1)} L${p(b, wb, -1)} L${p(a, wa, -1)} Z`, circle(a, wa / 2), circle(b, wb / 2)];
}

const ellipse = (cx: number, cy: number, rx: number, ry: number) =>
  `M${cx - rx} ${cy} a${rx} ${ry} 0 1 0 ${rx * 2} 0 a${rx} ${ry} 0 1 0 ${-rx * 2} 0 Z`;

/** Silhouette shapes; draw each as its own path, since they overlap. */
export function silhouetteParts(side: BodySide) {
  return [
    ellipse(60, 22, 12, 14),
    ...seg([60, 32], [60, 44], 11, 13),
    "M60 40 C74 40 88 42 92 52 C96 62 90 78 86 92 C84 104 84 112 86 124 C88 132 84 140 60 140 C36 140 32 132 34 124 C36 112 36 104 34 92 C30 78 24 62 28 52 C32 42 46 40 60 40 Z",
    ...seg([88, 52], [96, 92], 15, 10),
    ...seg([96, 92], [101, 128], 10, 7),
    ellipse(102, 134, 5, 7),
    ...seg([32, 52], [24, 92], 15, 10),
    ...seg([24, 92], [19, 128], 10, 7),
    ellipse(18, 134, 5, 7),
    ...seg([48, 132], [47, 180], 22, 14),
    ...seg([47, 180], [47, 222], 14, 8),
    ellipse(side === "front" ? 46 : 47, 228, 7, 4),
    ...seg([72, 132], [73, 180], 22, 14),
    ...seg([73, 180], [73, 222], 14, 8),
    ellipse(side === "front" ? 74 : 73, 228, 7, 4),
  ];
}

type Region = { group: MuscleGroup; d: string; anchor: Pt };

// Shoulders and chest split the mock's "push" shape; glutes and hamstrings
// split "hinge". Arms and calves are added so every data muscle has a place.
export const REGIONS: Record<BodySide, Region[]> = {
  front: [
    {
      group: "shoulders",
      d: "M38 50 C34 54 32 62 36 68 C40 66 44 58 44 52 Z M82 50 C86 54 88 62 84 68 C80 66 76 58 76 52 Z",
      anchor: [38, 58],
    },
    {
      group: "chest",
      d: "M46 52 C52 49 58 50 59 54 L59 70 C54 74 46 72 43 66 C42 60 43 55 46 52 Z M74 52 C68 49 62 50 61 54 L61 70 C66 74 74 72 77 66 C78 60 77 55 74 52 Z",
      anchor: [60, 62],
    },
    { group: "arms", d: `${ellipse(92, 76, 4.5, 11)} ${ellipse(28, 76, 4.5, 11)}`, anchor: [28, 78] },
    {
      group: "core",
      d: "M48 78 C54 76 66 76 72 78 L74 96 C74 108 70 120 60 124 C50 120 46 108 46 96 Z M44 80 L40 100 C40 110 42 118 46 120 L46 98 Z M76 80 L80 100 C80 110 78 118 74 120 L74 98 Z",
      anchor: [60, 98],
    },
    {
      group: "quads",
      d: "M38 140 C44 136 54 136 57 140 C59 154 56 170 52 180 C48 182 44 180 42 176 C38 164 36 150 38 140 Z M82 140 C76 136 66 136 63 140 C61 154 64 170 68 180 C72 182 76 180 78 176 C82 164 84 150 82 140 Z",
      anchor: [48, 162],
    },
  ],
  back: [
    {
      group: "back",
      d: "M36 50 C46 46 74 46 84 50 C88 60 84 72 80 84 C74 98 66 104 60 106 C54 104 46 98 40 84 C36 72 32 60 36 50 Z",
      anchor: [60, 76],
    },
    { group: "arms", d: `${ellipse(92, 76, 4.5, 11)} ${ellipse(28, 76, 4.5, 11)}`, anchor: [92, 78] },
    {
      group: "glutes",
      d: "M38 118 C44 112 56 114 59 120 L59 136 C54 142 42 142 38 134 Z M82 118 C76 112 64 114 61 120 L61 136 C66 142 78 142 82 134 Z",
      anchor: [72, 128],
    },
    {
      group: "hamstrings",
      d: "M39 146 C44 142 54 142 57 146 C58 160 56 172 52 180 C47 180 42 178 41 172 C38 162 38 154 39 146 Z M81 146 C76 142 66 142 63 146 C62 160 64 172 68 180 C73 180 78 178 79 172 C82 162 82 154 81 146 Z",
      anchor: [72, 160],
    },
    { group: "calves", d: `${ellipse(47, 197, 5.5, 13)} ${ellipse(73, 197, 5.5, 13)}`, anchor: [73, 197] },
  ],
};

const ALL: MuscleGroup[] = MUSCLE_GROUPS;

// Keyword to group; matched on whole words of lower-cased text.
const MUSCLE_WORDS: Array<{ words: string[]; groups: MuscleGroup[] }> = [
  { words: ["full body", "full-body", "total body", "whole body"], groups: ALL },
  { words: ["chest", "pec", "pecs", "upper chest"], groups: ["chest"] },
  { words: ["shoulder", "shoulders", "delt", "delts", "rear delts", "rotator cuff"], groups: ["shoulders"] },
  { words: ["arm", "arms", "biceps", "bicep", "triceps", "tricep", "forearm", "forearms", "grip"], groups: ["arms"] },
  { words: ["core", "abs", "obliques", "oblique", "trunk", "trunk control", "hip flexors"], groups: ["core"] },
  { words: ["quads", "quad", "quadriceps", "adductors"], groups: ["quads"] },
  { words: ["back", "lats", "lat", "upper back", "traps", "back line", "rhomboids"], groups: ["back"] },
  { words: ["glute", "glutes"], groups: ["glutes"] },
  { words: ["hamstring", "hamstrings"], groups: ["hamstrings"] },
  { words: ["calf", "calves"], groups: ["calves"] },
  { words: ["legs", "leg"], groups: ["quads", "hamstrings", "calves"] },
];

/**
 * Muscle groups named in free text: a workout exercise's `target`
 * ("Glutes, hamstrings, quads, calves") or an exercise diagram's
 * `primaryMuscles`. Unknown words are ignored.
 */
export function muscleGroupsFromText(text: string | readonly string[]): MuscleGroup[] {
  const joined = ` ${(Array.isArray(text) ? text.join(" , ") : String(text)).toLowerCase().replace(/[^a-z-]+/g, " ")} `;
  const found = new Set<MuscleGroup>();
  for (const entry of MUSCLE_WORDS) {
    if (entry.words.some((word) => joined.includes(` ${word} `))) entry.groups.forEach((group) => found.add(group));
  }
  return MUSCLE_GROUPS.filter((group) => found.has(group));
}

/** Groups for a workout `category` from src/lib/workout-library.ts. */
export const CATEGORY_GROUPS: Record<string, MuscleGroup[]> = {
  upper: ["chest", "shoulders", "arms", "back"],
  "upper-push": ["chest", "shoulders", "arms"],
  "upper-pull": ["back", "arms", "shoulders"],
  lower: ["quads", "glutes", "hamstrings", "calves"],
  full: ALL,
  core: ["core"],
  mobility: [],
  cardio: ["quads", "hamstrings", "calves"],
};

/** Groups for the movement families the MOV and WKT mocks filter by. */
export const FAMILY_GROUPS: Record<"push" | "pull" | "squat" | "hinge" | "core", MuscleGroup[]> = {
  push: ["chest", "shoulders", "arms"],
  pull: ["back", "arms"],
  squat: ["quads", "glutes"],
  hinge: ["glutes", "hamstrings"],
  core: ["core"],
};

export function groupSide(group: MuscleGroup): BodySide[] {
  return (["front", "back"] as BodySide[]).filter((side) => REGIONS[side].some((region) => region.group === group));
}
