import { describe, expect, it } from "vitest";
import {
  BODY_START,
  formatHeight,
  formatWeight,
  heightCmFromInches,
  inchesFromCm,
  poundsFromKg,
  stepHeight,
  stepWeight,
  weightKgFromPounds,
} from "@/components/onboarding/body-units";

describe("SHL-05 body units", () => {
  it("every press moves the shown height, in both systems, both ways", () => {
    for (const units of ["metric", "imperial"] as const) {
      let inches: number = 70;
      for (let press = 0; press < 40; press += 1) {
        const before = formatHeight(inches, units);
        const up = stepHeight(inches, units, 1);
        expect(formatHeight(up, units), `${units} up from ${before}`).not.toBe(before);
        expect(formatHeight(stepHeight(up, units, -1), units)).toBe(before);
        inches = up;
      }
    }
  });

  it("every press moves the shown weight, in both systems, both ways", () => {
    for (const units of ["metric", "imperial"] as const) {
      let pounds: number = 150;
      for (let press = 0; press < 60; press += 1) {
        const before = formatWeight(pounds, units);
        const up = stepWeight(pounds, units, 1);
        expect(formatWeight(up, units), `${units} up from ${before}`).not.toBe(before);
        expect(formatWeight(stepWeight(up, units, -1), units)).toBe(before);
        pounds = up;
      }
    }
  });

  it("round trips what was typed without drift", () => {
    for (let cm = 120; cm <= 220; cm += 1) expect(heightCmFromInches(inchesFromCm(cm))).toBe(cm);
    for (let tenth = 300; tenth <= 2000; tenth += 1) {
      const kg = tenth / 10;
      expect(weightKgFromPounds(poundsFromKg(kg))).toBe(kg);
    }
  });

  it("starts an empty field from a sensible value instead of seeding one", () => {
    expect(formatHeight("", "metric")).toBe("");
    expect(heightCmFromInches(stepHeight("", "metric", 1))).toBe(BODY_START.heightCm);
    expect(stepHeight("", "imperial", -1)).toBe(BODY_START.heightIn);
    expect(weightKgFromPounds(stepWeight("", "metric", 1))).toBe(BODY_START.weightKg);
    expect(stepWeight("", "imperial", 1)).toBe(BODY_START.weightLb);
  });

  it("shows the other system the way people say it", () => {
    expect(formatHeight(71, "imperial")).toBe("5 ft 11 in");
    expect(formatHeight(inchesFromCm(180), "metric")).toBe("180 cm");
    expect(formatWeight(181, "imperial")).toBe("181 lb");
    expect(formatWeight(poundsFromKg(82.1), "imperial")).toBe("181 lb");
  });
});
