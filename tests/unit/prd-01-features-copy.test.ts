import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// The preview features page is public too (src/proxy.ts), so it carries the same claims.
const pages = ["src/app/(marketing)/features/page.tsx", "src/app/(marketing-preview)/v2/features/page.tsx"];

describe.each(pages)("PRD-01.06 food logging claims in %s", (page) => {
  const features = readFileSync(join(process.cwd(), page), "utf8");
  // The preview page puts a mockup component and an icon between the section and the next title.
  const section = features.slice(features.indexOf("\"Photo-Based Food Logging\""), features.indexOf("\"AI Recipe Creation\"")).replace(/^\s*(?:mockup|icon|span|label): .*$/gm, "");

  it("has the photo logging section under test", () => {
    expect(section).toContain("Take a photo");
  });

  it("makes no scan or barcode claim", () => {
    expect(section).not.toMatch(/scan|barcode/i);
  });

  it("does not claim the photo identifies every food", () => {
    expect(section).not.toMatch(/identif(?:y|ies) everything|every (?:food|item)/i);
  });

  it("does not claim instant or automatic logging", () => {
    expect(section).not.toMatch(/instant|auto[- ]?(?:estimate|identif|log)|logs your macros/i);
  });

  it("says estimates are reviewed before logging", () => {
    expect(section).toMatch(/review before anything is logged/);
  });

  // The photo only names foods; each starts from a database serving (photo-estimate.ts).
  it("does not tie portion size to the photo", () => {
    expect(section).not.toMatch(/portion (?:estimate|size|measurement)/i);
    for (const text of section.match(/"[^"]*"/g) ?? []) {
      expect(text).not.toMatch(/(?=.*\bphoto)(?=.*\bportion)/i);
    }
  });
});
