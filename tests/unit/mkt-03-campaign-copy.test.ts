import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildFoundersWelcomeEmail } from "@/lib/email";
import { FOUNDERS_ACCESS_NOTICE, LAUNCH_STATUS_LINE } from "@/lib/campaign-copy";

const marketingRoot = join(process.cwd(), "src/app/(marketing)");
const sources = (dir: string): string[] => readdirSync(dir).flatMap(name => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? sources(path) : /\.(tsx?|mdx?)$/.test(name) ? [path] : [];
});

const season = "(?:spring|summer|fall|autumn|winter)";
const month = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const datedLaunch = new RegExp(`\\b(?:${season}|${month})\\s+(?:\\d{1,2},?\\s+)?20\\d\\d\\b`, "i");

describe("MKT-03 launch and campaign copy", () => {
  it("states no date in the shared launch wording", () => {
    for (const line of [LAUNCH_STATUS_LINE, FOUNDERS_ACCESS_NOTICE]) expect(line).not.toMatch(datedLaunch);
    expect(LAUNCH_STATUS_LINE).not.toMatch(/fall 2026/i);
  });

  it("makes no availability claim that the Founders 100 count could falsify", () => {
    expect(LAUNCH_STATUS_LINE).not.toMatch(/\bspots?\b|\bopen\b|available|remaining|left|lock in|\bnow\b|only \d+/i);
  });

  it("renders the shared lines in the home page and the welcome email", () => {
    const home = readFileSync(join(marketingRoot, "page.tsx"), "utf8");
    expect(home).toContain("{LAUNCH_STATUS_LINE}");
    const { html, text } = buildFoundersWelcomeEmail();
    expect(text).toContain(FOUNDERS_ACCESS_NOTICE);
    expect(html).toContain(FOUNDERS_ACCESS_NOTICE.replace("’", "&rsquo;"));
  });

  it("keeps season-and-year and month-and-year launch claims out of marketing sources", () => {
    const hits = sources(marketingRoot).flatMap(file =>
      readFileSync(file, "utf8").split("\n").flatMap((line, i) => {
        if (/lastUpdated=/.test(line)) return [];
        return datedLaunch.test(line) ? [`${file}:${i + 1}: ${line.trim()}`] : [];
      }));
    expect(hits).toEqual([]);
  });
});
