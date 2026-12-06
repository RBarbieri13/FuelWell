import { describe, expect, it } from "vitest";
import { kgWeightLabel, loggedWeightLabel } from "@/components/coach/artifacts/weight-label";

describe("Coach card weights", () => {
  it("print a stored kg weight in the member's unit to one decimal", () => {
    expect(kgWeightLabel(81.65, "kg")).toBe("81.7 kg");
    expect(kgWeightLabel(81.65, "lb")).toBe("180.0 lb");
  });

  it("give back the lb figure the member logged, with no kg round trip", () => {
    expect(loggedWeightLabel({ value: 180, unit: "lb", displayValue: "180 lb" }, "lb")).toBe("180.0 lb");
  });

  it("give back the kg figure a metric member logged", () => {
    expect(loggedWeightLabel({ value: 179.9, unit: "lb", displayValue: "81.6 kg" }, "kg")).toBe("81.6 kg");
  });

  it("convert when the logged unit differs from the member's", () => {
    expect(loggedWeightLabel({ value: 180, unit: "lb", displayValue: "180 lb" }, "kg")).toBe("81.6 kg");
    expect(loggedWeightLabel({ value: 179.9, unit: "lb", displayValue: "81.6 kg" }, "lb")).toBe("179.9 lb");
  });
});
