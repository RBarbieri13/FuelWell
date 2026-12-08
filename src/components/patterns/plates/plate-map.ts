import { FOOD_SUBJECTS, TASTE_SUBJECTS, type FoodSubject, type TasteSubject } from "./food-art";
import type { MovementFamily, MovementSetting } from "./movement-art";

export type PlateKind = "food" | "workout" | "exercise" | "taste";

/** Optional data fields that sharpen the match beyond the name. */
export interface PlateHints {
  /** Recipe meal ("Breakfast"), food database category ("fruits") or workout category ("upper"). */
  category?: string;
  /** Workout type ("Strength", "Recovery"). */
  type?: string;
  /** Workout equipment or format ("Gym", "Home", "Machines", "Outdoor"). */
  setting?: string;
  /** Extra text to search, e.g. a workout's focus or a recipe's tags. */
  text?: string;
  /** Pose seed; defaults to the subject so one workout always gets one pose. */
  seed?: string;
}

export type PlateSpec =
  | { kind: "food"; subject: FoodSubject; matched: boolean }
  | { kind: "taste"; subject: TasteSubject; matched: boolean }
  | { kind: "movement"; family: MovementFamily; setting: MovementSetting; seed: string; matched: boolean };

function normalize(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** Whole-word match on normalized text, so "run" never matches "crunch". */
function hasWord(text: string, words: readonly string[]) {
  const padded = ` ${text} `;
  return words.some((word) => padded.includes(` ${word} `));
}

type Rule<T> = { words: readonly string[]; to: T };

function firstMatch<T>(text: string, rules: readonly Rule<T>[]) {
  return rules.find((rule) => hasWord(text, rule.words))?.to;
}

// Dish shape first, protein second: "Salmon stir-fry" is a stir-fry.
const FOOD_RULES: Rule<FoodSubject>[] = [
  { words: ["water", "hydration", "sparkling water"], to: "water" },
  { words: ["smoothie", "shake", "smoothies", "shakes"], to: "smoothie" },
  { words: ["soup", "soups", "stew", "chili", "broth"], to: "soup" },
  { words: ["pasta", "spaghetti", "penne", "macaroni", "lasagna", "zucchini noodles", "gnocchi"], to: "pasta" },
  { words: ["stir fry", "stir fries", "fried rice", "noodle", "noodles", "ramen", "pad thai"], to: "stirfry" },
  { words: ["sheet pan", "tray bake", "traybake", "roast", "roasted vegetables"], to: "traybake" },
  { words: ["skillet", "scramble", "omelet", "omelette", "frittata", "hash"], to: "skillet" },
  { words: ["wrap", "wraps", "burrito", "taco", "tacos", "quesadilla", "sandwich", "sub", "pita"], to: "wrap" },
  { words: ["salad", "salads", "slaw"], to: "salad" },
  { words: ["toast", "bagel", "bread", "muffin", "english muffin"], to: "toast" },
  { words: ["oat cakes", "oatcakes", "pancake", "pancakes", "waffle", "waffles"], to: "oatcakes" },
  { words: ["yogurt", "parfait", "oatmeal", "porridge", "overnight oats", "cottage cheese", "cereal", "granola"], to: "yogurt" },
  { words: ["snack plate", "snack board", "snack", "bar", "crackers", "jerky", "chips", "trail mix", "popcorn", "nuts", "almonds", "cheese"], to: "snackboard" },
  { words: ["steak", "sirloin", "pork chop", "lamb", "beef"], to: "seared" },
  { words: ["shrimp", "prawn", "prawns", "scallops"], to: "shrimp" },
  { words: ["tofu", "tempeh", "seitan", "edamame"], to: "tofu" },
  { words: ["lentil", "lentils", "beans", "black bean", "chickpea", "chickpeas", "hummus"], to: "beans" },
  { words: ["egg", "eggs", "egg whites"], to: "eggs" },
  { words: ["bowl", "bowls", "poke", "rice bowl", "grain bowl"], to: "bowl" },
  { words: ["plate", "salmon", "chicken", "turkey", "fish", "cod", "tuna", "tilapia", "rice", "quinoa", "potato"], to: "plate" },
  { words: ["apple", "banana", "berries", "orange", "fruit", "grapes", "mango", "pear", "melon", "peach"], to: "fruit" },
  { words: ["coffee", "tea", "latte", "juice", "milk", "soda", "drink", "kombucha", "beer", "wine"], to: "drink" },
];

// Food database categories (src/lib/food-database.ts) and recipe meals.
const FOOD_CATEGORY: Record<string, FoodSubject> = {
  poultry: "plate",
  beef_pork: "seared",
  seafood: "plate",
  eggs_dairy: "yogurt",
  plant_protein: "tofu",
  fruits: "fruit",
  vegetables: "salad",
  grains: "toast",
  legumes_nuts: "beans",
  snacks_sweets: "snackboard",
  beverages: "drink",
  restaurant: "plate",
  condiments: "snackboard",
  expanded_ingredients: "bowl",
  breakfast: "yogurt",
  lunch: "bowl",
  dinner: "plate",
  snack: "snackboard",
};

const TASTE_RULES: Rule<TasteSubject>[] = [
  { words: ["middle eastern", "lebanese", "levantine", "persian", "falafel", "shawarma"], to: "middle-eastern" },
  { words: ["mediterranean", "greek"], to: "mediterranean" },
  { words: ["italian", "pasta", "pizza"], to: "italian" },
  { words: ["mexican", "tex mex", "latin", "taco", "burrito"], to: "mexican" },
  { words: ["asian", "chinese", "japanese", "thai", "korean", "vietnamese", "sushi"], to: "asian" },
  { words: ["indian", "curry"], to: "indian" },
  { words: ["american", "comfort", "burger", "bbq"], to: "american-comfort" },
  { words: ["high protein", "protein bowls", "bowls", "bowl"], to: "high-protein-bowls" },
  { words: ["fresh", "light", "salad"], to: "fresh-and-light" },
  { words: ["spicy", "bold", "hot"], to: "bold-and-spicy" },
];

// Exercise names to a family and, where the mocks drew it, the exact pose.
const EXERCISE_RULES: Rule<{ family: MovementFamily; pose?: string }>[] = [
  { words: ["push up", "pushup", "push ups", "incline push up"], to: { family: "push", pose: "push-up" } },
  { words: ["incline press", "incline bench press", "incline dumbbell press"], to: { family: "push", pose: "incline press" } },
  { words: ["half kneeling press", "landmine press"], to: { family: "push", pose: "half-kneeling press" } },
  { words: ["lateral raise", "front raise", "rear delt fly"], to: { family: "push", pose: "lateral raise" } },
  { words: ["dumbbell press", "dumbbell bench press", "bench press", "barbell bench press", "chest press", "cable fly", "dips"], to: { family: "push", pose: "dumbbell bench press" } },
  { words: ["overhead press", "shoulder press", "arnold press", "dumbbell shoulder press", "triceps pressdown", "dumbbell thruster"], to: { family: "push", pose: "overhead press" } },
  { words: ["pull up", "chin up", "lat pulldown", "dead hang", "pulldown"], to: { family: "pull", pose: "pull-up top" } },
  { words: ["row", "one arm row", "cable row", "seated cable row", "dumbbell row", "barbell row", "face pull", "band pull apart", "biceps curl", "hammer curl", "curl", "scapular wall slide"], to: { family: "pull", pose: "bent-over row" } },
  { words: ["rowing machine", "rowing", "erg"], to: { family: "cardio", pose: "row finish" } },
  { words: ["goblet squat", "air squat", "bodyweight squat", "squat to stand", "deep squat breathing"], to: { family: "squat", pose: "goblet squat bottom" } },
  { words: ["reverse lunge", "walking lunge", "lateral lunge", "split squat", "bulgarian split squat", "lunge"], to: { family: "full", pose: "reverse lunge" } },
  { words: ["back squat", "front squat", "box squat", "leg press", "leg extension", "squat"], to: { family: "squat", pose: "back squat bottom" } },
  { words: ["kettlebell swing", "swing"], to: { family: "hinge", pose: "kettlebell swing" } },
  { words: ["romanian deadlift", "deadlift", "hinge drill", "hip thrust", "glute bridge", "pilates bridge", "hamstring curl", "cable pull through", "good morning"], to: { family: "hinge", pose: "romanian deadlift" } },
  { words: ["dead bug", "hollow hold", "crunch", "cable crunch", "russian twist", "bird dog", "hanging leg raise"], to: { family: "core", pose: "dead bug" } },
  { words: ["plank", "side plank", "pallof press", "mountain climber", "bear crawl", "cable rotation", "anti rotation"], to: { family: "core", pose: "forearm plank" } },
  { words: ["farmer carry", "suitcase carry", "suitcase march", "carry", "medicine ball slam", "battle ropes", "burpee"], to: { family: "full", pose: "farmer carry" } },
  { words: ["step up", "bench step up", "step down", "calf raise", "tibialis raise"], to: { family: "full", pose: "step-up" } },
  { words: ["bike", "ride", "cycling", "stationary bike", "zone 2 ride", "spin"], to: { family: "cardio", pose: "ride" } },
  { words: ["run", "running", "jog", "sprint", "jump rope", "cadence pickup", "tempo finish", "intervals", "interval", "elliptical", "steady effort", "swimming laps", "swim"], to: { family: "cardio", pose: "running stride" } },
  { words: ["walk", "warm up walk", "cool down walk", "incline walk", "recovery interval", "banded walk", "glute med walk"], to: { family: "recovery", pose: "easy walk" } },
  { words: ["breathing", "breathing reset", "crocodile breathing", "child s pose", "savasana", "rest"], to: { family: "recovery", pose: "breathing rest" } },
  { words: ["hamstring floss", "seated fold", "forward fold", "pigeon"], to: { family: "mobility", pose: "seated fold" } },
  { words: ["stretch", "couch stretch", "hip flexor stretch", "90 90 switch", "thoracic reach", "ankle rocks", "wall slide", "hip airplane", "inchworm", "yoga flow", "mobility flow", "mobility", "yoga", "pilates"], to: { family: "mobility", pose: "low lunge reach" } },
];

// Workout titles and focus text, checked before the category.
const WORKOUT_RULES: Rule<MovementFamily>[] = [
  { words: ["recovery", "deload walk", "rest day", "breathing"], to: "recovery" },
  { words: ["mobility", "yoga", "stretch", "reset", "flexibility"], to: "mobility" },
  { words: ["ride", "bike", "cycling", "run", "running", "cardio", "zone 2", "intervals", "hiit", "conditioning", "rowing", "walk", "swim"], to: "cardio" },
  { words: ["core", "abs", "anti rotation"], to: "core" },
  { words: ["pull", "row", "back", "posture", "rear delt", "biceps"], to: "pull" },
  { words: ["push", "press", "chest", "triceps", "shoulders"], to: "push" },
  { words: ["hinge", "deadlift", "glute", "glutes", "hamstring", "hamstrings", "posterior"], to: "hinge" },
  { words: ["squat", "quads", "legs", "lower"], to: "squat" },
  { words: ["full body", "full", "total body", "circuit"], to: "full" },
];

const WORKOUT_CATEGORY: Record<string, MovementFamily> = {
  upper: "push",
  lower: "squat",
  full: "full",
  core: "core",
  mobility: "mobility",
  cardio: "cardio",
  strength: "full",
  recovery: "recovery",
};

const SETTING_RULES: Rule<MovementSetting>[] = [
  { words: ["machine", "machines", "cable machine"], to: "machine" },
  { words: ["outdoor", "outdoors", "trail", "park"], to: "outdoor" },
  { words: ["home", "travel", "hotel", "bodyweight", "minimal kit", "minimal equipment"], to: "home" },
  { words: ["gym", "barbell", "rack"], to: "gym" },
];

export function resolveFoodSubject(name: string, hints: PlateHints = {}): { subject: FoodSubject; matched: boolean } {
  if ((FOOD_SUBJECTS as string[]).includes(name)) return { subject: name as FoodSubject, matched: true };
  const fromName = firstMatch(normalize(`${name} ${hints.text ?? ""}`), FOOD_RULES);
  if (fromName) return { subject: fromName, matched: true };
  const fromCategory = hints.category ? FOOD_CATEGORY[normalize(hints.category).replace(/ /g, "_")] : undefined;
  if (fromCategory) return { subject: fromCategory, matched: true };
  return { subject: "plate", matched: false };
}

export function resolveTasteSubject(name: string): { subject: TasteSubject; matched: boolean } {
  if ((TASTE_SUBJECTS as string[]).includes(name)) return { subject: name as TasteSubject, matched: true };
  const subject = firstMatch(normalize(name), TASTE_RULES);
  return subject ? { subject, matched: true } : { subject: "high-protein-bowls", matched: false };
}

export function resolveExercise(name: string): { family: MovementFamily; pose: string | undefined; matched: boolean } {
  const rule = firstMatch(normalize(name), EXERCISE_RULES);
  if (rule) return { family: rule.family, pose: rule.pose, matched: true };
  return { family: "full", pose: undefined, matched: false };
}

export function resolveWorkoutFamily(title: string, hints: PlateHints = {}): { family: MovementFamily; matched: boolean } {
  const type = hints.type ? normalize(hints.type) : "";
  if (type === "recovery") return { family: "recovery", matched: true };
  if (type === "mobility") return { family: "mobility", matched: true };
  const fromText = firstMatch(normalize(`${title} ${hints.text ?? ""}`), WORKOUT_RULES);
  if (fromText) return { family: fromText, matched: true };
  const fromCategory = hints.category ? WORKOUT_CATEGORY[normalize(hints.category)] : undefined;
  if (fromCategory) return { family: fromCategory, matched: true };
  if (type === "cardio" || type === "conditioning") return { family: "cardio", matched: true };
  return { family: "full", matched: false };
}

export function resolveSetting(text = ""): MovementSetting {
  return firstMatch(normalize(text), SETTING_RULES) ?? "none";
}

/**
 * Picks the drawing for any recipe, food, workout or exercise name. Never
 * throws and never returns nothing: an unknown name gets the kind's default
 * plate and `matched: false`.
 */
export function resolvePlate(kind: PlateKind, subject: string, hints: PlateHints = {}): PlateSpec {
  switch (kind) {
    case "food": {
      const food = resolveFoodSubject(subject, hints);
      return { kind: "food", ...food };
    }
    case "taste": {
      const taste = resolveTasteSubject(subject);
      return { kind: "taste", ...taste };
    }
    case "exercise": {
      const exercise = resolveExercise(subject);
      return {
        kind: "movement",
        family: exercise.family,
        setting: resolveSetting(hints.setting),
        seed: hints.seed ?? exercise.pose ?? subject,
        matched: exercise.matched,
      };
    }
    case "workout": {
      const workout = resolveWorkoutFamily(subject, hints);
      return {
        kind: "movement",
        family: workout.family,
        setting: resolveSetting(hints.setting ?? subject),
        seed: hints.seed ?? subject,
        matched: workout.matched,
      };
    }
  }
}
