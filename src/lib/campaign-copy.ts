// Single home for launch-status wording shared by the marketing pages and the
// welcome email. Add no season, month or year here until the owner sets a date.
// Must stay true at any Founders 100 count; /founders-100 shows the live number.
export const LAUNCH_STATUS_LINE = "Pre-launch — sign up to hear when access opens";

// Typographic apostrophe so the plain-text email and the HTML (via &rsquo;) match.
export const FOUNDERS_ACCESS_NOTICE = "We’ll email you when Founders 100 access opens.";

// Founders offer terms. These disagree, and which term applies is the owner's
// legal decision; until then each surface keeps its existing wording verbatim.
// Owner must choose one term, then align every group below:
// - Duration. "For life": HOME_OFFER_LINE, FOUNDERS_EMAIL_OFFER_TERM,
//   FOUNDERS_PRICING_TERM, FOUNDERS_PRICE_PERIOD, FOUNDERS_PREVIEW_PRICE_PERIOD,
//   FOUNDERS_PREVIEW_ANNUAL_TERM, FOUNDERS_SIGNUP_OFFER_LINE,
//   SIGNUP_FORM_PRICING_HEADING. "Lifetime": FOUNDERS_BENEFIT_TITLE,
//   FOUNDERS_HERO_OFFER_LINE, FOUNDERS_META_DESCRIPTION, FOUNDERS_FINAL_CTA_LINE,
//   FOUNDERS_FAQ_OFFER_SENTENCE and the legal sentence
//   TERMS_FOUNDERS_PRICING_SENTENCE on /terms. "As long as you stay subscribed":
//   FOUNDERS_PAGE_OFFER_TERM, shown under the FOUNDERS_BENEFIT_TITLE card title.
//   FOUNDERS_SIGNUP_SUCCESS_MESSAGE says "locked in" with no duration.
// - Rate basis. "Founding member rates": FOUNDERS_PAGE_OFFER_TERM. "Early access
//   rate": FOUNDERS_FAQ_OFFER_SENTENCE. "Enrollment rate":
//   TERMS_FOUNDERS_PRICING_SENTENCE. "Discounted rate when we launch":
//   SIGNUP_FORM_NO_PAYMENT_NOTE.
// - Discount. "50% off": HOME_OFFER_LINE. "50 percent off":
//   FOUNDERS_EMAIL_OFFER_TERM. "save 50%": FOUNDERS_SAVINGS_LABEL.
// - No payment today. FOUNDERS_NO_PAYMENT_LINE and SIGNUP_FORM_NO_PAYMENT_NOTE
//   word it differently; the second adds when the rate activates.
// - Guarantee. FOUNDERS_GUARANTEE_LINE and FOUNDERS_PREVIEW_GUARANTEE_LINE differ
//   only in the separator.
// Prices agree on every page that shows them; one constant per price point.
export const HOME_OFFER_LINE = "Get 50% off for life — only 100 founding spots";
export const FOUNDERS_EMAIL_OFFER_TERM = "lock in discounted pricing (50 percent off) for life";
export const FOUNDERS_PAGE_OFFER_TERM =
  "Lock in founding member rates for as long as you stay subscribed. Your price never goes up.";
export const FOUNDERS_PRICING_TERM =
  "Lock in these rates for life. Once all 100 spots are filled, pricing moves to standard launch rates.";
export const FOUNDERS_PRICE_PERIOD = "/mo for life";
export const FOUNDERS_SIGNUP_OFFER_LINE =
  "Lock in founding-member pricing for life. Only 100 spots — no payment required today.";
export const FOUNDERS_PREVIEW_PRICE_PERIOD = "/month for life";
export const FOUNDERS_PREVIEW_ANNUAL_TERM = "for life";
export const SIGNUP_FORM_PRICING_HEADING = "Your Founders 100 Pricing — locked in for life";
export const FOUNDERS_BENEFIT_TITLE = "Lifetime Discounted Pricing";
export const FOUNDERS_HERO_OFFER_LINE =
  "A limited group of early supporters who get lifetime pricing, early access to every feature, and a direct feedback channel with the founders.";
export const FOUNDERS_META_DESCRIPTION =
  "Become one of the first 100 members shaping FuelWell. Lifetime pricing, early access, and direct feedback with the founders.";
export const FOUNDERS_SCARCITY_LINE = "Limited to 100 founding members";
export const FOUNDERS_FINAL_CTA_LINE =
  "Secure your lifetime rate and help shape the future of AI-powered wellness coaching. Only 100 founding spots will be available.";
export const FOUNDERS_SIGNUP_SUCCESS_MESSAGE = "We'll reach out soon with next steps. Your pricing is locked in.";
export const FOUNDERS_FAQ_OFFER_SENTENCE =
  "You get lifetime pricing locked in at the early access rate, a direct feedback channel to the founding team, and the ability to shape the product from day one.";
export const TERMS_FOUNDERS_PRICING_SENTENCE =
  "Founders 100 members receive lifetime pricing locked at their enrollment rate.";
export const FOUNDERS_NO_PAYMENT_LINE = "No payment required today — we're just collecting Founders 100 members.";
export const SIGNUP_FORM_NO_PAYMENT_NOTE =
  "No payment required today. We're collecting Founders 100 members now and will activate your discounted rate when we launch. Choose your plan at launch.";
export const FOUNDERS_GUARANTEE_LINE = "30-day money-back guarantee • No questions asked";
export const FOUNDERS_PREVIEW_GUARANTEE_LINE = "30-day money-back guarantee · No questions asked";

// Founders 100 and regular prices. Pages append the billing period.
export const FOUNDERS_SAVINGS_LABEL = "save 50%";
export const PRO_FOUNDERS_MONTHLY_PRICE = "$6.49";
export const PRO_FOUNDERS_SIX_MONTH_PRICE = "$34.50";
export const PRO_FOUNDERS_ANNUAL_PRICE = "$59.50";
export const PRO_REGULAR_MONTHLY_PRICE = "$12.99";
export const PRO_REGULAR_SIX_MONTH_PRICE = "$69";
export const PRO_REGULAR_ANNUAL_PRICE = "$119";
export const PREMIUM_FOUNDERS_MONTHLY_PRICE = "$9.49";
export const PREMIUM_FOUNDERS_SIX_MONTH_PRICE = "$49.50";
export const PREMIUM_FOUNDERS_ANNUAL_PRICE = "$89.50";
export const PREMIUM_REGULAR_MONTHLY_PRICE = "$18.99";
export const PREMIUM_REGULAR_SIX_MONTH_PRICE = "$99";
export const PREMIUM_REGULAR_ANNUAL_PRICE = "$179";
