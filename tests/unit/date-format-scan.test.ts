import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

// Every member-facing date and time goes through src/lib/calendar-day.ts, so the
// app reads "Sat, Dec 5" and "6:37 AM" everywhere. A new formatter anywhere else fails here.
const ROOT = join(__dirname, "..", "..");
const SRC = join(ROOT, "src");
const HELPER = "src/lib/calendar-day.ts";

const PATTERNS: Record<string, RegExp> = {
  toLocaleDateString: /\btoLocaleDateString\s*\(/,
  toLocaleTimeString: /\btoLocaleTimeString\s*\(/,
  "Intl.DateTimeFormat": /\bIntl\s*\.\s*DateTimeFormat\b/,
  "toLocaleString with date options": /\btoLocaleString\s*\([^)]*\b(?:month|hour|minute|weekday|year|dateStyle|timeStyle)\b/,
  "month name list": /["'](?:Jan|January)["']\s*,\s*["'](?:Feb|February)["']/,
  "weekday name list": /["'](?:Sun|Sunday|Mon|Monday)["']\s*,\s*["'](?:Mon|Monday|Tue|Tuesday)["']/,
};

const ALLOWED: Array<{ file: string; pattern: keyof typeof PATTERNS; reason: string }> = [
  {
    file: "src/lib/server-calendar-day.ts",
    pattern: "Intl.DateTimeFormat",
    reason: "validates a time zone name from a cookie; nothing is displayed",
  },
  {
    file: "src/app/app/onboarding/page.tsx",
    pattern: "month name list",
    reason: "the date-of-birth Month picker's options, an input rather than a formatted date",
  },
  {
    file: "src/components/feature-visuals.tsx",
    pattern: "weekday name list",
    reason: "public marketing illustration with fixed weekday labels and no date behind them",
  },
  {
    file: "src/components/daily-detail/sample-history.ts",
    pattern: "weekday name list",
    reason: "placeholder labels for sample days built without a date; dated days use the helpers",
  },
];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(entry.name) ? [path] : [];
  });
}

function findings() {
  const found: Array<{ file: string; pattern: string }> = [];
  for (const path of sourceFiles(SRC)) {
    const file = relative(ROOT, path).split("\\").join("/");
    if (file === HELPER) continue;
    const text = readFileSync(path, "utf8");
    for (const [pattern, regex] of Object.entries(PATTERNS)) {
      if (regex.test(text)) found.push({ file, pattern });
    }
  }
  return found;
}

describe("one date and time format", () => {
  const found = findings();
  const allowed = (hit: { file: string; pattern: string }) =>
    ALLOWED.some((entry) => entry.file === hit.file && entry.pattern === hit.pattern);

  it("formats dates and times for display only in src/lib/calendar-day.ts", () => {
    expect(found.filter((hit) => !allowed(hit))).toEqual([]);
  });

  it("keeps no stale allowlist entry", () => {
    const stale = ALLOWED.filter((entry) => !found.some((hit) => hit.file === entry.file && hit.pattern === entry.pattern));
    expect(stale).toEqual([]);
  });

  it("catches a formatter outside the helper", () => {
    expect(PATTERNS.toLocaleTimeString.test('at.toLocaleTimeString("en-US", { hour: "numeric" })')).toBe(true);
    expect(PATTERNS["toLocaleString with date options"].test("d.toLocaleString(undefined, {\n  month: \"short\" })")).toBe(true);
    expect(PATTERNS["toLocaleString with date options"].test("kcal.toLocaleString(\"en-US\")")).toBe(false);
    expect(PATTERNS["month name list"].test('const M = [\n  "Jan",\n  "Feb",\n];')).toBe(true);
  });
});
