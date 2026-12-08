import { describe, expect, it } from "vitest";
import { latestUndoableArtifactId } from "@/lib/coach/card-undo";
import type { ArtifactSpec } from "@/lib/coach/types";

const logged = (id: string, extra: Record<string, unknown> = {}): ArtifactSpec => ({ id, type: "meal_logged", meal: { id: `m-${id}` }, undoable: true, ...extra });
const deleted = (id: string): ArtifactSpec => ({ id, type: "meal_deleted", mealId: `m-${id}`, name: "Lunch" });

describe("COA-06 which card offers Undo", () => {
  it("is only the newest undoable card", () => {
    const items = [{ artifacts: [logged("a")] }, { artifacts: [logged("b"), { id: "x", type: "recipe_list" }] }];
    expect(latestUndoableArtifactId(items, false)).toBe("b");
  });

  it("is none once that card was undone or any undo ran after it", () => {
    expect(latestUndoableArtifactId([{ artifacts: [logged("a"), logged("b", { undone: true })] }], false)).toBeNull();
    expect(latestUndoableArtifactId([{ artifacts: [logged("a")] }, { artifacts: [{ id: "u", type: "undo_confirm", label: "x" }] }], false)).toBeNull();
  });

  it("is none for a sample delete, which the sample store cannot put back", () => {
    expect(latestUndoableArtifactId([{ artifacts: [deleted("d")] }], true)).toBeNull();
    expect(latestUndoableArtifactId([{ artifacts: [deleted("d")] }], false)).toBe("d");
  });
});
