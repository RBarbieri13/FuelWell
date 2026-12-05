import { describe, expect, it } from "vitest";
import { SETUP_CHAPTERS, chapterFill, chapterPosition } from "@/components/onboarding/setup-chapters";

const STEPS = [
  "welcome", "name", "birthday", "biology", "body", "activity", "goal", "pace", "style",
  "diet", "tastes", "food", "allergies", "workouts", "methods", "coach", "plan",
];

describe("SHL-04 setup chapters", () => {
  it("puts every question in exactly one of five chapters, in setup order", () => {
    expect(SETUP_CHAPTERS).toHaveLength(5);
    expect(SETUP_CHAPTERS.flatMap((chapter) => chapter.steps)).toEqual(STEPS.slice(1));
  });

  it("names the chapter and the question's place in it", () => {
    expect(chapterPosition("welcome")).toBeNull();
    expect(chapterPosition("activity")).toMatchObject({ chapterIndex: 0, position: 5, count: 5 });
    expect(chapterPosition("goal")).toMatchObject({ chapterIndex: 1, position: 1, count: 3 });
    expect(chapterPosition("plan")?.chapter.label).toBe("Coach");
  });

  it("fills a chapter bar as its questions are reached", () => {
    expect(chapterFill(STEPS, 0)).toEqual([0, 0, 0, 0, 0]);
    expect(chapterFill(STEPS, STEPS.indexOf("biology"))).toEqual([3 / 5, 0, 0, 0, 0]);
    expect(chapterFill(STEPS, STEPS.indexOf("pace"))).toEqual([1, 2 / 3, 0, 0, 0]);
    expect(chapterFill(STEPS, STEPS.length - 1)).toEqual([1, 1, 1, 1, 1]);
  });
});
