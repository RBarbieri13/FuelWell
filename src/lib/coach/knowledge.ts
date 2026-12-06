import { formatMealType, remaining, sumMealItems } from "@/lib/fuelwell-data";
import { RECIPES } from "@/lib/recipes-data";
import type { CoachDaySnapshot } from "@/lib/coach/types";

export type CoachKnowledgeBase = {
  userId: string;
  updatedAt: string;
  snapshotDate?: string;
  daySummaries?: { date: string; summary: string }[];
  profileFacts: string[];
  nutritionFacts: string[];
  workoutFacts: string[];
  preferenceFacts: string[];
  bodyFacts: string[];
  progressFacts: string[];
  inferredPatterns: string[];
  // Optional: absent on knowledge rows persisted before these domains existed.
  recipeFacts?: string[];
  groceryFacts?: string[];
};

export type CoachProfileKnowledgeInput = {
  display_name?: string | null;
  goal?: string | null;
  activity_level?: string | null;
  dietary_preference?: string | null;
  weight_kg?: number | null;
  height_cm?: number | null;
  allergies?: string[] | null;
  meals_per_day?: number | null;
  experience_level?: string | null;
  preferences_jsonb?: {
    units?: "metric" | "imperial";
    diets?: string[];
    likes?: string[];
    dislikes?: string[];
    onboarding?: Record<string, unknown>;
  } | null;
};

function unique(values: string[]): string[] {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
}

function list(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.length > 0) : [];
}

export function buildCoachKnowledgeFromProfile(
  userId: string,
  profile: CoachProfileKnowledgeInput,
): CoachKnowledgeBase {
  const preferences = profile.preferences_jsonb ?? {};
  const onboarding = preferences.onboarding ?? {};
  const allergies = list(profile.allergies);
  const diets = list(preferences.diets);
  const likes = list(preferences.likes);
  const dislikes = list(preferences.dislikes);
  const preferredWorkoutTypes = list(onboarding.preferredWorkoutTypes);

  return {
    userId,
    updatedAt: new Date().toISOString(),
    profileFacts: unique([
      profile.display_name ? `User name is ${profile.display_name}.` : "",
      profile.goal ? `Primary goal is ${profile.goal}.` : "",
      profile.activity_level ? `Activity level is ${profile.activity_level}.` : "",
      profile.dietary_preference ? `Dietary preference is ${profile.dietary_preference}.` : "",
      profile.weight_kg ? `Recorded weight is ${profile.weight_kg} kg.` : "",
      profile.height_cm ? `Recorded height is ${profile.height_cm} cm.` : "",
      preferences.units ? `Preferred units are ${preferences.units}.` : "",
    ]),
    nutritionFacts: unique([
      profile.meals_per_day ? `Preferred meal rhythm is ${profile.meals_per_day} meals per day.` : "",
      typeof onboarding.nutritionAggressiveness === "string"
        ? `Nutrition adjustment style is ${onboarding.nutritionAggressiveness}.`
        : "",
      typeof onboarding.dietFlexibility === "string" ? `Diet flexibility preference is ${onboarding.dietFlexibility}.` : "",
      typeof onboarding.groceryBudget === "string" ? `Grocery budget preference is ${onboarding.groceryBudget}.` : "",
      typeof onboarding.cookingHabits === "string" ? `Cooking habit preference is ${onboarding.cookingHabits}.` : "",
    ]),
    workoutFacts: unique([
      profile.experience_level ? `Training experience level is ${profile.experience_level}.` : "",
      typeof onboarding.workoutLocation === "string" ? `Workout location preference is ${onboarding.workoutLocation}.` : "",
      preferredWorkoutTypes.length ? `Preferred workout types: ${preferredWorkoutTypes.join(", ")}.` : "",
    ]),
    preferenceFacts: unique([
      allergies.length ? `Allergies: ${allergies.join(", ")}.` : "No allergies recorded.",
      diets.length ? `Diet filters: ${diets.join(", ")}.` : "",
      likes.length ? `Likes: ${likes.join(", ")}.` : "",
      dislikes.length ? `Dislikes: ${dislikes.join(", ")}.` : "",
      typeof onboarding.coachStyle === "string" ? `Coach style preference is ${onboarding.coachStyle}.` : "",
      typeof onboarding.checkInPreference === "string" ? `Check-in preference is ${onboarding.checkInPreference}.` : "",
    ]),
    bodyFacts: unique([
      profile.weight_kg ? `Profile weight is ${profile.weight_kg} kg.` : "",
      profile.height_cm ? `Profile height is ${profile.height_cm} cm.` : "",
    ]),
    progressFacts: unique([
      "Coach knowledge was bootstrapped from the user's profile and onboarding settings.",
    ]),
    recipeFacts: unique([
      likes.length ? `Liked foods and recipes: ${likes.join(", ")}.` : "",
      dislikes.length ? `Disliked foods and recipes: ${dislikes.join(", ")}.` : "",
    ]),
    groceryFacts: unique([
      typeof onboarding.groceryBudget === "string" ? `Grocery budget preference is ${onboarding.groceryBudget}.` : "",
    ]),
    inferredPatterns: [
      "Profile-derived coach knowledge should be refined from logged meals, workouts, body logs, app behavior, and explicit user corrections.",
    ],
  };
}

export function buildCoachKnowledgeBase(userId: string, snapshot: CoachDaySnapshot): CoachKnowledgeBase {
  const meals = snapshot.meals ?? [];
  const workouts = snapshot.workouts ?? [];
  const bodyLog = snapshot.bodyLog ?? [];
  const grocery = snapshot.grocery ?? [];
  const preferences = {
    ...snapshot.preferences,
    diets: snapshot.preferences?.diets ?? [],
    allergies: snapshot.preferences?.allergies ?? [],
    likes: snapshot.preferences?.likes ?? [],
    dislikes: snapshot.preferences?.dislikes ?? [],
  };
  const profile = snapshot.profile ?? {};
  const targets = snapshot.targets ?? { calories: 0, protein: 0, carbs: 0, fat: 0 };
  const totals = snapshot.totals ?? { calories: 0, protein: 0, carbs: 0, fat: 0 };

  const mealTotals = meals.map((meal) => {
    const totals = sumMealItems(meal.items);
    return `${formatMealType(meal.mealType)} "${meal.name}" logged ${totals.calories} kcal, ${totals.protein}g protein, ${totals.carbs}g carbs, ${totals.fat}g fat.`;
  });

  const workoutFacts = workouts.map((workout) =>
    `${workout.name} logged as ${workout.category} for ${workout.durationMin} min${workout.calories ? ` and ${workout.calories} active calories` : ""}.`
  );

  const latestBody = bodyLog.at(-1);
  const neededGrocery = grocery.filter((item) => !item.checked && !item.have);
  const likedRecipes = RECIPES.filter((recipe) => preferences.likes.includes(recipe.id));
  const dislikedRecipes = RECIPES.filter((recipe) => preferences.dislikes.includes(recipe.id));
  const remainingCalories = remaining(totals.calories, targets.calories);
  const remainingProtein = remaining(totals.protein, targets.protein);

  const proteinProgress = targets.protein
    ? Math.round((totals.protein / targets.protein) * 100)
    : 0;

  const onboarding = snapshot.onboardingProfile ? buildCoachKnowledgeFromProfile(userId, snapshot.onboardingProfile) : null;
  return {
    userId,
    snapshotDate: snapshot.date,
    daySummaries: [{
      date: snapshot.date,
      summary: `${meals.length} logged meals, ${totals.calories} kcal, ${totals.protein}g protein and ${workouts.length} workouts.`,
    }],
    updatedAt: new Date().toISOString(),
    profileFacts: unique([
      profile.displayName ? `User name is ${profile.displayName}.` : "",
      profile.goal ? `Primary goal is ${profile.goal}.` : "",
      profile.activityLevel ? `Activity level is ${profile.activityLevel}.` : "",
      profile.dietaryPreference ? `Dietary preference is ${profile.dietaryPreference}.` : "",
      profile.weightKg ? `Recorded weight is ${profile.weightKg} kg.` : "",
      profile.heightCm ? `Recorded height is ${profile.heightCm} cm.` : "",
      preferences.units ? `Preferred units are ${preferences.units}.` : "",
    ]),
    nutritionFacts: unique([
      ...(onboarding?.nutritionFacts ?? []),
      `Today totals are ${totals.calories}/${targets.calories} kcal, ${totals.protein}/${targets.protein}g protein, ${totals.carbs}/${targets.carbs}g carbs, ${totals.fat}/${targets.fat}g fat.`,
      `Today remaining is ${remainingCalories} kcal and ${remainingProtein}g protein.`,
      ...mealTotals,
    ]),
    workoutFacts: unique([...(onboarding?.workoutFacts ?? []), ...workoutFacts]),
    preferenceFacts: unique([
      ...(onboarding?.preferenceFacts.filter(fact => fact !== "No allergies recorded.") ?? []),
      preferences.allergies.length ? `Allergies: ${preferences.allergies.join(", ")}.` : "No allergies recorded.",
      preferences.diets.length ? `Diet filters: ${preferences.diets.join(", ")}.` : "",
      preferences.likes.length ? `Likes: ${preferences.likes.join(", ")}.` : "",
      preferences.dislikes.length ? `Dislikes: ${preferences.dislikes.join(", ")}.` : "",
    ]),
    bodyFacts: unique([
      latestBody?.weightKg ? `Latest body log weight is ${latestBody.weightKg} kg on ${latestBody.date}.` : "",
      latestBody?.mood ? `Latest body log mood is ${latestBody.mood}/5.` : "",
      latestBody?.waterMl ? `Latest body log water is ${latestBody.waterMl} ml.` : "",
    ]),
    progressFacts: unique([
      `${meals.length} meals, ${workouts.length} workouts, ${grocery.length} grocery items, and ${bodyLog.length} body log entries are visible in today's app state.`,
      `Protein progress is about ${proteinProgress}% of target.`,
      snapshot.goalPlan ? `Active goal plan is ${snapshot.goalPlan.primaryGoal} with ${snapshot.goalPlan.trainingPriority} priority.` : "",
      snapshot.integration ? `${snapshot.integration.sourceLabel} integration status is ${snapshot.integration.status}.` : "",
    ]),
    inferredPatterns: unique([
      meals.length === 0 ? "Nutrition context is sparse today; ask for or infer less." : "",
      proteinProgress < 50 ? "Protein is behind pace today." : "Protein is on track or ahead today.",
      workouts.length === 0 ? "No workout has been logged today." : "",
      preferences.allergies.length ? "Food recommendations must filter allergy conflicts first." : "",
    ]),
    recipeFacts: unique([
      likedRecipes.length ? `Liked recipes: ${likedRecipes.slice(0, 12).map((recipe) => recipe.title).join(", ")}.` : "",
      dislikedRecipes.length
        ? `Disliked recipes: ${dislikedRecipes.slice(0, 12).map((recipe) => recipe.title).join(", ")}.`
        : "",
      preferences.diets.length ? `Recipe suggestions must respect diet filters: ${preferences.diets.join(", ")}.` : "",
      preferences.allergies.length
        ? `Recipe suggestions must exclude allergens: ${preferences.allergies.join(", ")}.`
        : "",
    ]),
    groceryFacts: unique([
      ...(onboarding?.groceryFacts ?? []),
      `Grocery list has ${grocery.length} items; ${neededGrocery.length} still needed.`,
      neededGrocery.length
        ? `Needed grocery items: ${neededGrocery
            .slice(0, 12)
            .map((item) => (item.quantity ? `${item.name} (${item.quantity})` : item.name))
            .join(", ")}.`
        : "",
    ]),
  };
}

export function mergeCoachKnowledge(
  existing: CoachKnowledgeBase | null | undefined,
  next: CoachKnowledgeBase,
): CoachKnowledgeBase {
  if (!existing || existing.userId !== next.userId) return next;
  // Current facts always come from this read. Preserve only explicitly dated
  // aggregate observations from previous days, replacing a day if revisited.
  const summaries = new Map((existing.daySummaries ?? []).map(row => [row.date, row]));
  for (const row of next.daySummaries ?? []) summaries.set(row.date, row);
  return {
    ...next,
    daySummaries: [...summaries.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-30),
  };
}

export function retrieveCoachKnowledge(
  knowledge: CoachKnowledgeBase,
  userText: string,
): Pick<
  CoachKnowledgeBase,
  | "profileFacts"
  | "nutritionFacts"
  | "workoutFacts"
  | "preferenceFacts"
  | "bodyFacts"
  | "progressFacts"
  | "inferredPatterns"
> & { recipeFacts: string[]; groceryFacts: string[] } {
  const text = userText.toLowerCase();
  // "grocer" covers grocery/groceries; "shop" covers shop/shopping.
  const wantsNutrition =
    /meal|food|eat|calorie|protein|carb|fat|recipe|grocer|menu|restaurant|cook|dinner|shop|buy/.test(text);
  const wantsWorkout = /workout|exercise|run|walk|lift|training|fitness|move|cardio|strength/.test(text);
  const wantsBody = /weight|body|composition|goal|progress|scale|fat|muscle/.test(text);
  const recipeFacts = knowledge.recipeFacts ?? [];
  const groceryFacts = knowledge.groceryFacts ?? [];

  return {
    profileFacts: knowledge.profileFacts.slice(-10),
    nutritionFacts: wantsNutrition || !wantsWorkout ? knowledge.nutritionFacts.slice(-14) : knowledge.nutritionFacts.slice(-5),
    workoutFacts: wantsWorkout ? knowledge.workoutFacts.slice(-14) : knowledge.workoutFacts.slice(-5),
    preferenceFacts: knowledge.preferenceFacts.slice(-10),
    bodyFacts: wantsBody ? knowledge.bodyFacts.slice(-10) : knowledge.bodyFacts.slice(-4),
    progressFacts: [
      ...(knowledge.daySummaries ?? []).filter(day => day.date !== knowledge.snapshotDate)
        .slice(-7).map(day => `Recorded on ${day.date}: ${day.summary}`),
      ...knowledge.progressFacts.slice(-10),
    ],
    inferredPatterns: knowledge.inferredPatterns.slice(-10),
    recipeFacts: wantsNutrition ? recipeFacts.slice(-10) : recipeFacts.slice(-4),
    groceryFacts: wantsNutrition ? groceryFacts.slice(-10) : groceryFacts.slice(-4),
  };
}

export function formatKnowledgeForPrompt(
  knowledge: ReturnType<typeof retrieveCoachKnowledge>,
): string {
  const section = (label: string, rows: string[]) =>
    rows.length ? `${label}:\n${rows.map((row) => `- ${row}`).join("\n")}` : `${label}:\n- No durable facts yet.`;

  return [
    "Retrieved user-specific coach knowledge:",
    section("Confirmed profile facts", knowledge.profileFacts),
    section("Nutrition history and current state", knowledge.nutritionFacts),
    section("Recipe engagement", knowledge.recipeFacts),
    section("Grocery list state", knowledge.groceryFacts),
    section("Workout history and current state", knowledge.workoutFacts),
    section("Preferences and restrictions", knowledge.preferenceFacts),
    section("Body composition and body logs", knowledge.bodyFacts),
    section("Progress and adherence", knowledge.progressFacts),
    section("Inferred patterns to treat as uncertain", knowledge.inferredPatterns),
  ].join("\n");
}
