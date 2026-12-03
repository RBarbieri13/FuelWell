import { describe, expect, it } from "vitest";
import { previewSnapshotSchema } from "@/lib/coach/preview-snapshot";
import { makeSnapshot } from "./helpers";

describe("preview Coach day records", () => {
  it("validates item structure, totals and maximum list sizes", () => {
    const snapshot = makeSnapshot();
    expect(previewSnapshotSchema.safeParse(snapshot).success).toBe(true);
    for (const change of [{ meals: [{}] }, { totals: { ...snapshot.totals, fat: 910 } },
      { grocery: Array(501).fill(snapshot.grocery[0]) }, { date: "2026-02-31" }]) {
      expect(previewSnapshotSchema.safeParse({ ...snapshot, ...change }).success).toBe(false);
    }
  });
  it("computes guidance from validated meals, ignoring browser supplied derived facts", () => {
    const snapshot = makeSnapshot();
    const result = previewSnapshotSchema.parse({ ...snapshot, goalContext: { guidance: "stale guidance" }, onboardingProfile: {} });
    expect(result.goalContext.mealCount).toBe(snapshot.meals.length);
    expect(result).not.toHaveProperty("onboardingProfile");
  });
});
