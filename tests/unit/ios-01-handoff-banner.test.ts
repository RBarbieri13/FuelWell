import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const iosDir = join(process.cwd(), "ios");
const banner =
  "> **Status: native-only prototype or future work. Not part of the shipping iPhone app, which is a release-bound WKWebView. See [ios/README.md](README.md).**";
const reports = readdirSync(iosDir).filter((f) => /^HANDOFF-REPORT(-.+)?\.md$/.test(f));

describe("IOS-01 handoff report labels", () => {
  it("finds the handoff reports", () => {
    expect(reports.length).toBe(33);
  });

  it.each(reports)("%s starts with the status banner", (file) => {
    expect(readFileSync(join(iosDir, file), "utf8").startsWith(`${banner}\n`)).toBe(true);
  });

  it("ios/README.md separates shipping, native-only and future", () => {
    const readme = readFileSync(join(iosDir, "README.md"), "utf8");
    for (const heading of ["## What ships", "## Native-only prototype", "## Future"]) {
      expect(readme).toContain(heading);
    }
  });
});
