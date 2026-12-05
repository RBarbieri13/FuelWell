import {
  Bike,
  Dumbbell,
  Waves,
  type LucideIcon,
} from "lucide-react";
import { getExerciseDiagram, TOP_EXERCISE_DIAGRAM_NAMES } from "@/lib/exercise-diagrams";
import { normalizeSearchText } from "@/lib/search-utils";

export type WorkoutCategory =
  | "upper"
  | "lower"
  | "full"
  | "core"
  | "mobility"
  | "cardio";

export type WorkoutType =
  | "Strength"
  | "Cardio"
  | "Mobility"
  | "Recovery"
  | "Conditioning";

/** Movement family: the library's Focus facet and the drawn plate (MOV-02, MOV-03). */
export type WorkoutFamily =
  | "push"
  | "pull"
  | "squat"
  | "hinge"
  | "core"
  | "full"
  | "cardio"
  | "mobility"
  | "recovery";

/** Where the session happens: the Equipment facet and the plate backdrop. */
export type WorkoutSetting = "gym" | "home" | "machine" | "outdoor";

export const WORKOUT_FAMILIES: WorkoutFamily[] = [
  "push",
  "pull",
  "squat",
  "hinge",
  "core",
  "full",
  "cardio",
  "mobility",
  "recovery",
];

export const FAMILY_LABEL: Record<WorkoutFamily, string> = {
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

export const WORKOUT_SETTINGS: WorkoutSetting[] = ["gym", "home", "machine", "outdoor"];

export const SETTING_LABEL: Record<WorkoutSetting, string> = {
  gym: "Gym",
  home: "Home",
  machine: "Machines",
  outdoor: "Outdoor",
};

export interface WorkoutBlock {
  name: string;
  time: string;
  detail: string;
}

export type WorkoutLengthBucket = "under-20" | "20-35" | "35-50" | "50-plus";

export interface WorkoutExercise {
  id: string;
  name: string;
  target: string;
  sets: number;
  reps: string;
  time: string;
  rest: string;
  notes: string;
  graphicHint: string;
}

export interface WorkoutLibraryItem {
  id: string;
  title: string;
  duration: string;
  intensity: string;
  focus: string;
  category: WorkoutCategory;
  categoryLabel: string;
  workoutType: WorkoutType;
  equipment: string;
  goal: string;
  icon: LucideIcon;
  detail: string;
  summary: string;
  verdict: string;
  why: string;
  fuel: string;
  estimatedBurn: string;
  recoveryCost: string;
  bestFor: string[];
  blocks: WorkoutBlock[];
  targetMuscles?: string[];
  tags?: string[];
  exercisePlan?: WorkoutExercise[];
  family: WorkoutFamily;
  setting: WorkoutSetting;
  /** Generated versions only: the template they were built from, e.g. "upper-pull". */
  templateId?: string;
  /** Generated versions only: the version, e.g. "base" or "deload". */
  variantId?: string;
}

type CuratedWorkout = Omit<WorkoutLibraryItem, "family" | "setting">;

const CURATED_WORKOUTS_BASE: CuratedWorkout[] = [
  {
    id: "low-impact-strength",
    title: "Low-impact strength",
    duration: "34 min",
    intensity: "Moderate",
    focus: "Full body technique",
    category: "full",
    categoryLabel: "Full body",
    workoutType: "Strength",
    equipment: "Dumbbells, bench",
    goal: "Technique and low soreness cost",
    icon: Dumbbell,
    detail: "Keeps leg volume gentle while still keeping your training streak going.",
    summary:
      "A controlled full-body session that keeps lower-body volume modest while still giving you a useful training stimulus.",
    verdict: "Recommended today",
    why:
      "FuelWell is using user-entered soreness and meals plus estimated activity. Because leg soreness is elevated, this avoids jumps, sprints, and high-rep squats.",
    fuel: "Eat 25-35g protein within two hours. Add 35-50g carbs before training if lunch was light.",
    estimatedBurn: "210-270 kcal",
    recoveryCost: "Low-moderate",
    bestFor: ["Training streak", "Technique", "Low soreness cost"],
    blocks: [
      { name: "Warm-up", time: "6 min", detail: "Easy bike, hip circles, shoulder openers" },
      { name: "Strength circuit", time: "20 min", detail: "Incline push-up, hinge drill, cable row, dead bug" },
      { name: "Cool down", time: "8 min", detail: "Hamstring floss, couch stretch, nasal breathing" },
    ],
  },
  {
    id: "zone-2-ride",
    title: "Zone 2 ride",
    duration: "42 min",
    intensity: "Easy",
    focus: "Aerobic base",
    category: "cardio",
    categoryLabel: "Cardio",
    workoutType: "Cardio",
    equipment: "Bike",
    goal: "Aerobic base",
    icon: Bike,
    detail: "Nice if you want to move without adding soreness before tomorrow.",
    summary:
      "A conversational aerobic ride that builds base fitness without asking sore legs for peak output.",
    verdict: "Good alternative",
    why:
      "This stays below interval intensity because FuelWell does not yet have live heart-rate or HRV data connected.",
    fuel: "Hydrate before starting. Add a carb snack if the ride begins more than three hours after lunch.",
    estimatedBurn: "260-360 kcal",
    recoveryCost: "Low",
    bestFor: ["Aerobic base", "Low impact", "Steady sweat"],
    blocks: [
      { name: "Ramp", time: "8 min", detail: "Gradually settle into easy breathing" },
      { name: "Steady ride", time: "28 min", detail: "Keep effort at 4-5/10, able to speak in sentences" },
      { name: "Spin down", time: "6 min", detail: "Light cadence, no final push" },
    ],
  },
  {
    id: "mobility-reset",
    title: "Mobility reset",
    duration: "18 min",
    intensity: "Light",
    focus: "Hips and upper back",
    category: "mobility",
    categoryLabel: "Mobility",
    workoutType: "Mobility",
    equipment: "Mat",
    goal: "Restore range of motion",
    icon: Waves,
    detail: "A calm reset for the hips and upper back when energy is running low.",
    summary:
      "A short reset for hips, upper back, and breathing when the better choice is protecting tomorrow's training.",
    verdict: "Recovery option",
    why:
      "FuelWell has user-entered soreness but no wearable readiness yet. This option intentionally creates the lowest recovery cost.",
    fuel: "No special pre-fuel needed. Log dinner protein afterward so the recovery estimate improves.",
    estimatedBurn: "45-80 kcal",
    recoveryCost: "Very low",
    bestFor: ["Downshifting", "Stiff hips", "Desk posture"],
    blocks: [
      { name: "Downshift", time: "4 min", detail: "Box breathing and easy spinal rotations" },
      { name: "Mobility flow", time: "10 min", detail: "90/90 switches, couch stretch, thoracic reach" },
      { name: "Finish", time: "4 min", detail: "Long exhales, calves, light walk" },
    ],
  },
  {
    id: "upper-push-base",
    title: "Upper push base",
    duration: "38 min",
    intensity: "Moderate",
    focus: "Chest, shoulders, triceps",
    category: "upper",
    categoryLabel: "Upper body",
    workoutType: "Strength",
    equipment: "Dumbbells, cable",
    goal: "Pressing strength",
    icon: Dumbbell,
    detail: "A controlled push session with shoulder-friendly volume.",
    summary:
      "A pressing day that builds chest, shoulders, and triceps while keeping reps crisp and joints quiet.",
    verdict: "Push strength",
    why:
      "This is a good fit when lower body is sore but you still want a real strength session.",
    fuel: "Pair with a protein-forward meal. Add a carb serving if the last meal was more than three hours ago.",
    estimatedBurn: "190-260 kcal",
    recoveryCost: "Moderate",
    bestFor: ["Upper body", "Pressing", "Gym day"],
    blocks: [
      { name: "Prime shoulders", time: "6 min", detail: "Band pull-aparts, wall slides, light push-ups" },
      { name: "Main work", time: "24 min", detail: "Dumbbell press, landmine press, cable fly, triceps pressdown" },
      { name: "Reset", time: "8 min", detail: "Pec doorway stretch, lat breathing, easy walk" },
    ],
  },
  {
    id: "upper-pull-posture",
    title: "Upper pull posture",
    duration: "36 min",
    intensity: "Moderate",
    focus: "Back and rear delts",
    category: "upper",
    categoryLabel: "Upper body",
    workoutType: "Strength",
    equipment: "Cable, bands",
    goal: "Rows and posture",
    icon: Dumbbell,
    detail: "Rows, pulldowns, and scapular control for desk-heavy days.",
    summary:
      "A back-focused lift that balances desk posture with rows, pulldowns, rear delts, and carries.",
    verdict: "Posture builder",
    why:
      "This avoids leg fatigue while still giving the day a clear strength target.",
    fuel: "Protein matters most here. A light carb snack helps if you are training late afternoon.",
    estimatedBurn: "180-245 kcal",
    recoveryCost: "Moderate",
    bestFor: ["Back strength", "Desk posture", "Upper body"],
    blocks: [
      { name: "Scap prep", time: "6 min", detail: "Band rows, dead hangs, thoracic reach" },
      { name: "Pull session", time: "23 min", detail: "Lat pulldown, cable row, face pull, farmer carry" },
      { name: "Unwind", time: "7 min", detail: "Child's pose reach, neck reset, nasal breathing" },
    ],
  },
  {
    id: "lower-hinge-strength",
    title: "Lower hinge strength",
    duration: "44 min",
    intensity: "Hard",
    focus: "Glutes and hamstrings",
    category: "lower",
    categoryLabel: "Lower body",
    workoutType: "Strength",
    equipment: "Barbell or dumbbells",
    goal: "Posterior chain",
    icon: Dumbbell,
    detail: "Hinge-dominant strength without turning it into a conditioning test.",
    summary:
      "A posterior-chain session for days when energy is high and hamstrings are ready for heavier work.",
    verdict: "Hard strength day",
    why:
      "This is intentionally higher recovery cost, so it belongs on a day with good sleep and lower soreness.",
    fuel: "Have carbs in the prior meal and plan 30g+ protein after. This is not a fasted-session pick.",
    estimatedBurn: "280-380 kcal",
    recoveryCost: "High",
    bestFor: ["Glutes", "Hamstrings", "Heavy lifting"],
    blocks: [
      { name: "Ramp", time: "8 min", detail: "Glute bridges, hinge patterning, light RDL sets" },
      { name: "Strength", time: "28 min", detail: "Romanian deadlift, hip thrust, hamstring curl, suitcase carry" },
      { name: "Exit", time: "8 min", detail: "Hamstring floss, hip flexor stretch, easy walk" },
    ],
  },
  {
    id: "lower-knee-friendly",
    title: "Knee-friendly lower",
    duration: "32 min",
    intensity: "Moderate",
    focus: "Glutes, calves, stability",
    category: "lower",
    categoryLabel: "Lower body",
    workoutType: "Strength",
    equipment: "Mini band, dumbbells",
    goal: "Leg work with less knee stress",
    icon: Dumbbell,
    detail: "A lower-body option when knees need a quieter training day.",
    summary:
      "A lower-body session that biases hips, calves, and control instead of high knee flexion.",
    verdict: "Joint-friendlier legs",
    why:
      "This gives lower-body work without asking for deep squats or jump volume.",
    fuel: "A normal meal is enough. Add electrolytes if you are pairing it with a longer walk.",
    estimatedBurn: "170-240 kcal",
    recoveryCost: "Low-moderate",
    bestFor: ["Glutes", "Stability", "Knee-sensitive days"],
    blocks: [
      { name: "Prep", time: "6 min", detail: "Banded walks, calf raises, hip airplanes" },
      { name: "Controlled strength", time: "20 min", detail: "Box squat, step-down, hip bridge, calf raise" },
      { name: "Mobility", time: "6 min", detail: "Ankle rocks, quad stretch, low lunge breathing" },
    ],
  },
  {
    id: "core-anti-rotation",
    title: "Core anti-rotation",
    duration: "22 min",
    intensity: "Light",
    focus: "Obliques and trunk control",
    category: "core",
    categoryLabel: "Core",
    workoutType: "Strength",
    equipment: "Cable or band",
    goal: "Bracing and rotation control",
    icon: Dumbbell,
    detail: "Pallof presses, carries, and dead bug variations.",
    summary:
      "A core session built around resisting rotation, holding position, and improving trunk control.",
    verdict: "Core control",
    why:
      "Short core work can fit between heavier sessions without creating much soreness.",
    fuel: "No special pre-fuel needed unless this follows a long cardio session.",
    estimatedBurn: "70-120 kcal",
    recoveryCost: "Low",
    bestFor: ["Core", "Bracing", "Short session"],
    blocks: [
      { name: "Brace", time: "4 min", detail: "Crocodile breathing and dead bug practice" },
      { name: "Anti-rotation", time: "14 min", detail: "Pallof press, suitcase carry, side plank, bird dog" },
      { name: "Decompress", time: "4 min", detail: "Child's pose, spinal rocks, long exhales" },
    ],
  },
  {
    id: "core-finisher",
    title: "Core finisher",
    duration: "14 min",
    intensity: "Moderate",
    focus: "Abs and carries",
    category: "core",
    categoryLabel: "Core",
    workoutType: "Conditioning",
    equipment: "Kettlebell optional",
    goal: "Short trunk finisher",
    icon: Dumbbell,
    detail: "A compact finisher when the main workout was short.",
    summary:
      "A short trunk finisher that adds useful density without taking over the whole session.",
    verdict: "Fast add-on",
    why:
      "Use it when today's workout felt too short but you do not want another full lift.",
    fuel: "No special fuel needed. Keep water nearby if pairing with conditioning.",
    estimatedBurn: "80-135 kcal",
    recoveryCost: "Low-moderate",
    bestFor: ["Finisher", "Carries", "Time crunch"],
    blocks: [
      { name: "Set up", time: "2 min", detail: "Light plank, hollow hold practice" },
      { name: "Rounds", time: "10 min", detail: "Carry, mountain climber, dead bug, side plank" },
      { name: "Breathe", time: "2 min", detail: "Tall kneeling breathing and spinal flexion" },
    ],
  },
  {
    id: "full-body-circuit",
    title: "Full-body circuit",
    duration: "40 min",
    intensity: "Hard",
    focus: "Push, pull, squat, carry",
    category: "full",
    categoryLabel: "Full body",
    workoutType: "Conditioning",
    equipment: "Dumbbells",
    goal: "Sweat and strength blend",
    icon: Dumbbell,
    detail: "Circuit work for days when energy is high and soreness is low.",
    summary:
      "A sweatier full-body circuit that blends strength patterns with conditioning pace.",
    verdict: "High-energy option",
    why:
      "This is better when soreness is low and you want an efficient training effect.",
    fuel: "Eat carbs before this if the last meal was light. Prioritize protein and fluids afterward.",
    estimatedBurn: "300-430 kcal",
    recoveryCost: "High",
    bestFor: ["Conditioning", "Full body", "Sweat"],
    blocks: [
      { name: "Warm-up", time: "7 min", detail: "Bike, squat-to-stand, inchworm, light rows" },
      { name: "Circuit", time: "26 min", detail: "Goblet squat, push-up, row, carry, dead bug for 4 rounds" },
      { name: "Cool down", time: "7 min", detail: "Hip flexor stretch, lat stretch, easy breathing" },
    ],
  },
  {
    id: "full-body-minimal",
    title: "Minimal-equipment full body",
    duration: "28 min",
    intensity: "Moderate",
    focus: "Bodyweight strength",
    category: "full",
    categoryLabel: "Full body",
    workoutType: "Strength",
    equipment: "Bodyweight",
    goal: "Travel-friendly training",
    icon: Dumbbell,
    detail: "Push-ups, split squats, hinges, and planks with no gym dependency.",
    summary:
      "A practical no-gym session for travel days, home days, or any day when setup needs to be minimal.",
    verdict: "No-equipment fit",
    why:
      "It keeps the movement pattern complete without depending on a gym or equipment availability.",
    fuel: "Normal meal timing is fine. Add protein afterward if this replaces a planned lift.",
    estimatedBurn: "150-220 kcal",
    recoveryCost: "Moderate",
    bestFor: ["Travel", "Home workout", "No equipment"],
    blocks: [
      { name: "Prime", time: "5 min", detail: "Squat-to-stand, plank walkout, glute bridge" },
      { name: "Strength", time: "18 min", detail: "Push-up, split squat, single-leg hinge, plank shoulder tap" },
      { name: "Reset", time: "5 min", detail: "Couch stretch, child's pose, calf rocks" },
    ],
  },
  {
    id: "walk-run-intervals",
    title: "Walk-run intervals",
    duration: "30 min",
    intensity: "Moderate",
    focus: "Aerobic conditioning",
    category: "cardio",
    categoryLabel: "Cardio",
    workoutType: "Cardio",
    equipment: "Treadmill or outdoors",
    goal: "Build running tolerance",
    icon: Bike,
    detail: "Gentle intervals that keep effort repeatable.",
    summary:
      "A repeatable walk-run session that builds tolerance without turning every interval into a test.",
    verdict: "Cardio builder",
    why:
      "Intervals help you run more total minutes while keeping effort and impact manageable.",
    fuel: "Have a small carb source if training before a meal. Hydrate well if outdoors.",
    estimatedBurn: "220-340 kcal",
    recoveryCost: "Moderate",
    bestFor: ["Running base", "Intervals", "Cardio"],
    blocks: [
      { name: "Warm-up walk", time: "6 min", detail: "Easy pace, gradually lengthen stride" },
      { name: "Intervals", time: "20 min", detail: "Alternate 1 min run with 2 min walk at repeatable effort" },
      { name: "Cool down", time: "4 min", detail: "Walk until breathing is easy" },
    ],
  },
  {
    id: "incline-walk",
    title: "Incline walk",
    duration: "35 min",
    intensity: "Easy",
    focus: "Low-impact cardio",
    category: "cardio",
    categoryLabel: "Cardio",
    workoutType: "Cardio",
    equipment: "Treadmill",
    goal: "Steps and steady burn",
    icon: Bike,
    detail: "A low-impact cardio option that pairs well with strength days.",
    summary:
      "A steady incline walk for steps, sweat, and recovery-friendly calorie burn.",
    verdict: "Low-impact cardio",
    why:
      "It adds movement without asking for running impact or heavy lifting recovery.",
    fuel: "Hydration is enough for most days. Bring water if the room is warm.",
    estimatedBurn: "190-310 kcal",
    recoveryCost: "Low",
    bestFor: ["Steps", "Low impact", "Easy cardio"],
    blocks: [
      { name: "Build", time: "7 min", detail: "Start flat, then raise incline gradually" },
      { name: "Steady climb", time: "23 min", detail: "Keep breathing controlled and posture tall" },
      { name: "Downshift", time: "5 min", detail: "Lower incline and walk easy" },
    ],
  },
  {
    id: "hips-ankles-reset",
    title: "Hips and ankles reset",
    duration: "16 min",
    intensity: "Light",
    focus: "Hips, ankles, calves",
    category: "mobility",
    categoryLabel: "Mobility",
    workoutType: "Mobility",
    equipment: "Mat",
    goal: "Lower-body mobility",
    icon: Waves,
    detail: "Mobility prep for squats, rides, and long walks.",
    summary:
      "A lower-body mobility preview for opening hips, ankles, and calves before training or after a long sit.",
    verdict: "Lower reset",
    why:
      "This sits close to the mobility reset but focuses the work below the waist.",
    fuel: "No pre-fuel needed. Use it before dinner or before a lower-body session.",
    estimatedBurn: "35-65 kcal",
    recoveryCost: "Very low",
    bestFor: ["Hips", "Ankles", "Squat prep"],
    blocks: [
      { name: "Open hips", time: "5 min", detail: "90/90 switches, hip flexor pulses, glute bridge hold" },
      { name: "Own ankles", time: "7 min", detail: "Knee-to-wall rocks, calf stretch, tibialis raises" },
      { name: "Integrate", time: "4 min", detail: "Deep squat breathing and easy walking" },
    ],
  },
  {
    id: "upper-back-reset",
    title: "Upper back reset",
    duration: "15 min",
    intensity: "Light",
    focus: "Thoracic spine and shoulders",
    category: "mobility",
    categoryLabel: "Mobility",
    workoutType: "Mobility",
    equipment: "Foam roller optional",
    goal: "Undo desk posture",
    icon: Waves,
    detail: "A quick upper-back flow for breathing and overhead comfort.",
    summary:
      "A shoulder and thoracic reset for desk-heavy days, overhead stiffness, or pre-lift prep.",
    verdict: "Posture reset",
    why:
      "This is the closest option when the goal is moving better rather than training harder.",
    fuel: "No special fuel needed. Treat it like movement hygiene.",
    estimatedBurn: "30-55 kcal",
    recoveryCost: "Very low",
    bestFor: ["Upper back", "Shoulders", "Desk posture"],
    blocks: [
      { name: "Release", time: "4 min", detail: "Foam roller extensions or towel-supported breathing" },
      { name: "Reach", time: "7 min", detail: "Thread-the-needle, wall slides, scap push-ups" },
      { name: "Set posture", time: "4 min", detail: "Band pull-aparts and tall breathing" },
    ],
  },
  {
    id: "recovery-walk",
    title: "Recovery walk",
    duration: "25 min",
    intensity: "Easy",
    focus: "Steps and downshift",
    category: "cardio",
    categoryLabel: "Cardio",
    workoutType: "Recovery",
    equipment: "None",
    goal: "Move without fatigue",
    icon: Bike,
    detail: "A walk that counts as momentum without draining tomorrow.",
    summary:
      "A recovery-focused walk that keeps your streak alive and helps digestion without creating training debt.",
    verdict: "Recovery day",
    why:
      "This is the lowest-friction option when readiness is uncertain or you are protecting tomorrow.",
    fuel: "No pre-fuel needed. Consider it a walk after a meal when possible.",
    estimatedBurn: "90-160 kcal",
    recoveryCost: "Very low",
    bestFor: ["Recovery", "Steps", "After meals"],
    blocks: [
      { name: "Start easy", time: "5 min", detail: "Walk at a pace that lowers stress" },
      { name: "Steady steps", time: "16 min", detail: "Keep shoulders loose and breathing nasal if possible" },
      { name: "Finish calm", time: "4 min", detail: "Slow pace and note how legs feel afterward" },
    ],
  },
];

const CURATED_FACETS: Record<string, { family: WorkoutFamily; setting: WorkoutSetting }> = {
  "low-impact-strength": { family: "full", setting: "gym" },
  "zone-2-ride": { family: "cardio", setting: "machine" },
  "mobility-reset": { family: "mobility", setting: "home" },
  "upper-push-base": { family: "push", setting: "gym" },
  "upper-pull-posture": { family: "pull", setting: "gym" },
  "lower-hinge-strength": { family: "hinge", setting: "gym" },
  "lower-knee-friendly": { family: "squat", setting: "home" },
  "core-anti-rotation": { family: "core", setting: "gym" },
  "core-finisher": { family: "core", setting: "home" },
  "full-body-circuit": { family: "full", setting: "home" },
  "full-body-minimal": { family: "full", setting: "home" },
  "walk-run-intervals": { family: "cardio", setting: "outdoor" },
  "incline-walk": { family: "cardio", setting: "machine" },
  "hips-ankles-reset": { family: "mobility", setting: "home" },
  "upper-back-reset": { family: "mobility", setting: "home" },
  "recovery-walk": { family: "recovery", setting: "outdoor" },
};

const CURATED_WORKOUTS: WorkoutLibraryItem[] = CURATED_WORKOUTS_BASE.map((workout) => {
  const facets = CURATED_FACETS[workout.id];
  if (!facets) throw new Error(`Curated workout ${workout.id} has no family and setting.`);
  return { ...workout, ...facets };
});

const TEMPLATE_FAMILY: Record<string, WorkoutFamily> = {
  "upper-push": "push",
  "upper-pull": "pull",
  "lower-squat": "squat",
  "lower-hinge": "hinge",
  "core-stability": "core",
  "zone-2": "cardio",
  intervals: "cardio",
  "mobility-flow": "mobility",
  recovery: "recovery",
  "full-body": "full",
};

type GeneratedWorkoutTemplate = {
  id: string;
  title: string;
  category: WorkoutCategory;
  categoryLabel: string;
  workoutType: WorkoutType;
  equipment: string;
  icon: LucideIcon;
  focus: string;
  goal: string;
  intensity: string;
  minutes: number;
  burn: string;
  recoveryCost: string;
  bestFor: string[];
  blocks: WorkoutBlock[];
};

const workoutTemplates: GeneratedWorkoutTemplate[] = [
  {
    id: "upper-push",
    title: "Upper push",
    category: "upper",
    categoryLabel: "Upper body",
    workoutType: "Strength",
    equipment: "Dumbbells or machines",
    icon: Dumbbell,
    focus: "Chest, shoulders, triceps",
    goal: "Pressing strength",
    intensity: "Moderate",
    minutes: 36,
    burn: "170-260 kcal",
    recoveryCost: "Moderate",
    bestFor: ["Chest", "Shoulders", "Pressing"],
    blocks: [
      { name: "Warm-up", time: "6 min", detail: "Band pull-aparts, wall slides, light presses" },
      { name: "Main work", time: "24 min", detail: "Press, incline press, lateral raise, triceps pressdown" },
      { name: "Regression", time: "as needed", detail: "Use machines or reduce range if shoulders feel pinchy" },
    ],
  },
  {
    id: "upper-pull",
    title: "Upper pull",
    category: "upper",
    categoryLabel: "Upper body",
    workoutType: "Strength",
    equipment: "Cable, bands, or dumbbells",
    icon: Dumbbell,
    focus: "Back, rear delts, biceps",
    goal: "Rows and posture",
    intensity: "Moderate",
    minutes: 34,
    burn: "160-245 kcal",
    recoveryCost: "Moderate",
    bestFor: ["Back", "Posture", "Pulling"],
    blocks: [
      { name: "Prime", time: "5 min", detail: "Scap rows, dead hangs, thoracic reaches" },
      { name: "Main work", time: "23 min", detail: "Pulldown, row, face pull, curl" },
      { name: "Progression", time: "as ready", detail: "Add load only if reps stay smooth" },
    ],
  },
  {
    id: "lower-squat",
    title: "Lower squat",
    category: "lower",
    categoryLabel: "Lower body",
    workoutType: "Strength",
    equipment: "Dumbbells, rack, or leg press",
    icon: Dumbbell,
    focus: "Quads, glutes, calves",
    goal: "Squat pattern",
    intensity: "Hard",
    minutes: 42,
    burn: "260-390 kcal",
    recoveryCost: "High",
    bestFor: ["Leg strength", "Quads", "Glutes"],
    blocks: [
      { name: "Prep", time: "8 min", detail: "Ankle rocks, goblet squat holds, glute bridge" },
      { name: "Main work", time: "27 min", detail: "Squat or press, split squat, calf raise, carry" },
      { name: "Limitation note", time: "as needed", detail: "Swap deep knee flexion for box squats when knees are irritated" },
    ],
  },
  {
    id: "lower-hinge",
    title: "Lower hinge",
    category: "lower",
    categoryLabel: "Lower body",
    workoutType: "Strength",
    equipment: "Barbell, dumbbells, or bands",
    icon: Dumbbell,
    focus: "Hamstrings, glutes, back line",
    goal: "Posterior chain",
    intensity: "Hard",
    minutes: 40,
    burn: "240-360 kcal",
    recoveryCost: "High",
    bestFor: ["Glutes", "Hamstrings", "Strength"],
    blocks: [
      { name: "Pattern", time: "7 min", detail: "Hip hinge drill, RDL ramp sets" },
      { name: "Main work", time: "26 min", detail: "RDL, hip thrust, hamstring curl, suitcase carry" },
      { name: "Regression", time: "as needed", detail: "Use a kickstand hinge or cable pull-through if back feels loaded" },
    ],
  },
  {
    id: "core-stability",
    title: "Core stability",
    category: "core",
    categoryLabel: "Core",
    workoutType: "Strength",
    equipment: "Mat, cable, or band",
    icon: Dumbbell,
    focus: "Bracing, anti-rotation, carries",
    goal: "Trunk control",
    intensity: "Light",
    minutes: 22,
    burn: "70-130 kcal",
    recoveryCost: "Low",
    bestFor: ["Core", "Back-friendly", "Short session"],
    blocks: [
      { name: "Brace", time: "4 min", detail: "Breathing, dead bug, plank setup" },
      { name: "Main work", time: "14 min", detail: "Pallof press, side plank, carry, bird dog" },
      { name: "Progression", time: "as ready", detail: "Increase lever length before adding load" },
    ],
  },
  {
    id: "zone-2",
    title: "Zone 2",
    category: "cardio",
    categoryLabel: "Cardio",
    workoutType: "Cardio",
    equipment: "Bike, treadmill, rower, or outdoors",
    icon: Bike,
    focus: "Aerobic base",
    goal: "Easy steady conditioning",
    intensity: "Easy",
    minutes: 35,
    burn: "180-330 kcal",
    recoveryCost: "Low",
    bestFor: ["Aerobic base", "Low impact", "Recovery-friendly"],
    blocks: [
      { name: "Ramp", time: "7 min", detail: "Ease into conversational effort" },
      { name: "Steady work", time: "24 min", detail: "Keep effort at 4-5/10; nasal breathing if possible" },
      { name: "Progression", time: "weekly", detail: "Add 5 minutes before increasing intensity" },
    ],
  },
  {
    id: "intervals",
    title: "Intervals",
    category: "cardio",
    categoryLabel: "Cardio",
    workoutType: "Conditioning",
    equipment: "Treadmill, bike, rower, or track",
    icon: Bike,
    focus: "Repeatable harder efforts",
    goal: "Conditioning",
    intensity: "Hard",
    minutes: 28,
    burn: "220-420 kcal",
    recoveryCost: "High",
    bestFor: ["Conditioning", "Speed", "Time-efficient"],
    blocks: [
      { name: "Warm-up", time: "8 min", detail: "Easy effort plus two short pickups" },
      { name: "Work", time: "15 min", detail: "Hard/easy repeats while keeping form controlled" },
      { name: "Contraindication", time: "check first", detail: "Skip when sleep, soreness, or injury risk is poor" },
    ],
  },
  {
    id: "mobility-flow",
    title: "Mobility flow",
    category: "mobility",
    categoryLabel: "Mobility",
    workoutType: "Mobility",
    equipment: "Mat",
    icon: Waves,
    focus: "Range of motion and breathing",
    goal: "Move better",
    intensity: "Light",
    minutes: 18,
    burn: "35-80 kcal",
    recoveryCost: "Very low",
    bestFor: ["Stiffness", "Recovery", "Warm-up"],
    blocks: [
      { name: "Downshift", time: "3 min", detail: "Slow breathing and spinal rocks" },
      { name: "Flow", time: "12 min", detail: "Hip, ankle, shoulder, and thoracic mobility" },
      { name: "Progression", time: "as ready", detail: "Own the range before adding load or speed" },
    ],
  },
  {
    id: "recovery",
    title: "Recovery",
    category: "cardio",
    categoryLabel: "Cardio",
    workoutType: "Recovery",
    equipment: "None",
    icon: Bike,
    focus: "Easy movement and digestion",
    goal: "Recover without fatigue",
    intensity: "Easy",
    minutes: 24,
    burn: "70-160 kcal",
    recoveryCost: "Very low",
    bestFor: ["Recovery", "Steps", "Stress downshift"],
    blocks: [
      { name: "Walk", time: "18 min", detail: "Easy pace, relaxed shoulders, no performance target" },
      { name: "Breathe", time: "4 min", detail: "Long exhales and gentle mobility" },
      { name: "Limitation note", time: "as needed", detail: "Keep it pain-free and shorten it when fatigue is high" },
    ],
  },
  {
    id: "full-body",
    title: "Full-body",
    category: "full",
    categoryLabel: "Full body",
    workoutType: "Strength",
    equipment: "Dumbbells, machines, or bodyweight",
    icon: Dumbbell,
    focus: "Push, pull, hinge, squat, carry",
    goal: "Balanced strength",
    intensity: "Moderate",
    minutes: 38,
    burn: "210-330 kcal",
    recoveryCost: "Moderate",
    bestFor: ["Balanced training", "Busy week", "General strength"],
    blocks: [
      { name: "Prepare", time: "6 min", detail: "Squat-to-stand, rows, hinges, easy carry" },
      { name: "Main work", time: "25 min", detail: "One push, one pull, one lower, one core movement" },
      { name: "Regression", time: "as needed", detail: "Use bodyweight and longer rests on low-energy days" },
    ],
  },
];

const variants = [
  { id: "base", label: "base", minutes: 0, intensity: "", focus: "" },
  { id: "beginner", label: "beginner", minutes: -8, intensity: "Easy", focus: "skill and confidence" },
  { id: "advanced", label: "advanced", minutes: 8, intensity: "Hard", focus: "progressive overload" },
  { id: "low-impact", label: "low-impact", minutes: -2, intensity: "Easy", focus: "joint-friendly work" },
  { id: "travel", label: "travel", minutes: -6, intensity: "Moderate", focus: "minimal equipment" },
  { id: "time-crunch", label: "time-crunch", minutes: -12, intensity: "Moderate", focus: "short session" },
  { id: "posture", label: "posture", minutes: -4, intensity: "Light", focus: "position and control" },
  { id: "metabolic", label: "metabolic", minutes: 4, intensity: "Hard", focus: "higher work density" },
  { id: "deload", label: "deload", minutes: -10, intensity: "Light", focus: "reduced recovery cost" },
];

const formats: Array<{
  id: WorkoutSetting;
  label: string;
  equipmentSuffix: string;
  minuteDelta: number;
  focus: string;
}> = [
  {
    id: "gym",
    label: "gym",
    equipmentSuffix: "",
    minuteDelta: 0,
    focus: "structured gym work",
  },
  {
    id: "home",
    label: "home",
    equipmentSuffix: "Bodyweight, bands, or dumbbells",
    minuteDelta: -3,
    focus: "home setup",
  },
  {
    id: "machine",
    label: "machine",
    equipmentSuffix: "Machines or cardio equipment",
    minuteDelta: 2,
    focus: "stable machine setup",
  },
  {
    id: "outdoor",
    label: "outdoor",
    equipmentSuffix: "Outdoors or minimal equipment",
    minuteDelta: 4,
    focus: "outdoor movement",
  },
];

type ExercisePlanKey = WorkoutCategory | "upper-push" | "upper-pull";

const exerciseBank: Record<ExercisePlanKey, string[]> = {
  upper: [
    "Incline press",
    "One-arm row",
    "Lat pulldown",
    "Face pull",
    "Lateral raise",
    "Half-kneeling press",
  ],
  "upper-push": [
    "Dumbbell press",
    "Incline press",
    "Half-kneeling press",
    "Lateral raise",
    "Push-up",
    "Triceps pressdown",
  ],
  "upper-pull": [
    "One-arm row",
    "Lat pulldown",
    "Cable row",
    "Face pull",
    "Band pull-apart",
    "Farmer carry",
  ],
  lower: [
    "Goblet squat",
    "Romanian deadlift",
    "Step-up",
    "Hip thrust",
    "Calf raise",
    "Lateral lunge",
  ],
  full: [
    "Dumbbell press",
    "Split squat",
    "Cable row",
    "Hinge drill",
    "Farmer carry",
    "Dead bug",
  ],
  core: [
    "Dead bug",
    "Pallof press",
    "Side plank",
    "Suitcase carry",
    "Bird dog",
    "Hollow hold",
  ],
  mobility: [
    "90/90 switch",
    "Thoracic reach",
    "Couch stretch",
    "Ankle rocks",
    "Scapular wall slide",
    "Breathing reset",
  ],
  cardio: [
    "Warm-up walk",
    "Steady effort",
    "Cadence pickup",
    "Recovery interval",
    "Tempo finish",
    "Cool-down walk",
  ],
};

function minutesFromDuration(duration: string) {
  const match = duration.match(/(\d+)/);
  return match ? Number(match[1]) : 30;
}

export function getWorkoutLengthBucket(workout: WorkoutLibraryItem): WorkoutLengthBucket {
  const minutes = minutesFromDuration(workout.duration);
  if (minutes < 20) return "under-20";
  if (minutes <= 35) return "20-35";
  if (minutes <= 50) return "35-50";
  return "50-plus";
}

/**
 * "upper" workouts split into push and pull days; picking exercises from one
 * mixed upper bank put pull moves in push sessions (and vice versa). Resolve
 * the bank from the workout's own copy so the plan matches what it promises.
 */
function resolveExercisePlanKey({
  category,
  title,
  focus,
  goal,
}: {
  category: WorkoutCategory;
  title: string;
  focus: string;
  goal: string;
}): ExercisePlanKey {
  if (category !== "upper") return category;
  const text = `${title} ${focus} ${goal}`.toLowerCase();
  if (/push|press|chest|triceps/.test(text)) return "upper-push";
  if (/pull|row|posture|back|rear delt|biceps/.test(text)) return "upper-pull";
  return "upper";
}

function buildExercisePlan({
  category,
  planKey,
  title,
  minutes,
  intensity,
}: {
  category: WorkoutCategory;
  planKey?: ExercisePlanKey;
  title: string;
  minutes: number;
  intensity: string;
}): WorkoutExercise[] {
  const names = exerciseBank[planKey ?? category];
  const count = category === "mobility" ? 5 : category === "cardio" ? 5 : minutes >= 40 ? 6 : 5;
  const sets = intensity === "Hard" ? 4 : intensity === "Light" || category === "mobility" ? 2 : 3;
  return names.slice(0, count).map((name, index) => {
    const isTimed = category === "cardio" || category === "mobility";
    return {
      id: `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${index + 1}`,
      name,
      target:
        category === "upper"
          ? "Chest, back, shoulders, arms"
          : category === "lower"
            ? "Glutes, hamstrings, quads, calves"
            : category === "core"
              ? "Core and trunk control"
              : category === "mobility"
                ? "Range of motion and breathing"
                : category === "cardio"
                  ? "Aerobic system"
                  : "Full-body movement",
      sets: isTimed ? 1 : sets,
      reps: isTimed ? "steady" : index === 0 ? "8-10" : index % 2 === 0 ? "10-12" : "12-15",
      time: isTimed ? `${Math.max(3, Math.round(minutes / count))} min` : "45-60 sec",
      rest: isTimed ? "as needed" : intensity === "Hard" ? "75-90 sec" : "45-60 sec",
      notes:
        index === 0
          ? "Start with a conservative effort and make the first set feel crisp."
          : "Keep form quiet; stop the set before technique falls apart.",
      graphicHint: `Simple form graphic: ${name.toLowerCase()} setup, movement path, and common correction.`,
    };
  });
}

export function getWorkoutExercisePlan(workout: WorkoutLibraryItem): WorkoutExercise[] {
  if (workout.exercisePlan?.length) return workout.exercisePlan;
  const minutes = minutesFromDuration(workout.duration);
  return buildExercisePlan({
    category: workout.category,
    planKey: resolveExercisePlanKey({
      category: workout.category,
      title: workout.title,
      focus: workout.focus,
      goal: workout.goal,
    }),
    title: workout.id,
    minutes,
    intensity: workout.intensity,
  });
}

function generatedWorkouts(): WorkoutLibraryItem[] {
  return workoutTemplates.flatMap((template) =>
    variants.flatMap((variant) =>
      formats.map((format) => {
      const title =
        variant.id === "base"
          ? `${template.title} ${format.label} builder`
          : variant.id === "posture"
            ? `${template.title} ${format.label} posture tune-up`
            : `${template.title} ${format.label} ${variant.label}`;
      const minutes = Math.max(12, template.minutes + variant.minutes + format.minuteDelta);
      const intensity = variant.intensity || template.intensity;
      const formatFocus = variant.focus || format.focus || template.focus;
      const planKey = resolveExercisePlanKey({
        category: template.category,
        title: template.title,
        focus: template.focus,
        goal: template.goal,
      });

      return {
      id: `generated-${template.id}-${variant.id}-${format.id}`,
      title,
      duration: `${minutes} min`,
      intensity,
      focus: formatFocus,
      category: template.category,
      categoryLabel: template.categoryLabel,
      workoutType: template.workoutType,
      equipment:
        format.equipmentSuffix ||
        (variant.id === "travel" || variant.id === "time-crunch"
          ? "Bodyweight or minimal equipment"
          : template.equipment),
      goal: template.goal,
      icon: template.icon,
      detail: `${template.focus} with ${formatFocus} emphasis.`,
      summary: `${template.title} session for ${variant.label} ${format.label} training days, including progressions, regressions, target muscles, and recovery-cost guidance.`,
      verdict: variant.id === "base" ? "Database option" : `${variant.label} option`,
      why: `Use this when the user's goal is ${template.goal.toLowerCase()} and today's context supports ${formatFocus.toLowerCase()}.`,
      fuel:
        template.intensity === "Hard" || intensity === "Hard"
          ? "Prefer a protein-forward meal plus carbs before or after this session."
          : "No special fuel needed beyond hydration and normal protein targets.",
      estimatedBurn: template.burn,
      recoveryCost: variant.id === "deload" ? "Low" : template.recoveryCost,
      bestFor: Array.from(new Set([...template.bestFor, variant.label, format.label])),
      blocks: template.blocks,
      targetMuscles: exerciseBank[planKey].slice(0, 4),
      tags: Array.from(new Set([template.category, template.workoutType, template.goal, variant.label, format.label, intensity])),
      exercisePlan: buildExercisePlan({
        category: template.category,
        planKey,
        title,
        minutes,
        intensity,
      }),
      family: TEMPLATE_FAMILY[template.id],
      setting: format.id,
      templateId: template.id,
      variantId: variant.id,
    };
    }),
    ),
  );
}

export const workouts: WorkoutLibraryItem[] = [...CURATED_WORKOUTS, ...generatedWorkouts()];

export const WORKOUT_COUNT = workouts.length;

export function workoutHref(id: string) {
  return `/app/workouts/${id}`;
}

export function getWorkoutById(id: string) {
  return workouts.find((workout) => workout.id === id);
}

export function getAdjacentWorkouts(id: string) {
  const index = workouts.findIndex((workout) => workout.id === id);
  if (index === -1) {
    return { previous: undefined, next: undefined };
  }

  return {
    previous: workouts[(index - 1 + workouts.length) % workouts.length],
    next: workouts[(index + 1) % workouts.length],
  };
}

export function getSimilarWorkouts(id: string, limit = 3) {
  const current = getWorkoutById(id);
  if (!current) {
    return [];
  }

  const currentMinutes = minutesFromDuration(current.duration);
  const currentMuscles = new Set((current.targetMuscles ?? []).map((item) => item.toLowerCase()));
  const currentTags = new Set([
    current.category,
    current.workoutType,
    current.intensity,
    current.recoveryCost,
    current.equipment,
    current.goal,
    ...(current.tags ?? []),
    ...current.bestFor,
  ].map((item) => item.toLowerCase()));

  return workouts
    .filter((workout) => workout.id !== id)
    .map((workout) => {
      const minutes = minutesFromDuration(workout.duration);
      const muscles = new Set((workout.targetMuscles ?? []).map((item) => item.toLowerCase()));
      const tags = [
        workout.category,
        workout.workoutType,
        workout.intensity,
        workout.recoveryCost,
        workout.equipment,
        workout.goal,
        ...(workout.tags ?? []),
        ...workout.bestFor,
      ].map((item) => item.toLowerCase());
      const tagOverlap = tags.filter((tag) => currentTags.has(tag)).length;
      const muscleOverlap = Array.from(muscles).filter((muscle) => currentMuscles.has(muscle)).length;
      const score =
        // Curated workouts outrank near-duplicate generated variants in
        // "Close matches" so suggestions read as picks, not database rows.
        (workout.id.startsWith("generated-") ? 0 : 12) +
        (workout.category === current.category ? 35 : 0) +
        (workout.workoutType === current.workoutType ? 24 : 0) +
        (workout.intensity === current.intensity ? 14 : 0) +
        (workout.recoveryCost === current.recoveryCost ? 10 : 0) +
        (Math.abs(minutes - currentMinutes) <= 8 ? 8 : 0) +
        muscleOverlap * 8 +
        tagOverlap * 2;
      return { workout, score };
    })
    .sort((a, b) => b.score - a.score || a.workout.title.localeCompare(b.workout.title))
    .slice(0, limit)
    .map(({ workout }) => workout);
}

/**
 * Strict resolution for Coach actions (start_workout, log_workout). A match
 * needs every word the user said: either all of them in the workout's title,
 * focus, goal or equipment, or exactly one of its exercises
 * ("split squat", "face pulls"). Version and setting words ("time-crunch",
 * "gym") never decide a match alone and nothing falls back to a partial
 * match and typos only count against titles, so "crunch", "tempo run" or
 * "stuff" resolve to nothing and the caller offers
 * `workoutCandidates` instead.
 */
export function resolveWorkout(ref: string): WorkoutLibraryItem | undefined {
  const trimmed = ref.trim();
  if (!trimmed) return undefined;
  const byId = getWorkoutById(trimmed);
  if (byId) return byId;
  return strictMatches(trimmed)[0];
}

/** Closest browse results to offer when `resolveWorkout` finds no confident match. */
export function workoutCandidates(ref: string, limit = 3): WorkoutLibraryItem[] {
  return searchWorkouts(ref, limit);
}

type StrictEntry = {
  workout: WorkoutLibraryItem;
  fields: Array<{ weight: number; words: string[]; core: boolean }>;
  phrases: string[][];
};

let strictIndex: { entries: StrictEntry[]; vocabulary: string[] } | null = null;

function buildStrictIndex() {
  const vocabulary = new Set<string>();
  const templateTitle = new Map(workoutTemplates.map((template) => [template.id, template.title]));
  const entries = workouts.map((workout) => {
    const base = words(workout.templateId ? (templateTitle.get(workout.templateId) ?? workout.title) : workout.title);
    const version = workout.templateId ? words(workout.title).filter((word) => !base.includes(word)) : [];
    const meta = words(
      [
        workout.focus,
        workout.goal,
        workout.categoryLabel,
        workout.workoutType,
        workout.equipment,
        FAMILY_LABEL[workout.family],
        ...(workout.targetMuscles ?? []),
        ...(workout.templateId ? [] : [...(workout.tags ?? []), ...workout.bestFor]),
      ].join(" "),
    ).filter((word) => !version.includes(word));
    const phrases = [
      ...getWorkoutExercisePlan(workout).map((exercise) => exercise.name),
      ...workout.blocks.flatMap((block) => block.detail.split(/,| and | or /)),
    ]
      .map(words)
      .filter((phrase) => phrase.length > 0);
    const fields = [
      { weight: 3, words: base, core: true },
      { weight: 2, words: meta, core: true },
      { weight: 1, words: version, core: false },
    ];
    for (const field of fields) for (const word of field.words) vocabulary.add(word);
    return { workout, fields, phrases };
  });
  return { entries, vocabulary: [...vocabulary] };
}

function phraseWordMatches(term: string, word: string) {
  return word.startsWith(term) || term === `${word}s` || term === `${word}es`;
}

function matchesExercise(terms: string[], phrases: string[][]) {
  return phrases.some(
    (phrase) => phrase.length === terms.length && terms.every((term, index) => phraseWordMatches(term, phrase[index])),
  );
}

function strictMatches(query: string): WorkoutLibraryItem[] {
  const terms = words(query);
  if (terms.length === 0) return [];
  strictIndex ??= buildStrictIndex();
  const { entries, vocabulary } = strictIndex;
  const termWords = terms.map((term) => {
    const allowTypo = !vocabulary.some((word) => word.startsWith(term));
    const qualities = new Map<string, number>();
    for (const word of vocabulary) {
      const quality = termQuality(term, word, allowTypo);
      if (quality) qualities.set(word, quality);
    }
    return qualities;
  });
  const phrase = terms.join(" ");
  const rows: Array<{ workout: WorkoutLibraryItem; score: number; order: number }> = [];
  entries.forEach(({ workout, fields, phrases }, order) => {
    let score = 0;
    let matched = 0;
    let core = false;
    for (const qualities of termWords) {
      let best = 0;
      let bestCore = false;
      for (const field of fields) {
        for (const word of field.words) {
          const raw = qualities.get(word) ?? 0;
          const quality = raw === 1 && field.weight < 3 ? 0 : raw * field.weight;
          if (quality > best || (quality === best && quality > 0 && field.core)) {
            best = quality;
            bestCore = field.core;
          }
        }
      }
      if (best > 0) matched += 1;
      score += best;
      core ||= bestCore;
    }
    const byFields = matched === terms.length && core;
    const byExercise = matchesExercise(terms, phrases);
    if (!byFields && !byExercise) return;
    if (byExercise) score += 4 * terms.length;
    const title = normalizeSearchText(workout.title);
    if (title === phrase) score += 40;
    else if (title.startsWith(phrase)) score += 20;
    rows.push({ workout, score, order });
  });
  return rows.sort((a, b) => b.score - a.score || a.order - b.order).map((row) => row.workout);
}

type SearchIndexEntry = { workout: WorkoutLibraryItem; fields: Array<{ weight: number; words: string[] }> };

let searchIndex: { entries: SearchIndexEntry[]; vocabulary: string[] } | null = null;

function words(text: string) {
  return normalizeSearchText(text).split(" ").filter(Boolean);
}

function buildSearchIndex() {
  const vocabulary = new Set<string>();
  const entries = workouts.map((workout) => {
    const fields = [
      { weight: 3, words: words(workout.title) },
      {
        weight: 2,
        words: words(
          [
            workout.focus,
            workout.goal,
            workout.category,
            workout.categoryLabel,
            workout.workoutType,
            workout.equipment,
            workout.intensity,
            FAMILY_LABEL[workout.family],
            SETTING_LABEL[workout.setting],
            ...(workout.tags ?? []),
            ...(workout.targetMuscles ?? []),
            ...workout.bestFor,
          ].join(" "),
        ),
      },
      {
        weight: 1,
        words: words(
          [
            ...workout.blocks.map((block) => `${block.name} ${block.detail}`),
            ...getWorkoutExercisePlan(workout).map((exercise) => `${exercise.name} ${exercise.target}`),
          ].join(" "),
        ),
      },
    ];
    for (const field of fields) for (const word of field.words) vocabulary.add(word);
    return { workout, fields };
  });
  return { entries, vocabulary: [...vocabulary] };
}

/** Optimal string alignment distance capped at `max`, so "rdie" is one edit from "ride". */
function editDistanceWithin(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const rows: number[][] = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
      }
    }
  }
  return rows[a.length][b.length];
}

/** 4 exact word, 3 word prefix, 1 typo (only when the term starts no word at all), 0 none. */
function termQuality(term: string, word: string, allowTypo: boolean) {
  if (word === term) return 4;
  if (word.startsWith(term)) return 3;
  if (!allowTypo || term.length < 4 || word.length < 3) return 0;
  if (editDistanceWithin(word, term, 1) <= 1) return 1;
  if (word.length > term.length && editDistanceWithin(word.slice(0, term.length), term, 1) <= 1) return 1;
  return 0;
}

/**
 * Word-aware workout search. A term matches the start of a word, never the
 * middle, so "run" finds running but not time-crunch (fault 13). A term that
 * starts no word anywhere in the library is treated as a typo and matched
 * within one edit ("uppper", "rdie"). Every term must match; when none does
 * for all of them, the closest workouts (half the terms) are returned.
 */
export function searchWorkouts(query: string, limit = workouts.length): WorkoutLibraryItem[] {
  const terms = words(query);
  if (terms.length === 0) return workouts.slice(0, limit);
  searchIndex ??= buildSearchIndex();
  const { entries, vocabulary } = searchIndex;
  const termWords = terms.map((term) => {
    const allowTypo = !vocabulary.some((word) => word.startsWith(term));
    const qualities = new Map<string, number>();
    for (const word of vocabulary) {
      const quality = termQuality(term, word, allowTypo);
      if (quality) qualities.set(word, quality);
    }
    return qualities;
  });
  const phrase = terms.join(" ");

  const scored = entries.map(({ workout, fields }, order) => {
    let matched = 0;
    let score = 0;
    for (const qualities of termWords) {
      let best = 0;
      if (qualities.size > 0) {
        for (const field of fields) {
          for (const word of field.words) {
            const quality = qualities.get(word);
            if (quality) best = Math.max(best, quality * field.weight);
          }
        }
      }
      if (best > 0) matched += 1;
      score += best;
    }
    const title = normalizeSearchText(workout.title);
    if (title === phrase) score += 40;
    else if (title.startsWith(phrase)) score += 20;
    return { workout, matched, score, order };
  });

  const rank = (rows: typeof scored) =>
    rows
      .sort((a, b) => b.score - a.score || a.order - b.order)
      .slice(0, limit)
      .map((row) => row.workout);
  const strict = scored.filter((row) => row.matched === terms.length);
  if (strict.length > 0) return rank(strict);
  const needed = Math.max(1, Math.ceil(terms.length / 2));
  return rank(scored.filter((row) => row.matched >= needed));
}

export type WorkoutPlanBlock = WorkoutBlock & { main: boolean };

/**
 * Blocks as the detail page shows them (WKT-11). For strength sessions the
 * longest block holds the moves, so its text is rebuilt from the plan and
 * can no longer name a move the plan does not have. Cardio and mobility
 * plans already walk the whole session, so their blocks stay as written.
 * `workout.blocks` itself is untouched; search and Coach matching read it.
 */
export function getWorkoutPlanBlocks(workout: WorkoutLibraryItem): WorkoutPlanBlock[] {
  if (workout.category === "cardio" || workout.category === "mobility") {
    return workout.blocks.map((block) => ({ ...block, main: false }));
  }
  const minutes = workout.blocks.map((block) => Number.parseInt(block.time, 10) || 0);
  const mainIndex = minutes.indexOf(Math.max(...minutes));
  const names = getWorkoutExercisePlan(workout).map((exercise, index) =>
    index === 0 ? exercise.name : exercise.name.toLowerCase(),
  );
  return workout.blocks.map((block, index) =>
    index === mainIndex ? { ...block, detail: names.join(", "), main: true } : { ...block, main: false },
  );
}

/** A move's own muscles from its diagram, so a press no longer says it works the back. */
export function exerciseMuscles(name: string) {
  const muscles = getExerciseDiagram(name).primaryMuscles;
  return muscles.map((muscle, index) => (index === 0 ? muscle : muscle.toLowerCase())).join(", ");
}

/**
 * Moves that can stand in for one in the plan: library moves whose first
 * muscle matches, minus anything already in the plan.
 */
export function swapOptions(name: string, exclude: readonly string[], limit = 4) {
  const muscles = getExerciseDiagram(name).primaryMuscles.map((muscle) => muscle.toLowerCase());
  const skip = new Set([name, ...exclude].map((item) => getExerciseDiagram(item).displayName.toLowerCase()));
  const pool = TOP_EXERCISE_DIAGRAM_NAMES.map((candidate) => ({ candidate, diagram: getExerciseDiagram(candidate) })).filter(
    ({ diagram }, index, all) =>
      !skip.has(diagram.displayName.toLowerCase()) &&
      all.findIndex((other) => other.diagram.displayName === diagram.displayName) === index,
  );
  const lead = pool.filter(({ diagram }) => diagram.primaryMuscles[0]?.toLowerCase() === muscles[0]);
  const shared = lead.length
    ? lead
    : pool.filter(({ diagram }) => diagram.primaryMuscles.some((muscle) => muscles.includes(muscle.toLowerCase())));
  return shared.slice(0, limit).map(({ candidate }) => candidate);
}

/** "Dumbbells, bench" becomes two kit items; "Dumbbells or machines" stays one choice. */
export function workoutKit(equipment: string) {
  return equipment
    .split(/,|\+| and /)
    .map((item) => item.trim())
    .filter((item) => item && !/^(none|bodyweight)$/i.test(item))
    .map((item) => item.charAt(0).toUpperCase() + item.slice(1));
}

/** Moves whose own kit mentions an item, so an unticked bench can point at the moves that need it. */
export function movesNeeding(kitItem: string, plan: readonly WorkoutExercise[]) {
  const stem = kitItem.toLowerCase().replace(/s$/, "").split(/\s+or\s+/)[0];
  return plan.filter((exercise) => (getExerciseDiagram(exercise.name).equipment ?? "").toLowerCase().includes(stem));
}
