import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const features = readFileSync(join(process.cwd(), "src/app/(marketing)/features/page.tsx"), "utf8");
const section = features.slice(features.indexOf("Photo-Based Food Logging"), features.indexOf("AI Recipe Creation"));

describe("PRD-01.06 features page food logging claims", () => {
  it("has the photo logging section under test", () => {
    expect(section).toContain("Scan a barcode");
  });

  it("does not claim instant or automatic logging", () => {
    expect(section).not.toMatch(/instant|auto[- ]?(?:estimate|identif|log)|logs your macros/i);
  });

  it("says estimates are reviewed before logging", () => {
    expect(section).toMatch(/review before anything is logged/);
  });
});
