import { describe, expect, it } from "vitest";
import "@/lib/coach/tools";
import { listTools } from "@/lib/coach/registry";
import { COACH_TOOL_LABELS, coachToolLabel } from "@/lib/coach/tool-labels";

describe("COA-08 named steps", () => {
  it("has a plain label for every registered Coach tool", () => {
    const missing = listTools().map((tool) => tool.name).filter((name) => !COACH_TOOL_LABELS[name]);
    expect(missing).toEqual([]);
  });
  it("falls back to a neutral step for an unknown tool", () => {
    expect(coachToolLabel("something_new").doing).toBe("Working on it");
  });
});
