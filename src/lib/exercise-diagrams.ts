export type ExerciseDiagram = {
  name: string;
  displayName: string;
  imageUrl?: string;
  sourceLabel: string;
  sourceUrl?: string;
  equipment?: string;
  primaryMuscles: string[];
  cues: string[];
  fallbackLabel: string;
};

const FREE_EXERCISE_DB_RAW =
  "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises";

export const TOP_EXERCISE_DIAGRAM_NAMES = [
  "Dumbbell press",
  "Dumbbell bench press",
  "Barbell bench press",
  "Incline press",
  "Push-up",
  "Landmine press",
  "Overhead press",
  "Dumbbell shoulder press",
  "Arnold press",
  "Lateral raise",
  "Front raise",
  "Cable fly",
  "Triceps pressdown",
  "Dips",
  "Lat pulldown",
  "Pull-up",
  "Chin-up",
  "Cable row",
  "Seated cable row",
  "One-arm row",
  "Dumbbell row",
  "Barbell row",
  "Face pull",
  "Rear delt fly",
  "Biceps curl",
  "Hammer curl",
  "Goblet squat",
  "Back squat",
  "Front squat",
  "Box squat",
  "Split squat",
  "Bulgarian split squat",
  "Step-up",
  "Step-down",
  "Reverse lunge",
  "Lateral lunge",
  "Leg press",
  "Leg extension",
  "Calf raise",
  "Romanian deadlift",
  "Deadlift",
  "Hip thrust",
  "Glute bridge",
  "Hamstring curl",
  "Cable pull-through",
  "Kettlebell swing",
  "Hinge drill",
  "Farmer carry",
  "Suitcase carry",
  "Dead bug",
  "Bird dog",
  "Pallof press",
  "Plank",
  "Side plank",
  "Hollow hold",
  "Mountain climber",
  "Cable crunch",
  "Hanging leg raise",
  "Russian twist",
  "Bear crawl",
  "90/90 switch",
  "Thoracic reach",
  "Couch stretch",
  "Ankle rocks",
  "Scapular wall slide",
  "Wall slide",
  "Child's pose",
  "Hip airplane",
  "Banded walk",
  "Glute med walk",
  "Warm-up walk",
  "Incline walk",
  "Steady effort",
  "Cadence pickup",
  "Recovery interval",
  "Tempo finish",
  "Cool-down walk",
  "Rowing machine intervals",
  "Jump rope",
  "Burpee",
  "Dumbbell thruster",
  "Bodyweight squat",
  "Air squat",
  "Walking lunge",
  "Bench step-up",
  "Cable rotation",
  "Medicine ball slam",
  "Battle ropes",
  "Elliptical",
  "Stationary bike",
  "Zone 2 ride",
  "Swimming laps",
  "Yoga flow",
  "Pilates bridge",
  "Mobility flow",
  "Breathing reset",
  "Hamstring floss",
  "Hip flexor stretch",
  "Tibialis raise",
  "Deep squat breathing",
  "Suitcase march",
  "Inchworm",
  "Squat-to-stand",
  "Band pull-apart",
  "Dead hang",
  "Crocodile breathing",
] as const;

// Each slug was checked by eye against the exercise it names (FND ledger,
// item 5). Frame 1 is used where frame 0 is a neutral start pose that does
// not show the movement. Leave a name out rather than map it to a near miss.
const IMAGE_ALIASES: Record<string, { slug: string; displayName: string; equipment?: string; muscles: string[] }> = {
  "dumbbell bench press": {
    slug: "Dumbbell_Bench_Press/0.jpg",
    displayName: "Dumbbell bench press",
    equipment: "Dumbbells, bench",
    muscles: ["Chest", "Shoulders", "Triceps"],
  },
  "barbell bench press": {
    slug: "Barbell_Bench_Press_-_Medium_Grip/0.jpg",
    displayName: "Barbell bench press",
    equipment: "Barbell, bench",
    muscles: ["Chest", "Shoulders", "Triceps"],
  },
  "incline press": {
    slug: "Incline_Dumbbell_Press/0.jpg",
    displayName: "Incline dumbbell press",
    equipment: "Dumbbells, incline bench",
    muscles: ["Upper chest", "Shoulders", "Triceps"],
  },
  "push-up": {
    slug: "Pushups/0.jpg",
    displayName: "Push-up",
    equipment: "Bodyweight",
    muscles: ["Chest", "Shoulders", "Triceps", "Core"],
  },
  "overhead press": {
    slug: "Standing_Military_Press/0.jpg",
    displayName: "Overhead press",
    equipment: "Barbell",
    muscles: ["Shoulders", "Triceps", "Upper back"],
  },
  "arnold press": {
    slug: "Arnold_Dumbbell_Press/0.jpg",
    displayName: "Arnold press",
    equipment: "Dumbbells",
    muscles: ["Shoulders", "Triceps"],
  },
  "lateral raise": {
    slug: "Side_Lateral_Raise/1.jpg",
    displayName: "Lateral raise",
    equipment: "Dumbbells",
    muscles: ["Shoulders"],
  },
  "front raise": {
    slug: "Front_Dumbbell_Raise/1.jpg",
    displayName: "Front raise",
    equipment: "Dumbbells",
    muscles: ["Shoulders"],
  },
  "cable fly": {
    slug: "Cable_Crossover/1.jpg",
    displayName: "Cable fly",
    equipment: "Cable",
    muscles: ["Chest", "Shoulders"],
  },
  "triceps pressdown": {
    slug: "Triceps_Pushdown/1.jpg",
    displayName: "Triceps pressdown",
    equipment: "Cable",
    muscles: ["Triceps"],
  },
  "lat pulldown": {
    slug: "Close-Grip_Front_Lat_Pulldown/0.jpg",
    displayName: "Lat pulldown",
    equipment: "Cable machine",
    muscles: ["Lats", "Upper back", "Biceps"],
  },
  "pull-up": {
    slug: "Pullups/0.jpg",
    displayName: "Pull-up",
    equipment: "Pull-up bar",
    muscles: ["Lats", "Upper back", "Biceps"],
  },
  "chin-up": {
    slug: "Chin-Up/0.jpg",
    displayName: "Chin-up",
    equipment: "Pull-up bar",
    muscles: ["Lats", "Biceps", "Upper back"],
  },
  "seated cable row": {
    slug: "Seated_Cable_Rows/0.jpg",
    displayName: "Seated cable row",
    equipment: "Cable",
    muscles: ["Lats", "Upper back", "Biceps"],
  },
  "one-arm row": {
    slug: "One-Arm_Dumbbell_Row/0.jpg",
    displayName: "One-arm dumbbell row",
    equipment: "Dumbbell, bench",
    muscles: ["Lats", "Upper back", "Biceps"],
  },
  "barbell row": {
    slug: "Bent_Over_Barbell_Row/0.jpg",
    displayName: "Barbell row",
    equipment: "Barbell",
    muscles: ["Lats", "Upper back", "Biceps"],
  },
  "face pull": {
    slug: "Face_Pull/0.jpg",
    displayName: "Face pull",
    equipment: "Cable or band",
    muscles: ["Rear delts", "Upper back", "Rotator cuff"],
  },
  "biceps curl": {
    slug: "Dumbbell_Bicep_Curl/1.jpg",
    displayName: "Biceps curl",
    equipment: "Dumbbells",
    muscles: ["Biceps", "Forearms"],
  },
  "hammer curl": {
    slug: "Hammer_Curls/1.jpg",
    displayName: "Hammer curl",
    equipment: "Dumbbells",
    muscles: ["Biceps", "Forearms"],
  },
  "goblet squat": {
    slug: "Goblet_Squat/0.jpg",
    displayName: "Goblet squat",
    equipment: "Dumbbell or kettlebell",
    muscles: ["Quads", "Glutes", "Core"],
  },
  "back squat": {
    slug: "Barbell_Squat/0.jpg",
    displayName: "Back squat",
    equipment: "Barbell, rack",
    muscles: ["Quads", "Glutes", "Core"],
  },
  "front squat": {
    slug: "Front_Barbell_Squat/0.jpg",
    displayName: "Front squat",
    equipment: "Barbell, rack",
    muscles: ["Quads", "Glutes", "Core"],
  },
  "box squat": {
    slug: "Box_Squat/1.jpg",
    displayName: "Box squat",
    equipment: "Barbell, box",
    muscles: ["Quads", "Glutes", "Hamstrings"],
  },
  "bodyweight squat": {
    slug: "Bodyweight_Squat/1.jpg",
    displayName: "Bodyweight squat",
    equipment: "Bodyweight",
    muscles: ["Quads", "Glutes"],
  },
  "split squat": {
    slug: "Split_Squat_with_Dumbbells/1.jpg",
    displayName: "Split squat",
    equipment: "Dumbbells",
    muscles: ["Quads", "Glutes", "Adductors"],
  },
  "step-up": {
    slug: "Dumbbell_Step_Ups/1.jpg",
    displayName: "Step-up",
    equipment: "Dumbbells, box or bench",
    muscles: ["Quads", "Glutes"],
  },
  "reverse lunge": {
    slug: "Dumbbell_Rear_Lunge/1.jpg",
    displayName: "Reverse lunge",
    equipment: "Dumbbells",
    muscles: ["Quads", "Glutes", "Hamstrings"],
  },
  "leg press": {
    slug: "Leg_Press/0.jpg",
    displayName: "Leg press",
    equipment: "Leg press machine",
    muscles: ["Quads", "Glutes"],
  },
  "leg extension": {
    slug: "Leg_Extensions/0.jpg",
    displayName: "Leg extension",
    equipment: "Machine",
    muscles: ["Quads"],
  },
  "romanian deadlift": {
    slug: "Romanian_Deadlift/0.jpg",
    displayName: "Romanian deadlift",
    equipment: "Barbell or dumbbells",
    muscles: ["Hamstrings", "Glutes", "Back line"],
  },
  "deadlift": {
    slug: "Barbell_Deadlift/0.jpg",
    displayName: "Deadlift",
    equipment: "Barbell",
    muscles: ["Hamstrings", "Glutes", "Back line"],
  },
  "hip thrust": {
    slug: "Barbell_Hip_Thrust/0.jpg",
    displayName: "Hip thrust",
    equipment: "Barbell, bench",
    muscles: ["Glutes", "Hamstrings"],
  },
  "glute bridge": {
    slug: "Butt_Lift_Bridge/0.jpg",
    displayName: "Glute bridge",
    equipment: "Mat",
    muscles: ["Glutes", "Hamstrings"],
  },
  "hamstring curl": {
    slug: "Lying_Leg_Curls/0.jpg",
    displayName: "Hamstring curl",
    equipment: "Machine",
    muscles: ["Hamstrings"],
  },
  "kettlebell swing": {
    slug: "One-Arm_Kettlebell_Swings/1.jpg",
    displayName: "Kettlebell swing",
    equipment: "Kettlebell",
    muscles: ["Glutes", "Hamstrings", "Core"],
  },
  "farmer carry": {
    slug: "Farmers_Walk/0.jpg",
    displayName: "Farmer carry",
    equipment: "Heavy dumbbells or handles",
    muscles: ["Grip", "Core", "Upper back"],
  },
  "dead bug": {
    slug: "Dead_Bug/0.jpg",
    displayName: "Dead bug",
    equipment: "Mat",
    muscles: ["Core", "Hip flexors", "Trunk control"],
  },
  "pallof press": {
    slug: "Pallof_Press/0.jpg",
    displayName: "Pallof press",
    equipment: "Cable or band",
    muscles: ["Obliques", "Core", "Glutes"],
  },
  "plank": {
    slug: "Plank/1.jpg",
    displayName: "Plank",
    equipment: "Bodyweight",
    muscles: ["Core", "Shoulders", "Glutes"],
  },
  "side plank": {
    slug: "Side_Bridge/0.jpg",
    displayName: "Side plank",
    equipment: "Mat",
    muscles: ["Obliques", "Shoulders", "Glutes"],
  },
  "mountain climber": {
    slug: "Mountain_Climbers/0.jpg",
    displayName: "Mountain climber",
    equipment: "Bodyweight",
    muscles: ["Core", "Hip flexors", "Shoulders"],
  },
  "cable crunch": {
    slug: "Cable_Crunch/0.jpg",
    displayName: "Cable crunch",
    equipment: "Cable",
    muscles: ["Core"],
  },
  "hanging leg raise": {
    slug: "Hanging_Leg_Raise/1.jpg",
    displayName: "Hanging leg raise",
    equipment: "Pull-up bar",
    muscles: ["Core", "Hip flexors"],
  },
  "russian twist": {
    slug: "Russian_Twist/0.jpg",
    displayName: "Russian twist",
    equipment: "Mat",
    muscles: ["Obliques", "Core"],
  },
  "inchworm": {
    slug: "Inchworm/0.jpg",
    displayName: "Inchworm",
    equipment: "Bodyweight",
    muscles: ["Hamstrings", "Shoulders", "Core"],
  },
  "jump rope": {
    slug: "Rope_Jumping/1.jpg",
    displayName: "Jump rope",
    equipment: "Rope",
    muscles: ["Calves", "Aerobic system"],
  },
};

/** Other spellings of a mapped name, already normalized. */
const NAME_ALIASES: Record<string, string> = {
  "dumbbell press": "dumbbell bench press",
  "push up": "push-up",
  "pushup": "push-up",
  "pull up": "pull-up",
  "chin up": "chin-up",
  "cable row": "seated cable row",
  "one arm row": "one-arm row",
  "dumbbell row": "one-arm row",
  "step up": "step-up",
  "bench step up": "step-up",
  "air squat": "bodyweight squat",
  "bicep curl": "biceps curl",
  "triceps pushdown": "triceps pressdown",
  "farmers carry": "farmer carry",
  "farmer s carry": "farmer carry",
};

const MUSCLE_HINTS: Array<{ pattern: RegExp; muscles: string[]; equipment?: string }> = [
  // Pressed overhead from one knee, so the trunk braces instead of a bench.
  { pattern: /half-kneeling press/i, muscles: ["Shoulders", "Core"] },
  { pattern: /press|push|dip|fly/i, muscles: ["Chest", "Shoulders", "Triceps"] },
  { pattern: /row|pull|pulldown|curl|hang/i, muscles: ["Back", "Lats", "Biceps"] },
  { pattern: /squat|lunge|step|calf|leg/i, muscles: ["Quads", "Glutes", "Calves"] },
  { pattern: /deadlift|hinge|thrust|bridge|hamstring|swing/i, muscles: ["Hamstrings", "Glutes", "Back line"] },
  { pattern: /plank|bug|bird|pallof|core|crunch|twist|hollow/i, muscles: ["Core", "Trunk control"] },
  { pattern: /walk|ride|bike|row|rope|interval|tempo|swim/i, muscles: ["Aerobic system", "Legs", "Heart"] },
  { pattern: /stretch|mobility|90\/90|reach|ankle|wall|breathing|pose/i, muscles: ["Mobility", "Breathing", "Range of motion"] },
];

function normalize(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9/]+/g, " ").trim();
}

const PHOTO_INDEX = new Map(
  Object.entries(IMAGE_ALIASES).map(([key, value]) => [normalize(key), value]),
);

// Exact names only. Substring matching put "Bulgarian split squat" on a side
// split squat and any "...press" on the bench photo.
function findPhotoAlias(name: string) {
  const normalized = normalize(name);
  return PHOTO_INDEX.get(normalized) ?? PHOTO_INDEX.get(normalize(NAME_ALIASES[normalized] ?? ""));
}

/** Every exercise name that has a checked photo, for audits and tests. */
export const PHOTO_EXERCISE_NAMES = Object.keys(IMAGE_ALIASES);

export function exercisePhotoUrl(name: string) {
  const alias = findPhotoAlias(name);
  return alias ? `${FREE_EXERCISE_DB_RAW}/${alias.slug}` : undefined;
}

function inferMuscles(name: string) {
  return MUSCLE_HINTS.find((hint) => hint.pattern.test(name))?.muscles ?? ["Full body", "Control", "Technique"];
}

export function getExerciseDiagram(name: string): ExerciseDiagram {
  const alias = findPhotoAlias(name);

  if (alias) {
    return {
      name,
      displayName: alias.displayName,
      imageUrl: `${FREE_EXERCISE_DB_RAW}/${alias.slug}`,
      sourceLabel: "Free Exercise DB",
      sourceUrl: "https://github.com/yuhonas/free-exercise-db",
      equipment: alias.equipment,
      primaryMuscles: alias.muscles,
      cues: [
        "Set up slowly before the first rep.",
        "Keep the movement path controlled.",
        "Stop the set before form breaks down.",
      ],
      fallbackLabel: `${alias.displayName} setup, movement path, and finish position.`,
    };
  }

  return {
    name,
    displayName: name,
    sourceLabel: "FuelWell exercise library",
    equipment: "As programmed",
    primaryMuscles: inferMuscles(name),
    cues: [
      "Start with a conservative effort.",
      "Move through the range you can control.",
      "Use the notes field if you substitute equipment.",
    ],
    fallbackLabel: `${name} form guide: setup, controlled movement path, and common correction.`,
  };
}
