import { describe, expect, it } from "vitest";
import { SETUP_CHAPTERS, SETUP_STEP_IDS, chapterFill, chapterPosition, resumeStepId } from "@/components/onboarding/setup-chapters";

const STEPS = [
  "welcome", "name", "birthday", "biology", "body", "activity", "goal", "pace", "style", "flexibility",
  "diet", "tastes", "allergies", "budget", "workouts", "methods", "location",
  "check-ins", "coach", "plan",
];

describe("SHL-04 setup chapters", () => {
  it("puts every question in exactly one of five chapters, in setup order", () => {
    expect(SETUP_CHAPTERS).toHaveLength(5);
    expect(SETUP_CHAPTERS.flatMap((chapter) => chapter.steps)).toEqual(STEPS.slice(1));
    expect(SETUP_STEP_IDS).toEqual(STEPS);
  });

  it("names the chapter and the question's place in it", () => {
    expect(chapterPosition("welcome")).toBeNull();
    expect(chapterPosition("activity")).toMatchObject({ chapterIndex: 0, position: 5, count: 5 });
    expect(chapterPosition("goal")).toMatchObject({ chapterIndex: 1, position: 1, count: 4 });
    expect(chapterPosition("plan")?.chapter.label).toBe("Coach");
  });

  it("fills a chapter bar as its questions are reached", () => {
    expect(chapterFill(STEPS, 0)).toEqual([0, 0, 0, 0, 0]);
    expect(chapterFill(STEPS, STEPS.indexOf("biology"))).toEqual([3 / 5, 0, 0, 0, 0]);
    expect(chapterFill(STEPS, STEPS.indexOf("pace"))).toEqual([1, 2 / 4, 0, 0, 0]);
    expect(chapterFill(STEPS, STEPS.length - 1)).toEqual([1, 1, 1, 1, 1]);
  });

  it("resumes a draft on its named screen, and an older draft on the same question it left", () => {
    expect(resumeStepId({ step: 3, stepId: "budget" })).toBe("budget");
    const legacy = [
      "welcome", "name", "birthday", "biology", "body", "activity", "goal", "pace", "style",
      "diet", "tastes", "tastes", "allergies", "workouts", "methods", "location", "plan",
    ];
    legacy.forEach((id, index) => expect(resumeStepId({ step: index })).toBe(id));
    expect(resumeStepId({ step: 99 })).toBe("plan");
    expect(resumeStepId({ step: 2, stepId: "gone" })).toBe("birthday");
    expect(resumeStepId({ step: 2, stepId: "toString" })).toBe("birthday");
  });

  it("shows the Food chapter as four screens and resumes a folded screen on the one that now asks it", () => {
    expect(chapterPosition("tastes")).toMatchObject({ position: 2, count: 4 });
    expect(SETUP_STEP_IDS).toHaveLength(20);
    expect(resumeStepId({ step: 12, stepId: "food" })).toBe("tastes");
    expect(resumeStepId({ step: 13, stepId: "avoid" })).toBe("allergies");
    expect(resumeStepId({ step: 15, stepId: "cooking" })).toBe("budget");
  });
});
