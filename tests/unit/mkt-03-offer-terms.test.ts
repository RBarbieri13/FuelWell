import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import * as copy from "@/lib/campaign-copy";

const root = process.cwd();
const sources = (path: string): string[] => statSync(path).isDirectory()
  ? readdirSync(path).flatMap(name => sources(join(path, name)))
  : /\.(tsx?|mdx?)$/.test(path) ? [path] : [];
const offerTerm = /for life|as long as you stay subscribed/i;
const offerLiteral = /for life|lifetime|as long as you stay subscribed|locked in|save \d+%|founding (members|spots)|\$\d+(\.\d\d)?/gi;

// Matches that state no FuelWell offer, price or term.
const ALLOWED_LITERALS = [
  { file: "src/app/(marketing)/features/page.tsx", text: "$3", reason: "meal cost claim in the budget feature, not a FuelWell price" },
  { file: "src/app/(marketing-preview)/v2/features/page.tsx", text: "$3", reason: "meal cost claim in the budget feature, not a FuelWell price" },
  { file: "src/app/(marketing-preview)/v2/features/page.tsx", text: "$4.20", reason: "sample grocery figure in a product mock-up" },
  { file: "src/app/(marketing-preview)/v2/features/page.tsx", text: "$80", reason: "sample weekly budget in a product mock-up" },
  { file: "src/app/(marketing-preview)/v2/page.tsx", text: "$68", reason: "sample grocery spend in a product mock-up" },
  { file: "src/app/(marketing-preview)/v2/page.tsx", text: "$100", reason: "sample grocery budget in a product mock-up" },
  { file: "src/app/(marketing-preview)/v2/page.tsx", text: "$32", reason: "sample grocery remainder in a product mock-up" },
  { file: "src/app/(marketing)/founders-100/founders-100-content.tsx", text: "Founding Members", reason: "section heading that states no term" },
  { file: "src/app/(marketing-preview)/v2/founders-100/page.tsx", text: "Founding Members", reason: "section heading that states no term" },
];

describe("MKT-03.01 Founders offer terms live in one module", () => {
  it("keeps offer-term phrases out of marketing and email sources", () => {
    const files = ["src/app/(marketing)", "src/app/(marketing-preview)", "src/components", "src/lib/email.ts"]
      .flatMap(path => sources(join(root, path)));
    const hits = files.filter(file => offerTerm.test(readFileSync(file, "utf8"))).map(file => relative(root, file));
    expect(hits.sort()).toEqual([]);
  });

  it("keeps offer, price and scarcity literals out of the public site", () => {
    const files = ["src/app/(marketing)", "src/app/(marketing-preview)", "src/components/signup-form.tsx"]
      .flatMap(path => sources(join(root, path)));
    const hits = files.flatMap(file => {
      const path = relative(root, file);
      return readFileSync(file, "utf8").split("\n").flatMap((line, i) =>
        [...line.matchAll(offerLiteral)]
          .filter(([text]) => !ALLOWED_LITERALS.some(allowed => allowed.file === path && allowed.text === text))
          .map(([text]) => `${path}:${i + 1}: ${text}`));
    });
    expect(hits).toEqual([]);
  });

  it("keeps each offer string verbatim", () => {
    expect({
      HOME_OFFER_LINE: copy.HOME_OFFER_LINE,
      FOUNDERS_EMAIL_OFFER_TERM: copy.FOUNDERS_EMAIL_OFFER_TERM,
      FOUNDERS_PAGE_OFFER_TERM: copy.FOUNDERS_PAGE_OFFER_TERM,
      FOUNDERS_PRICING_TERM: copy.FOUNDERS_PRICING_TERM,
      FOUNDERS_PRICE_PERIOD: copy.FOUNDERS_PRICE_PERIOD,
      FOUNDERS_SIGNUP_OFFER_LINE: copy.FOUNDERS_SIGNUP_OFFER_LINE,
      FOUNDERS_PREVIEW_PRICE_PERIOD: copy.FOUNDERS_PREVIEW_PRICE_PERIOD,
      FOUNDERS_PREVIEW_ANNUAL_TERM: copy.FOUNDERS_PREVIEW_ANNUAL_TERM,
      SIGNUP_FORM_PRICING_HEADING: copy.SIGNUP_FORM_PRICING_HEADING,
      FOUNDERS_BENEFIT_TITLE: copy.FOUNDERS_BENEFIT_TITLE,
      FOUNDERS_HERO_OFFER_LINE: copy.FOUNDERS_HERO_OFFER_LINE,
      FOUNDERS_META_DESCRIPTION: copy.FOUNDERS_META_DESCRIPTION,
      FOUNDERS_SCARCITY_LINE: copy.FOUNDERS_SCARCITY_LINE,
      FOUNDERS_FINAL_CTA_LINE: copy.FOUNDERS_FINAL_CTA_LINE,
      FOUNDERS_SIGNUP_SUCCESS_MESSAGE: copy.FOUNDERS_SIGNUP_SUCCESS_MESSAGE,
      FOUNDERS_FAQ_OFFER_SENTENCE: copy.FOUNDERS_FAQ_OFFER_SENTENCE,
      TERMS_FOUNDERS_PRICING_SENTENCE: copy.TERMS_FOUNDERS_PRICING_SENTENCE,
      FOUNDERS_NO_PAYMENT_LINE: copy.FOUNDERS_NO_PAYMENT_LINE,
      SIGNUP_FORM_NO_PAYMENT_NOTE: copy.SIGNUP_FORM_NO_PAYMENT_NOTE,
      FOUNDERS_GUARANTEE_LINE: copy.FOUNDERS_GUARANTEE_LINE,
      FOUNDERS_PREVIEW_GUARANTEE_LINE: copy.FOUNDERS_PREVIEW_GUARANTEE_LINE,
      FOUNDERS_SAVINGS_LABEL: copy.FOUNDERS_SAVINGS_LABEL,
      PRO_FOUNDERS_MONTHLY_PRICE: copy.PRO_FOUNDERS_MONTHLY_PRICE,
      PRO_FOUNDERS_SIX_MONTH_PRICE: copy.PRO_FOUNDERS_SIX_MONTH_PRICE,
      PRO_FOUNDERS_ANNUAL_PRICE: copy.PRO_FOUNDERS_ANNUAL_PRICE,
      PRO_REGULAR_MONTHLY_PRICE: copy.PRO_REGULAR_MONTHLY_PRICE,
      PRO_REGULAR_SIX_MONTH_PRICE: copy.PRO_REGULAR_SIX_MONTH_PRICE,
      PRO_REGULAR_ANNUAL_PRICE: copy.PRO_REGULAR_ANNUAL_PRICE,
      PREMIUM_FOUNDERS_MONTHLY_PRICE: copy.PREMIUM_FOUNDERS_MONTHLY_PRICE,
      PREMIUM_FOUNDERS_SIX_MONTH_PRICE: copy.PREMIUM_FOUNDERS_SIX_MONTH_PRICE,
      PREMIUM_FOUNDERS_ANNUAL_PRICE: copy.PREMIUM_FOUNDERS_ANNUAL_PRICE,
      PREMIUM_REGULAR_MONTHLY_PRICE: copy.PREMIUM_REGULAR_MONTHLY_PRICE,
      PREMIUM_REGULAR_SIX_MONTH_PRICE: copy.PREMIUM_REGULAR_SIX_MONTH_PRICE,
      PREMIUM_REGULAR_ANNUAL_PRICE: copy.PREMIUM_REGULAR_ANNUAL_PRICE,
    }).toEqual({
      HOME_OFFER_LINE: "Get 50% off for life — only 100 founding spots",
      FOUNDERS_EMAIL_OFFER_TERM: "lock in discounted pricing (50 percent off) for life",
      FOUNDERS_PAGE_OFFER_TERM: "Lock in founding member rates for as long as you stay subscribed. Your price never goes up.",
      FOUNDERS_PRICING_TERM: "Lock in these rates for life. Once all 100 spots are filled, pricing moves to standard launch rates.",
      FOUNDERS_PRICE_PERIOD: "/mo for life",
      FOUNDERS_SIGNUP_OFFER_LINE: "Lock in founding-member pricing for life. Only 100 spots — no payment required today.",
      FOUNDERS_PREVIEW_PRICE_PERIOD: "/month for life",
      FOUNDERS_PREVIEW_ANNUAL_TERM: "for life",
      SIGNUP_FORM_PRICING_HEADING: "Your Founders 100 Pricing — locked in for life",
      FOUNDERS_BENEFIT_TITLE: "Lifetime Discounted Pricing",
      FOUNDERS_HERO_OFFER_LINE: "A limited group of early supporters who get lifetime pricing, early access to every feature, and a direct feedback channel with the founders.",
      FOUNDERS_META_DESCRIPTION: "Become one of the first 100 members shaping FuelWell. Lifetime pricing, early access, and direct feedback with the founders.",
      FOUNDERS_SCARCITY_LINE: "Limited to 100 founding members",
      FOUNDERS_FINAL_CTA_LINE: "Secure your lifetime rate and help shape the future of AI-powered wellness coaching. Only 100 founding spots will be available.",
      FOUNDERS_SIGNUP_SUCCESS_MESSAGE: "We'll reach out soon with next steps. Your pricing is locked in.",
      FOUNDERS_FAQ_OFFER_SENTENCE: "You get lifetime pricing locked in at the early access rate, a direct feedback channel to the founding team, and the ability to shape the product from day one.",
      TERMS_FOUNDERS_PRICING_SENTENCE: "Founders 100 members receive lifetime pricing locked at their enrollment rate.",
      FOUNDERS_NO_PAYMENT_LINE: "No payment required today — we're just collecting Founders 100 members.",
      SIGNUP_FORM_NO_PAYMENT_NOTE: "No payment required today. We're collecting Founders 100 members now and will activate your discounted rate when we launch. Choose your plan at launch.",
      FOUNDERS_GUARANTEE_LINE: "30-day money-back guarantee • No questions asked",
      FOUNDERS_PREVIEW_GUARANTEE_LINE: "30-day money-back guarantee · No questions asked",
      FOUNDERS_SAVINGS_LABEL: "save 50%",
      PRO_FOUNDERS_MONTHLY_PRICE: "$6.49",
      PRO_FOUNDERS_SIX_MONTH_PRICE: "$34.50",
      PRO_FOUNDERS_ANNUAL_PRICE: "$59.50",
      PRO_REGULAR_MONTHLY_PRICE: "$12.99",
      PRO_REGULAR_SIX_MONTH_PRICE: "$69",
      PRO_REGULAR_ANNUAL_PRICE: "$119",
      PREMIUM_FOUNDERS_MONTHLY_PRICE: "$9.49",
      PREMIUM_FOUNDERS_SIX_MONTH_PRICE: "$49.50",
      PREMIUM_FOUNDERS_ANNUAL_PRICE: "$89.50",
      PREMIUM_REGULAR_MONTHLY_PRICE: "$18.99",
      PREMIUM_REGULAR_SIX_MONTH_PRICE: "$99",
      PREMIUM_REGULAR_ANNUAL_PRICE: "$179",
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
