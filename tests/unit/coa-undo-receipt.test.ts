import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describeUndo } from "@/components/coach/artifacts/undo-receipt";
import { ArtifactRenderer } from "@/components/coach/artifacts";

describe("COA-06/COA-10 receipts", () => {
  it("names what an Undo did from the recorded action label", () => {
    expect(describeUndo('Deleted workout "Upper push base"')).toEqual({ title: "Workout restored", detail: "Upper push base is back on today", struck: false });
    expect(describeUndo('Logged workout "Easy run"')).toMatchObject({ title: "Workout removed", detail: "Easy run", struck: true });
    expect(describeUndo("Logged Whey protein shake")).toMatchObject({ title: "Meal removed", detail: "Whey protein shake" });
    expect(describeUndo("Deleted Chicken quinoa bowl")).toMatchObject({ title: "Meal restored" });
    expect(describeUndo("Edited Chicken quinoa bowl")).toMatchObject({ title: "Edit undone" });
    expect(describeUndo('Added "2 Bananas" to grocery list')).toMatchObject({ title: "Grocery removed", detail: "2 Bananas" });
    expect(describeUndo("")).toMatchObject({ title: "Undone", detail: "last action" });
  });

  it("draws a removed workout as a receipt with a one-tap Undo, not an unsupported card", () => {
    const html = renderToStaticMarkup(createElement(ArtifactRenderer, {
      artifact: { id: "w", type: "workout_deleted", workoutId: "w1", name: "Upper push base" },
      onAction: () => {},
    }));
    expect(html).toContain("Workout removed");
    expect(html).toContain("Upper push base");
    expect(html).toContain('aria-label="Undo removing Upper push base"');
    expect(html).not.toContain("Unsupported card");
  });
});
