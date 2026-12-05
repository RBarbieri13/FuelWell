// Movement plates, ported from improvements/MOV/plates.cjs and the extra push
// poses in improvements/WKT/stamp.cjs. Geometry and the pose hash are kept
// identical so a seed picks the same pose as the mocks. The output is static
// markup built only from the constants below, never from user text.

export type MovementFamily =
  | "push"
  | "pull"
  | "squat"
  | "hinge"
  | "core"
  | "full"
  | "cardio"
  | "mobility"
  | "recovery";

export type MovementSetting = "none" | "gym" | "home" | "machine" | "outdoor" | "hero";

type Pt = [number, number];
type Joints = {
  H: Pt; N: Pt; P: Pt;
  K1: Pt; A1: Pt; T1?: Pt; K2: Pt; A2: Pt; T2?: Pt;
  E1: Pt; W1: Pt; E2: Pt; W2: Pt;
};
type Pose = { name: string; s?: number; dx?: number; scene?: string; behind?: string; front?: string; j: Joints };

type Part = "bg" | "bd" | "prop" | "prop2" | "floor" | "fl" | "pane" | "ink" | "shadow" | "body" | "far" | "eq" | "eql" | "hole";

// Tailwind colour utilities, spelled out in full so the scanner finds them.
const TRAIN: Record<Part, string> = {
  bg: "fill-mint-block",
  bd: "fill-mint-line",
  prop: "fill-primary-200",
  prop2: "fill-primary-300",
  floor: "fill-primary-100",
  fl: "stroke-primary-200",
  pane: "fill-none stroke-mint-block",
  ink: "fill-none stroke-primary-950",
  shadow: "fill-primary-800",
  body: "fill-primary-800",
  far: "fill-primary-500",
  eq: "fill-primary-950",
  eql: "fill-none stroke-primary-950",
  hole: "fill-mint-block",
};

const REST: Record<Part, string> = {
  ...TRAIN,
  bg: "fill-violet-50",
  bd: "fill-violet-100",
  prop: "fill-violet-100",
  prop2: "fill-violet-100",
  floor: "fill-violet-100",
  fl: "stroke-violet-100",
  pane: "fill-none stroke-violet-50",
  ink: "fill-none stroke-violet-700",
  shadow: "fill-violet-700",
  body: "fill-violet-700",
  far: "fill-violet-500",
  hole: "fill-violet-50",
};

// Stroke geometry per part; colour comes from the tone map.
const STROKE: Partial<Record<Part, string>> = {
  fl: ' stroke-width="1.5"',
  pane: ' stroke-width="2.5"',
  ink: ' stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"',
  eql: ' stroke-width="2.4" stroke-linecap="round"',
  shadow: ' opacity=".14"',
};

const GROUND = 92;

// Parts are written as {{part}} placeholders and resolved per tone at the end.
const c = (part: Part) => `class="{{${part}}}"${STROKE[part] ?? ""}`;

function seg(a: Pt, b: Pt, wa: number, wb: number, part: Part) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const p = (pt: Pt, w: number, s: number) =>
    `${(pt[0] + ((nx * w) / 2) * s).toFixed(1)} ${(pt[1] + ((ny * w) / 2) * s).toFixed(1)}`;
  return (
    `<path ${c(part)} d="M${p(a, wa, 1)} L${p(b, wb, 1)} L${p(b, wb, -1)} L${p(a, wa, -1)} Z"/>` +
    `<circle ${c(part)} cx="${a[0]}" cy="${a[1]}" r="${wa / 2}"/><circle ${c(part)} cx="${b[0]}" cy="${b[1]}" r="${wb / 2}"/>`
  );
}

const toward = (a: Pt, b: Pt, d: number): Pt => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [a[0] + ((b[0] - a[0]) / l) * d, a[1] + ((b[1] - a[1]) / l) * d];
};

function leg(P: Pt, K: Pt, A: Pt, T: Pt | undefined, part: Part) {
  return seg(P, K, 11, 8, part) + seg(K, A, 8, 5, part) + seg(A, T || [A[0] + 8, A[1] + 1], 4.6, 4, part);
}

function arm(S: Pt, E: Pt, W: Pt, part: Part) {
  return seg(S, E, 6.5, 5, part) + seg(E, W, 5, 4, part) + `<circle ${c(part)} cx="${W[0]}" cy="${W[1]}" r="3"/>`;
}

function figure(j: Joints, behind = "", front = "") {
  const S = toward(j.N, j.P, 3);
  let out = "";
  out += leg(j.P, j.K2, j.A2, j.T2, "far");
  out += arm(S, j.E2, j.W2, "far");
  out += behind;
  out += seg(j.N, j.P, 15, 11.5, "body");
  out += seg(j.N, j.H, 5.5, 5.5, "body");
  out += `<circle ${c("body")} cx="${j.H[0]}" cy="${j.H[1]}" r="6.8"/>`;
  out += leg(j.P, j.K1, j.A1, j.T1, "body");
  out += arm(S, j.E1, j.W1, "body");
  out += front;
  return out;
}

const kb = (x: number, y: number) =>
  `<circle ${c("eq")} cx="${x}" cy="${y + 2.5}" r="5.2"/><path ${c("eql")} d="M${x - 3.6} ${y} Q${x} ${y - 7.5} ${x + 3.6} ${y}"/>`;
const db = (x: number, y: number) =>
  `<path ${c("eql")} d="M${x - 5} ${y} H${x + 5}"/><rect ${c("eq")} x="${x - 8}" y="${y - 4.5}" width="4.5" height="9" rx="1.6"/><rect ${c("eq")} x="${x + 3.5}" y="${y - 4.5}" width="4.5" height="9" rx="1.6"/>`;
const wplate = (x: number, y: number, r: number) =>
  `<circle ${c("eq")} cx="${x}" cy="${y}" r="${r}"/><circle ${c("hole")} cx="${x}" cy="${y}" r="${Math.max(1.6, r / 6)}"/>`;

const stand = { K1: [84, 73] as Pt, A1: [83, 89] as Pt, T1: [91, 91] as Pt, K2: [76, 73] as Pt, A2: [75, 89] as Pt, T2: [83, 91] as Pt };

const benchPress: Pose = {
  name: "dumbbell bench press",
  s: 1.05,
  scene: `<rect ${c("eq")} x="30" y="68" width="76" height="6" rx="3"/><path ${c("eql")} d="M42 74 V92 M94 74 V92"/>`,
  j: { H: [34, 58], N: [46, 61], P: [80, 61], K1: [100, 56], A1: [104, 89], T1: [112, 91], K2: [96, 58], A2: [98, 89], T2: [106, 91], E1: [52, 46], W1: [54, 30], E2: [48, 47], W2: [49, 31] },
  front: db(54, 27),
  behind: db(49, 28),
};

// Order inside each family matters: a numeric seed indexes it directly.
export const POSES: Record<MovementFamily, Pose[]> = {
  push: [
    { name: "push-up", s: 1.12, dx: -6, j: { H: [123, 57], N: [112, 63], P: [72, 75], K1: [50, 83], A1: [28, 88], T1: [24, 92], K2: [48, 84], A2: [26, 88], T2: [22, 92], E1: [114, 77], W1: [114, 89], E2: [109, 77], W2: [108, 89] } },
    { name: "overhead press", s: 1.0, j: { H: [80, 15], N: [80, 27], P: [80, 54], K1: [84, 73], A1: [83, 89], T1: [91, 91], K2: [76, 73], A2: [75, 89], T2: [83, 91], E1: [96, 26], W1: [94, 9], E2: [64, 26], W2: [66, 9] }, front: db(94, 7), behind: db(66, 7) },
    benchPress,
    {
      name: "incline press",
      s: 1.0,
      scene: `<path ${c("eq")} d="M34 40 L40 35 L80 63 L76 70 Z"/><rect ${c("eq")} x="76" y="65" width="32" height="5" rx="2"/><path ${c("eql")} d="M58 64 V92 M102 70 V92"/>`,
      j: { H: [42, 27], N: [51, 36], P: [80, 58], K1: [100, 54], A1: [104, 89], T1: [112, 91], K2: [96, 56], A2: [98, 89], T2: [106, 91], E1: [60, 26], W1: [62, 12], E2: [55, 27], W2: [56, 13] },
      front: db(62, 9),
      behind: db(56, 10),
    },
    { name: "half-kneeling press", s: 1.05, j: { H: [80, 20], N: [80, 32], P: [80, 60], K1: [100, 62], A1: [100, 89], T1: [108, 91], K2: [74, 88], A2: [56, 89], T2: [52, 90], E1: [92, 32], W1: [88, 16], E2: [72, 44], W2: [80, 52] }, front: db(88, 13) },
    { name: "lateral raise", s: 1.0, j: { H: [80, 13], N: [80, 25], P: [80, 53], ...stand, E1: [93, 31], W1: [105, 29], E2: [67, 31], W2: [55, 29] }, front: db(108, 29), behind: db(52, 29) },
    { ...benchPress, name: "dumbbell bench press hero", dx: -20 },
  ],
  pull: [
    { name: "pull-up top", s: 1.0, scene: `<path ${c("ink")} d="M50 92 V12 M110 92 V12 M44 14 H116"/>`, j: { H: [80, 9], N: [80, 21], P: [80, 49], K1: [86, 66], A1: [77, 80], T1: [74, 86], K2: [82, 67], A2: [72, 79], T2: [69, 85], E1: [93, 24], W1: [88, 14], E2: [67, 24], W2: [72, 14] } },
    { name: "bent-over row", s: 1.05, j: { H: [118, 41], N: [107, 46], P: [76, 56], K1: [88, 73], A1: [84, 90], T1: [93, 92], K2: [82, 73], A2: [76, 90], T2: [85, 92], E1: [92, 38], W1: [98, 56], E2: [108, 62], W2: [110, 76] }, front: db(98, 58), behind: db(110, 78) },
  ],
  squat: [
    { name: "goblet squat bottom", s: 1.3, j: { H: [96, 31], N: [90, 41], P: [78, 74], K1: [106, 70], A1: [93, 89], T1: [102, 91], K2: [100, 72], A2: [87, 89], T2: [96, 91], E1: [103, 60], W1: [104, 50], E2: [99, 61], W2: [101, 51] }, front: kb(106, 52) },
    { name: "back squat bottom", s: 1.3, j: { H: [102, 34], N: [94, 42], P: [76, 74], K1: [106, 70], A1: [93, 89], T1: [102, 91], K2: [100, 72], A2: [87, 89], T2: [96, 91], E1: [86, 50], W1: [92, 40], E2: [83, 49], W2: [89, 39] }, behind: wplate(93, 40, 12) },
  ],
  hinge: [
    { name: "romanian deadlift", s: 1.08, j: { H: [119, 41], N: [108, 46], P: [74, 54], K1: [86, 72], A1: [83, 89], T1: [92, 91], K2: [80, 72], A2: [77, 89], T2: [86, 91], E1: [106, 61], W1: [104, 74], E2: [102, 61], W2: [100, 74] }, front: wplate(102, 79, 12) },
    { name: "kettlebell swing", s: 1.0, j: { H: [78, 13], N: [79, 25], P: [80, 53], K1: [85, 72], A1: [83, 89], T1: [92, 91], K2: [78, 72], A2: [76, 89], T2: [85, 91], E1: [95, 30], W1: [110, 32], E2: [93, 32], W2: [107, 34] }, front: kb(115, 34) },
  ],
  core: [
    { name: "dead bug", s: 1.25, j: { H: [114, 80], N: [102, 83], P: [66, 85], K1: [66, 63], A1: [48, 63], T1: [46, 56], K2: [46, 82], A2: [27, 80], T2: [24, 73], E1: [104, 67], W1: [105, 51], E2: [117, 72], W2: [131, 66] } },
    { name: "forearm plank", s: 1.12, dx: -8, j: { H: [122, 60], N: [111, 66], P: [72, 74], K1: [50, 82], A1: [28, 88], T1: [24, 92], K2: [48, 83], A2: [26, 88], T2: [22, 92], E1: [111, 88], W1: [126, 89], E2: [106, 88], W2: [121, 89] } },
  ],
  full: [
    { name: "farmer carry", s: 1.0, j: { H: [83, 13], N: [82, 25], P: [80, 53], K1: [90, 70], A1: [96, 88], T1: [104, 90], K2: [74, 71], A2: [64, 87], T2: [71, 91], E1: [86, 40], W1: [88, 56], E2: [77, 40], W2: [75, 56] }, front: kb(88, 62), behind: kb(75, 62) },
    { name: "reverse lunge", s: 1.05, j: { H: [86, 21], N: [85, 33], P: [82, 61], K1: [102, 70], A1: [101, 89], T1: [110, 91], K2: [66, 82], A2: [48, 86], T2: [44, 91], E1: [89, 47], W1: [90, 61], E2: [81, 47], W2: [80, 61] }, front: db(90, 64), behind: db(80, 64) },
    { name: "step-up", s: 1.0, scene: `<rect ${c("ink")} x="96" y="72" width="34" height="20" rx="2"/>`, j: { H: [90, 10], N: [89, 22], P: [86, 50], K1: [104, 58], A1: [106, 71], T1: [114, 72], K2: [80, 70], A2: [72, 88], T2: [78, 91], E1: [80, 36], W1: [76, 50], E2: [97, 35], W2: [104, 42] } },
  ],
  cardio: [
    { name: "ride", s: 1.0, scene: `<g ${c("ink")}><circle cx="48" cy="76" r="15"/><circle cx="114" cy="76" r="15"/><path d="M48 76 L78 78 L72 50 L106 52 L114 76 M78 78 L106 52 M106 52 L108 44 H116 M64 48 H80"/></g>`, j: { H: [110, 26], N: [101, 33], P: [72, 46], K1: [94, 56], A1: [84, 77], T1: [92, 79], K2: [86, 60], A2: [74, 80], T2: [82, 82], E1: [108, 44], W1: [113, 44], E2: [104, 44], W2: [110, 45] } },
    { name: "running stride", s: 1.0, j: { H: [90, 13], N: [87, 25], P: [80, 51], K1: [97, 63], A1: [92, 80], T1: [100, 82], K2: [70, 68], A2: [54, 74], T2: [51, 81], E1: [76, 37], W1: [70, 49], E2: [97, 36], W2: [104, 28] } },
    { name: "row finish", s: 1.1, dx: 6, scene: `<path ${c("ink")} d="M24 88 H124"/><circle ${c("eq")} cx="126" cy="76" r="13"/><circle ${c("hole")} cx="126" cy="76" r="3"/><path ${c("eql")} d="M62 58 L114 70"/>`, j: { H: [48, 41], N: [54, 52], P: [66, 80], K1: [88, 73], A1: [108, 79], T1: [110, 71], K2: [86, 75], A2: [106, 81], T2: [108, 73], E1: [46, 62], W1: [62, 58], E2: [49, 64], W2: [64, 60] }, behind: `<rect ${c("ink")} x="58" y="82" width="16" height="5" rx="2"/>` },
  ],
  mobility: [
    { name: "low lunge reach", s: 1.02, j: { H: [84, 19], N: [83, 31], P: [80, 60], K1: [104, 67], A1: [104, 89], T1: [113, 91], K2: [62, 86], A2: [40, 88], T2: [36, 91], E1: [87, 18], W1: [90, 5], E2: [79, 18], W2: [76, 5] } },
    { name: "seated fold", s: 1.3, j: { H: [100, 61], N: [90, 66], P: [60, 86], K1: [88, 87], A1: [114, 88], T1: [117, 81], K2: [86, 86], A2: [112, 87], T2: [115, 80], E1: [102, 76], W1: [112, 82], E2: [99, 75], W2: [109, 80] } },
  ],
  recovery: [
    { name: "easy walk", s: 1.0, j: { H: [83, 13], N: [82, 25], P: [80, 53], K1: [89, 70], A1: [94, 88], T1: [102, 90], K2: [74, 71], A2: [66, 87], T2: [73, 91], E1: [74, 39], W1: [70, 53], E2: [90, 39], W2: [95, 52] } },
    { name: "breathing rest", s: 1.25, j: { H: [118, 82], N: [106, 85], P: [70, 87], K1: [58, 66], A1: [44, 88], T1: [50, 91], K2: [62, 68], A2: [50, 88], T2: [56, 91], E1: [94, 76], W1: [84, 80], E2: [97, 79], W2: [88, 83] }, behind: `<rect ${c("prop")} x="30" y="86" width="104" height="6" rx="3"/>` },
  ],
};

export const FAMILY_LABEL: Record<MovementFamily, string> = {
  push: "Push",
  pull: "Pull",
  squat: "Squat",
  hinge: "Hinge",
  core: "Core",
  full: "Full body",
  cardio: "Cardio",
  mobility: "Mobility",
  recovery: "Recovery",
};

const RESTFUL = new Set<MovementFamily>(["mobility", "recovery"]);

const SCENES: Record<MovementSetting, string> = {
  none: `<circle ${c("bd")} cx="80" cy="54" r="42"/>`,
  gym: `<path ${c("bd")} d="M38 92 V46 A42 42 0 0 1 122 46 V92 Z"/><path ${c("ink")} d="M134 92 V24 M152 92 V24 M128 34 H158 M134 52 h5 M152 52 h-5"/>`,
  home: `<rect ${c("bd")} x="104" y="12" width="44" height="40" rx="4"/><path ${c("pane")} d="M126 12 V52 M104 32 H148"/><path ${c("ink")} d="M10 44 H44"/><rect ${c("prop")} x="16" y="30" width="9" height="14" rx="2"/><circle ${c("prop")} cx="34" cy="38" r="6"/><ellipse ${c("prop")} cx="80" cy="95" rx="54" ry="4"/>`,
  machine: `<rect ${c("bd")} x="118" y="14" width="30" height="78" rx="5"/><path ${c("pane")} d="M124 40 h18 M124 48 h18 M124 56 h18 M124 64 h18 M124 72 h18"/><path ${c("ink")} d="M133 14 V8 H112 V16"/><circle ${c("ink")} cx="112" cy="18" r="2.5"/>`,
  outdoor: `<circle ${c("bd")} cx="128" cy="26" r="16"/><path ${c("prop")} d="M0 80 Q40 62 82 74 T160 66 V92 H0 Z"/><path ${c("ink")} d="M24 74 V58"/><circle ${c("prop2")} cx="24" cy="52" r="9"/>`,
  hero:
    `<rect ${c("bd")} x="8" y="10" width="40" height="44" rx="4"/><path ${c("pane")} d="M28 10 V54 M8 32 H48"/><path ${c("ink")} d="M112 40 H156 M118 40 V32 M150 40 V30"/>` +
    db(126, 36) +
    db(142, 36) +
    `<path ${c("ink")} d="M108 78 H150 M114 78 V92 M144 78 V92 M108 74 H150"/>`,
};

/** FNV-1a, as in plates.cjs, so the same seed string picks the same pose. */
export function plateHash(s: string) {
  let h = 2166136261;
  for (const ch of String(s)) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const MOVEMENT_FAMILY_ORDER = Object.keys(POSES) as MovementFamily[];

export function poseFor(family: MovementFamily, seed?: string): Pose {
  const list = POSES[family];
  if (seed === undefined || seed === "") return list[0];
  const named = list.find((pose) => pose.name === seed);
  if (named) return named;
  // A pose named from another family keeps this family's tone: an incline
  // walk is cardio (teal) even though "easy walk" is drawn under recovery.
  const borrowed = MOVEMENT_FAMILY_ORDER.flatMap((other) => POSES[other]).find((pose) => pose.name === seed);
  if (borrowed) return borrowed;
  if (/^\d+$/.test(seed)) return list[Number(seed) % list.length];
  return list[plateHash(seed) % list.length];
}

function resolveTone(markup: string, restful: boolean) {
  const tone = restful ? REST : TRAIN;
  return markup.replace(/\{\{(\w+)\}\}/g, (_, part: Part) => tone[part]);
}

/**
 * Inner markup of a 160x100 movement plate. `seed` is a pose name, a numeric
 * index or any string that is hashed to pick a pose.
 */
export function movementPlateMarkup(family: MovementFamily, setting: MovementSetting = "none", seed?: string) {
  const pose = poseFor(family, seed);
  const j = pose.j;
  const feet = [j.A1[0], j.A2[0], j.T1 ? j.T1[0] : j.A1[0], j.T2 ? j.T2[0] : j.A2[0]];
  const lying = Math.abs(j.N[1] - j.P[1]) < 20;
  const xs = lying ? [j.H[0], ...feet] : feet;
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const cx = (minX + maxX) / 2;
  const rx = Math.max(18, (maxX - minX) / 2 + 8);
  const s = pose.s || 1;
  const tf = `translate(${80 + (pose.dx || 0)} ${GROUND}) scale(${s}) translate(-80 -${GROUND})`;
  const markup =
    `<rect ${c("bg")} width="160" height="100"/>${SCENES[setting]}` +
    `<rect ${c("floor")} x="0" y="${GROUND}" width="160" height="${100 - GROUND}"/><path ${c("fl")} d="M0 ${GROUND} H160"/>` +
    `<g transform="${tf}"><ellipse ${c("shadow")} cx="${cx}" cy="${GROUND}" rx="${rx}" ry="2.8"/>${pose.scene || ""}${figure(j, pose.behind, pose.front)}</g>`;
  return { markup: resolveTone(markup, RESTFUL.has(family)), poseName: pose.name };
}

export const MOVEMENT_FAMILIES = Object.keys(POSES) as MovementFamily[];
export const MOVEMENT_SETTINGS = Object.keys(SCENES) as MovementSetting[];
