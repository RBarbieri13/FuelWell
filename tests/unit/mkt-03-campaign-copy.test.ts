import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { buildFoundersWelcomeEmail } from "@/lib/email";
import * as copy from "@/lib/campaign-copy";
import { FOUNDERS_ACCESS_NOTICE, LAUNCH_STATUS_LINE } from "@/lib/campaign-copy";

const marketingRoot = join(process.cwd(), "src/app/(marketing)");
const componentsRoot = join(process.cwd(), "src/components");
const sources = (dir: string): string[] => readdirSync(dir).flatMap(name => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? sources(path) : /\.(tsx?|mdx?)$/.test(name) ? [path] : [];
});

const season = "(?:spring|summer|fall|autumn|winter)";
const month = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const datedLaunch = new RegExp(`\\b(?:${season}|${month})\\s+(?:\\d{1,2},?\\s+)?20\\d\\d\\b`
  + "|\\b(?:launch|launching|coming|available)\\W+(?:in\\s+)?(?:(?:early|late|q[1-4])\\s*)?20\\d\\d\\b", "i");

// A company founding date, not a launch promise; whether it is true is for the owner.
const ALLOWED_DATED_LINES = [
  { file: "src/components/footer.tsx", text: "Founded March 2026" },
  { file: "src/components/v2/footer-v2.tsx", text: "Founded March 2026" },
];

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

  it("states no date in any campaign-copy string", () => {
    for (const [name, value] of Object.entries(copy)) {
      if (typeof value === "string") expect(`${name}: ${value}`).not.toMatch(datedLaunch);
    }
  });

  it("keeps dated launch claims out of marketing and component sources", () => {
    const hits = [...sources(marketingRoot), ...sources(componentsRoot)].flatMap(file =>
      readFileSync(file, "utf8").split("\n").flatMap((line, i) => {
        if (/lastUpdated=/.test(line)) return [];
        const path = relative(process.cwd(), file);
        if (ALLOWED_DATED_LINES.some(allowed => allowed.file === path && line.trim() === allowed.text)) return [];
        return datedLaunch.test(line) ? [`${file}:${i + 1}: ${line.trim()}`] : [];
      }));
    expect(hits).toEqual([]);
  });
});
