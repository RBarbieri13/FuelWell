import { describe, expect, it } from "vitest";
import "@/lib/coach/tools";
import { getTool } from "@/lib/coach/registry";
import type { ToolRunResult } from "@/lib/coach/types";
import { kgWeightLabel } from "@/components/coach/artifacts/weight-label";
import { makeCtx } from "./helpers";

describe("log_weight storage precision", () => {
  it.each([180, 154.4, 201.3, 99.9])("a weight logged as %s lb reads back as the same lb figure", async (lb) => {
    const result = (await getTool("log_weight")!.run({ weight: lb, unit: "lb" }, makeCtx().ctx)) as ToolRunResult;
    const mutation = result.mutations?.[0];
    if (mutation?.kind !== "add_body_log") throw new Error("log_weight did not add a body log entry");
    expect(kgWeightLabel(mutation.entry.weightKg!, "lb")).toBe(`${lb.toFixed(1)} lb`);
  });
});
