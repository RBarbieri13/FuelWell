import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import * as copy from "@/lib/campaign-copy";

const root = process.cwd();
const sources = (path: string): string[] => statSync(path).isDirectory()
  ? readdirSync(path).flatMap(name => sources(join(path, name)))
  : /\.(tsx?|mdx?)$/.test(path) ? [path] : [];
const offerTerm = /for life|as long as you stay subscribed/i;

// Outside the lane that centralised the wording; each still needs to read campaign-copy.
const NOT_YET_CENTRALISED = [
  "src/app/(marketing-preview)/v2/founders-100/page.tsx",
  "src/components/signup-form.tsx",
];

describe("MKT-03.01 Founders offer terms live in one module", () => {
  it("keeps offer-term phrases out of marketing and email sources", () => {
    const files = ["src/app/(marketing)", "src/app/(marketing-preview)", "src/components", "src/lib/email.ts"]
      .flatMap(path => sources(join(root, path)));
    const hits = files.filter(file => offerTerm.test(readFileSync(file, "utf8"))).map(file => relative(root, file));
    expect(hits.sort()).toEqual(NOT_YET_CENTRALISED);
  });

  it("keeps each offer string verbatim", () => {
    expect({
      HOME_OFFER_LINE: copy.HOME_OFFER_LINE,
      FOUNDERS_EMAIL_OFFER_TERM: copy.FOUNDERS_EMAIL_OFFER_TERM,
      FOUNDERS_PAGE_OFFER_TERM: copy.FOUNDERS_PAGE_OFFER_TERM,
      FOUNDERS_PRICING_TERM: copy.FOUNDERS_PRICING_TERM,
      FOUNDERS_PRICE_PERIOD: copy.FOUNDERS_PRICE_PERIOD,
      FOUNDERS_SIGNUP_OFFER_LINE: copy.FOUNDERS_SIGNUP_OFFER_LINE,
    }).toEqual({
      HOME_OFFER_LINE: "Get 50% off for life — only 100 founding spots",
      FOUNDERS_EMAIL_OFFER_TERM: "lock in discounted pricing (50 percent off) for life",
      FOUNDERS_PAGE_OFFER_TERM: "Lock in founding member rates for as long as you stay subscribed. Your price never goes up.",
      FOUNDERS_PRICING_TERM: "Lock in these rates for life. Once all 100 spots are filled, pricing moves to standard launch rates.",
      FOUNDERS_PRICE_PERIOD: "/mo for life",
      FOUNDERS_SIGNUP_OFFER_LINE: "Lock in founding-member pricing for life. Only 100 spots — no payment required today.",
    });
  });

  it("has the home page, Founders pages and email read the module", () => {
    const read = (path: string) => readFileSync(join(root, path), "utf8");
    expect(read("src/app/(marketing)/page.tsx")).toContain("{HOME_OFFER_LINE}");
    const founders = read("src/app/(marketing)/founders-100/founders-100-content.tsx");
    for (const name of ["FOUNDERS_PAGE_OFFER_TERM", "FOUNDERS_PRICING_TERM", "FOUNDERS_PRICE_PERIOD"]) {
      expect(founders).toContain(name);
    }
    expect(read("src/app/(marketing)/founders-100/signup/page.tsx")).toContain("FOUNDERS_SIGNUP_OFFER_LINE");
    expect(read("src/lib/email.ts").match(/\$\{FOUNDERS_EMAIL_OFFER_TERM\}/g)).toHaveLength(2);
  });
});
