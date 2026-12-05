import { describe, expect, it } from "vitest";
import { resolvePlate } from "@/components/patterns/plate";
import { TASTE_PLATE_SUBJECTS } from "@/components/onboarding/taste-plates";

const STORED_TASTES = [
  "mediterranean", "italian", "mexican", "asian", "indian",
  "middle_eastern", "american_comfort", "high_protein_bowls", "fresh_light", "spicy",
];

describe("SHL-06 taste plates", () => {
  it("draws its own plate for every stored taste", () => {
    expect(Object.keys(TASTE_PLATE_SUBJECTS).sort()).toEqual([...STORED_TASTES].sort());
    for (const value of STORED_TASTES) {
      expect(resolvePlate("taste", TASTE_PLATE_SUBJECTS[value]), value).toMatchObject({ matched: true });
    }
    expect(new Set(Object.values(TASTE_PLATE_SUBJECTS)).size).toBe(STORED_TASTES.length);
  });
});
