// Food and taste plates. The twelve dish drawings are ported from
// improvements/RCP/mock-RCP-02-plates.html, the six taste drawings from
// improvements/SHL/mock-SHL-06.html and the hydration plate from
// improvements/WKT/stamp.cjs. The PLN mocks drew some of the same dishes in a
// second style on coloured tints; the extra subjects they add (yogurt, toast,
// oat cakes, tofu, beans, shrimp) are redrawn here in the RCP style so every
// food plate shares one look: mint tint, 2px primary-800 line, flat fills.

export type FoodSubject =
  | "bowl"
  | "plate"
  | "seared"
  | "traybake"
  | "stirfry"
  | "wrap"
  | "salad"
  | "soup"
  | "pasta"
  | "smoothie"
  | "skillet"
  | "snackboard"
  | "yogurt"
  | "toast"
  | "oatcakes"
  | "tofu"
  | "beans"
  | "shrimp"
  | "fruit"
  | "drink"
  | "eggs"
  | "water";

export type TasteSubject =
  | "mediterranean"
  | "italian"
  | "mexican"
  | "asian"
  | "indian"
  | "middle-eastern"
  | "american-comfort"
  | "high-protein-bowls"
  | "fresh-and-light"
  | "bold-and-spicy";

// Tailwind colour utilities per drawing role, spelled out for the scanner.
const R: Record<string, string> = {
  bg: "fill-mint-block",
  gd: "fill-mint-line",
  ln: "fill-none stroke-primary-800",
  w: "fill-surface",
  tr: "fill-track",
  mu: "fill-surface-muted",
  g1: "fill-primary-200",
  g2: "fill-primary-300",
  g3: "fill-primary-100",
  c1: "fill-accent-100",
  c2: "fill-accent-200",
  c3: "fill-accent-300",
  c6: "fill-accent-600",
  y1: "fill-lemon-50",
  y2: "fill-lemon-100",
  y3: "fill-lemon-200",
  s: "stroke-primary-800",
  lnw: "fill-none stroke-surface",
  ln5: "fill-none stroke-primary-500",
  hz: "stroke-mint-line",
};

const LINE = ' stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';

// "c2 s" style class lists become Tailwind classes plus the 2px line.
function cls(list: string) {
  const parts = list.split(" ");
  const stroked = parts.some((p) => p === "s" || p.startsWith("ln") || p === "hz");
  return `class="${parts.map((p) => R[p]).join(" ")}"${stroked ? LINE : ""}`;
}

/** Expands `{c2 s}` tokens in a drawing into class and stroke attributes. */
function draw(src: string) {
  return src.replace(/\{([a-z0-9 ]+)\}/g, (_, list: string) => cls(list));
}

const DISH_BG = draw(`<rect {bg} x="-40" y="-40" width="240" height="180"/><ellipse {gd} cx="80" cy="83" rx="60" ry="7"/>`);
const PLATE_RIM = `<ellipse {w s} cx="80" cy="66" rx="60" ry="16"/><ellipse {ln} cx="80" cy="66" rx="45" ry="11"/>`;

const FOOD: Record<Exclude<FoodSubject, "water">, string> = {
  bowl: `<ellipse {tr s} cx="80" cy="52" rx="44" ry="9"/><path {y2 s} d="M44 52 Q50 34 66 36 Q76 37 78 50 Z"/><path {w s} d="M70 50 Q74 32 92 34 Q104 36 102 50 Z"/><path {ln} d="M78 42 l8 -2 M84 46 l8 -1"/><path {g1 s} d="M96 50 Q100 36 112 38 Q122 40 118 52 Z"/><circle {g3 s} cx="58" cy="47" r="4"/><circle {g3 s} cx="110" cy="46" r="3.5"/><path {w s} d="M36 52 Q40 82 80 82 Q120 82 124 52 Z"/><path {ln} d="M46 62 Q80 70 114 62"/>`,
  plate: `${PLATE_RIM}<path {w s} d="M44 66 Q46 50 62 50 Q76 50 78 66 Z"/><path {ln} d="M54 58 h2 M62 55 h2 M68 60 h2"/><path {c2 s} d="M74 62 L96 48 L112 56 L92 70 Z"/><path {ln} d="M84 58 l8 -5 M90 62 l8 -5"/><circle {g2 s} cx="112" cy="64" r="6"/><circle {g2 s} cx="120" cy="60" r="5"/><path {ln} d="M112 70 v4 M120 65 v5"/>`,
  seared: `${PLATE_RIM}<path {c6 s} d="M56 64 Q54 50 72 50 Q90 50 88 62 Q80 72 56 64 Z"/><path {lnw} d="M64 56 l14 4 M62 61 l14 4"/><rect {y3 s} x="92" y="54" width="9" height="9" rx="2"/><rect {y3 s} x="102" y="60" width="9" height="9" rx="2"/><rect {y3 s} x="96" y="64" width="9" height="9" rx="2"/><path {ln5} d="M110 52 l14 -6 M112 56 l14 -5"/>`,
  traybake: `<path {tr s} d="M30 74 L46 42 L130 42 L130 74 Z"/><path {mu s} d="M36 70 L49 46 L124 46 L124 70 Z"/><circle {y3 s} cx="60" cy="58" r="6"/><circle {y3 s} cx="74" cy="64" r="5"/><circle {y3 s} cx="104" cy="54" r="5"/><path {w s} d="M80 52 h14 v9 h-14 z"/><path {w s} d="M98 62 h14 v7 h-14 z"/><path {ln} d="M56 50 l10 -2 M88 66 l12 -1 M110 50 l10 1"/><circle {g2 s} cx="66" cy="52" r="3.5"/><circle {g2 s} cx="116" cy="60" r="3.5"/>`,
  stirfry: `<path {ln} d="M112 54 L150 40"/><ellipse {tr s} cx="72" cy="60" rx="44" ry="16"/><ellipse {mu s} cx="72" cy="58" rx="36" ry="11"/><path {w s} d="M50 56 q6 -6 12 0 q-6 4 -12 0z"/><path {w s} d="M76 52 q6 -6 12 0 q-6 4 -12 0z"/><circle {g2 s} cx="64" cy="61" r="4"/><circle {g1 s} cx="90" cy="60" r="4"/><path {c3 s} d="M70 62 h8 v3 h-8z"/><path {y3 s} d="M84 54 h7 v3 h-7z"/><path {ln} d="M60 36 q-4 -6 0 -12 M74 34 q-4 -6 0 -12 M88 36 q-4 -6 0 -12"/>`,
  wrap: `<rect {y2 s} x="36" y="44" width="40" height="34" rx="14"/><ellipse {y1 s} cx="66" cy="61" rx="11" ry="17"/><ellipse {g1 s} cx="66" cy="61" rx="7" ry="12"/><ellipse {w s} cx="66" cy="61" rx="3.5" ry="6"/><g transform="rotate(-8 106 57)"><rect {y2 s} x="86" y="40" width="40" height="34" rx="14"/><ellipse {y1 s} cx="96" cy="58" rx="11" ry="17"/><ellipse {c2 s} cx="96" cy="58" rx="7" ry="12"/><ellipse {g2 s} cx="96" cy="58" rx="3.5" ry="6"/></g>`,
  salad: `<path {g1 s} d="M42 58 Q48 34 64 40 Q60 50 62 58 Z"/><path {g2 s} d="M60 58 Q70 30 88 38 Q80 48 84 58 Z"/><path {g1 s} d="M82 58 Q96 32 116 42 Q104 50 106 58 Z"/><circle {c3 s} cx="70" cy="52" r="5"/><circle {c3 s} cx="98" cy="50" r="4.5"/><circle {w s} cx="84" cy="54" r="4"/><path {w s} d="M30 58 Q36 82 80 82 Q124 82 130 58 Z"/>`,
  soup: `<ellipse {c1 s} cx="80" cy="52" rx="40" ry="9"/><circle {g2 s} cx="66" cy="51" r="3"/><circle {y3 s} cx="86" cy="53" r="3"/><circle {c3 s} cx="96" cy="50" r="2.5"/><path {w s} d="M40 52 Q42 84 80 84 Q118 84 120 52 Z"/><path {ln} d="M66 38 q-4 -6 0 -12 q4 -6 0 -12 M80 36 q-4 -6 0 -12 q4 -6 0 -12 M94 38 q-4 -6 0 -12 q4 -6 0 -12"/><path {ln} d="M116 48 L136 30"/>`,
  pasta: `<ellipse {w s} cx="80" cy="66" rx="60" ry="16"/><ellipse {y2 s} cx="80" cy="60" rx="32" ry="12"/><path {ln} d="M58 60 q22 -12 44 0 M62 64 q18 -8 36 0 M66 56 q14 -6 28 0"/><path {c3 s} d="M70 54 q10 -8 20 0 q-10 6 -20 0z"/><path {g2 s} d="M92 50 q6 -6 10 0 q-6 3 -10 0z"/>`,
  smoothie: `<path {c1 s} d="M64 34 L96 34 L92 82 L68 82 Z"/><path {ln} d="M65 46 H95"/><path {ln} d="M86 34 L98 16 L106 16"/><circle {c3 s} cx="104" cy="74" r="7"/><path {g2 s} d="M104 67 q4 -4 8 -2 q-3 3 -8 2z"/>`,
  skillet: `<path {ln} d="M118 60 L150 50"/><ellipse {tr s} cx="78" cy="62" rx="42" ry="16"/><ellipse {mu s} cx="78" cy="60" rx="34" ry="11"/><path {w s} d="M54 58 q4 -8 14 -6 q8 2 4 8 q-8 6 -18 -2z"/><circle {y3 s} cx="62" cy="57" r="3.5"/><path {w s} d="M80 54 q4 -8 14 -6 q8 2 4 8 q-8 6 -18 -2z"/><circle {y3 s} cx="88" cy="53" r="3.5"/><circle {g2 s} cx="74" cy="66" r="3"/><circle {c3 s} cx="96" cy="64" r="3"/><circle {g1 s} cx="104" cy="58" r="3"/>`,
  snackboard: `<rect {y1 s} x="34" y="56" width="92" height="22" rx="11"/><ellipse {y2 s} cx="56" cy="58" rx="12" ry="6"/><ellipse {y2 s} cx="56" cy="54" rx="12" ry="6"/><rect {w s} x="74" y="46" width="12" height="12" rx="3"/><rect {w s} x="84" y="52" width="12" height="12" rx="3"/><circle {c3 s} cx="108" cy="58" r="6"/><circle {g2 s} cx="114" cy="66" r="4"/>`,
  yogurt: `<ellipse {w s} cx="80" cy="52" rx="40" ry="9"/><circle {c3 s} cx="64" cy="50" r="4"/><circle {c2 s} cx="74" cy="48" r="4"/><circle {y3 s} cx="86" cy="49" r="3.5"/><circle {c3 s} cx="96" cy="51" r="4"/><path {ln} d="M60 54 h6 M92 55 h6"/><path {w s} d="M40 52 Q42 84 80 84 Q118 84 120 52 Z"/><path {ln} d="M50 62 Q80 70 110 62"/>`,
  toast: `${PLATE_RIM}<rect {y3 s} x="56" y="48" width="48" height="24" rx="8"/><rect {y1 s} x="60" y="52" width="40" height="16" rx="5"/><circle {c3 s} cx="70" cy="58" r="3.5"/><circle {c3 s} cx="88" cy="60" r="3.5"/><circle {g2 s} cx="80" cy="55" r="3"/>`,
  oatcakes: `${PLATE_RIM}<ellipse {y3 s} cx="72" cy="64" rx="20" ry="6"/><ellipse {y2 s} cx="80" cy="58" rx="20" ry="6"/><ellipse {y2 s} cx="86" cy="52" rx="20" ry="6"/><circle {c3 s} cx="108" cy="62" r="4"/><circle {c2 s} cx="114" cy="56" r="3.5"/>`,
  tofu: `${PLATE_RIM}<rect {y1 s} x="58" y="54" width="12" height="11" rx="2"/><rect {y1 s} x="72" y="50" width="12" height="11" rx="2"/><rect {y1 s} x="66" y="60" width="12" height="9" rx="2"/><circle {g2 s} cx="96" cy="60" r="5"/><circle {g1 s} cx="106" cy="64" r="4"/><circle {c3 s} cx="100" cy="54" r="3.5"/>`,
  beans: `<ellipse {tr s} cx="80" cy="62" rx="42" ry="14"/><ellipse {mu s} cx="80" cy="60" rx="34" ry="9"/><ellipse {g1 s} cx="66" cy="59" rx="4" ry="3"/><ellipse {g2 s} cx="74" cy="62" rx="4" ry="3"/><ellipse {y3 s} cx="84" cy="58" rx="4" ry="3"/><ellipse {g1 s} cx="92" cy="62" rx="4" ry="3"/><ellipse {y3 s} cx="98" cy="58" rx="4" ry="3"/><path {ln} d="M118 56 L144 44"/>`,
  shrimp: `${PLATE_RIM}<path {g1 s} d="M48 66 q32 -14 64 0 q-32 8 -64 0z"/><path {c3 s} d="M64 58 a9 9 0 1 1 14 6 l-4 -4 a4 4 0 1 0 -6 -3 z"/><path {c3 s} d="M86 56 a9 9 0 1 1 14 6 l-4 -4 a4 4 0 1 0 -6 -3 z"/>`,
  fruit: `<circle {c3 s} cx="66" cy="62" r="16"/><path {ln} d="M66 46 q2 -6 6 -8"/><path {g2 s} d="M70 44 q8 -6 14 -2 q-6 6 -14 2z"/><path {y2 s} d="M84 74 Q98 72 112 52 Q116 48 118 52 Q112 76 88 80 Q82 80 84 74 Z"/>`,
  drink: `<path {w s} d="M62 36 L98 36 L94 82 L66 82 Z"/><path {g3 s} d="M64 52 L96 52 L94 82 L66 82 Z"/><path {ln} d="M70 60 v12 M80 58 v16"/>`,
  eggs: `${PLATE_RIM}<path {w s} d="M50 66 q-4 -12 10 -14 q14 -4 18 6 q4 10 -10 12 q-14 4 -18 -4z"/><circle {y3 s} cx="64" cy="60" r="5"/><path {w s} d="M82 62 q-2 -12 12 -12 q14 0 14 10 q0 10 -14 10 q-12 0 -12 -8z"/><circle {y3 s} cx="95" cy="59" r="5"/>`,
};

const WATER =
  `<rect class="fill-sky-50" width="160" height="100"/><circle class="fill-sky-100" cx="80" cy="54" r="40"/>` +
  `<rect class="fill-sky-100" x="0" y="92" width="160" height="8"/><ellipse class="fill-sky-700" cx="80" cy="92" rx="52" ry="2.8" opacity=".14"/>` +
  [44, 72]
    .map(
      (x) =>
        `<rect class="fill-sky-500" x="${x}" y="40" width="22" height="52" rx="8"/><rect class="fill-sky-700" x="${x + 4}" y="30" width="14" height="11" rx="3"/><rect class="fill-surface" x="${x + 4}" y="50" width="5" height="30" rx="2.5" opacity=".35"/>`,
    )
    .join("") +
  `<rect class="fill-surface stroke-sky-500" x="101" y="41" width="20" height="50" rx="7" stroke-width="2" stroke-dasharray="4 3"/><rect class="fill-none stroke-sky-500" x="104" y="30" width="14" height="11" rx="3" stroke-width="2"/>`;

const TASTE_HORIZON = `<rect {bg} x="-40" y="-40" width="240" height="180"/><path {hz} d="M0 78 H160"/>`;

const TASTE: Record<TasteSubject, string> = {
  mediterranean: `<ellipse {w s} cx="80" cy="66" rx="50" ry="14"/><path {ln} d="M34 62 q46 26 92 0"/><circle {ln} cx="62" cy="56" r="5"/><circle {ln} cx="78" cy="52" r="5"/><path {ln} d="M92 54 q10 -14 22 -6 q-10 10 -22 6z"/>`,
  italian: `<ellipse {w s} cx="80" cy="66" rx="52" ry="14"/><path {ln} d="M58 60 q8 -18 22 -10 q14 8 2 16 q-12 6 -14 -4 q2 -8 10 -4"/><path {ln} d="M112 30 l-14 30"/>`,
  mexican: `<path {w s} d="M36 78 a44 36 0 0 1 88 0z"/><path {ln} d="M48 68 q8 -6 16 0 q8 -6 16 0 q8 -6 16 0 q8 -6 16 0"/>`,
  asian: `<path {w s} d="M40 50 h80 q-4 28 -40 28 q-36 0 -40 -28z"/><path {ln} d="M96 22 l-26 34 M108 24 l-28 32"/>`,
  indian: `<path {w s} d="M44 54 h72 v6 q0 18 -36 18 q-36 0 -36 -18z"/><path {ln} d="M64 44 q-6 -8 0 -16 M80 44 q-6 -8 0 -16 M96 44 q-6 -8 0 -16"/>`,
  "middle-eastern": `<ellipse {w s} cx="66" cy="66" rx="36" ry="12"/><circle {ln} cx="66" cy="62" r="3"/><ellipse {w s} cx="114" cy="68" rx="18" ry="8"/><path {ln} d="M106 66 q8 -6 16 0"/>`,
  "american-comfort": `<path {w s} d="M50 62 h60 q0 -22 -30 -22 q-30 0 -30 22z"/><path {ln} d="M50 66 h60"/><path {w s} d="M52 70 h56 q0 8 -8 8 h-40 q-8 0 -8 -8z"/><path {ln} d="M66 50 h2 M80 47 h2 M94 50 h2"/>`,
  "high-protein-bowls": `<path {w s} d="M40 52 Q42 78 80 78 Q118 78 120 52 Z"/><path {ln} d="M40 52 H120"/><path {ln} d="M58 52 q4 -12 14 -10 M76 50 l10 -10 M94 52 q6 -12 16 -8"/>`,
  "fresh-and-light": `<path {w s} d="M36 56 Q40 78 80 78 Q120 78 124 56 Z"/><path {ln} d="M52 56 q2 -18 18 -16 q-6 8 -4 16 M76 56 q4 -20 22 -16 q-8 8 -6 16 M100 56 q4 -14 16 -12"/>`,
  "bold-and-spicy": `<path {w s} d="M42 56 h76 q-4 22 -38 22 q-34 0 -38 -22z"/><path {ln} d="M62 46 q-6 -8 0 -16 M80 44 q-6 -8 0 -16 M98 46 q-6 -8 0 -16"/><path {ln} d="M108 70 q14 -2 20 -14"/>`,
};

export const FOOD_SUBJECTS = [...(Object.keys(FOOD) as FoodSubject[]), "water"] as FoodSubject[];
export const TASTE_SUBJECTS = Object.keys(TASTE) as TasteSubject[];

export function foodPlateMarkup(subject: FoodSubject) {
  if (subject === "water") return WATER;
  return DISH_BG + draw(FOOD[subject]);
}

export function tastePlateMarkup(subject: TasteSubject) {
  return draw(TASTE_HORIZON + TASTE[subject]);
}
