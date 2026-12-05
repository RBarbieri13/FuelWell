export const SETUP_CHAPTERS = [
  { id: "about", label: "About you", steps: ["name", "birthday", "biology", "body", "activity"] },
  { id: "goal", label: "Goal", steps: ["goal", "pace", "style"] },
  { id: "food", label: "Food", steps: ["diet", "tastes", "food", "allergies"] },
  { id: "training", label: "Training", steps: ["workouts", "methods"] },
  { id: "coach", label: "Coach", steps: ["coach", "plan"] },
] as const;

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
