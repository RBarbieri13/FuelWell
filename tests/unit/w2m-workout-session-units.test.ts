import { describe, expect, it } from "vitest";
import { setWeightLabel } from "@/components/coach/artifacts/WorkoutSessionCard";

describe("Coach workout session set weights", () => {
  it("print in kg for a metric member", () => {
    expect(setWeightLabel(61.235, "kg")).toBe("61.2 kg");
  });
  it("print in lb for an imperial member", () => {
    expect(setWeightLabel(61.235, "lb")).toBe("135.0 lb");
  });
});
