export const SETUP_CHAPTERS = [
  { id: "about", label: "About you", steps: ["name", "birthday", "biology", "body", "activity"] },
  { id: "goal", label: "Goal", steps: ["goal", "pace", "style", "flexibility"] },
  { id: "food", label: "Food", steps: ["diet", "tastes", "allergies", "budget"] },
  { id: "training", label: "Training", steps: ["workouts", "methods", "location"] },
  { id: "coach", label: "Coach", steps: ["check-ins", "coach", "plan"] },
] as const;

/** Every setup screen in order: the welcome, then each chapter's questions. */
export const SETUP_STEP_IDS = ["welcome", ...SETUP_CHAPTERS.flatMap((chapter) => chapter.steps)] as string[];

// Drafts saved before each screen asked one question hold only an index into
// this order. "coach" then held location, check-ins and coach style, so it
// resumes on the first of those.
const LEGACY_SETUP_STEPS = [
  "welcome", "name", "birthday", "biology", "body", "activity", "goal", "pace", "style",
  "diet", "tastes", "food", "allergies", "workouts", "methods", "location", "plan",
];

// Screens that were folded into a grouped screen (decision B) resume on the
// screen that now asks their question.
const RETIRED_SETUP_STEPS: Record<string, string> = { food: "tastes", avoid: "allergies", cooking: "budget" };

/** The screen a saved draft resumes on: its `stepId`, else its legacy index. */
export function resumeStepId(saved: { step: number; stepId?: unknown }) {
  if (typeof saved.stepId === "string") {
    if (SETUP_STEP_IDS.includes(saved.stepId)) return saved.stepId;
    if (Object.hasOwn(RETIRED_SETUP_STEPS, saved.stepId)) return RETIRED_SETUP_STEPS[saved.stepId];
  }
  const index = Math.min(Math.max(Math.trunc(saved.step), 0), LEGACY_SETUP_STEPS.length - 1);
  const legacy = LEGACY_SETUP_STEPS[index];
  return Object.hasOwn(RETIRED_SETUP_STEPS, legacy) ? RETIRED_SETUP_STEPS[legacy] : legacy;
}

export type SetupChapter = (typeof SETUP_CHAPTERS)[number];

/**
 * Where a setup step sits in its chapter. The welcome screen belongs to no
 * chapter, so it returns null.
 */
export function chapterPosition(stepId: string) {
  for (let index = 0; index < SETUP_CHAPTERS.length; index += 1) {
    const chapter = SETUP_CHAPTERS[index];
    const position = (chapter.steps as readonly string[]).indexOf(stepId);
    if (position >= 0) {
      return { chapter, chapterIndex: index, position: position + 1, count: chapter.steps.length };
    }
  }
  return null;
}

/**
 * How full each chapter bar is, from 0 to 1: a step counts once it is the
 * current one, so the bar moves on the first question of a chapter.
 */
export function chapterFill(stepIds: readonly string[], currentStep: number) {
  return SETUP_CHAPTERS.map((chapter) => {
    const reached = chapter.steps.filter((id) => {
      const index = stepIds.indexOf(id);
      return index >= 0 && index <= currentStep;
    }).length;
    return reached / chapter.steps.length;
  });
}
