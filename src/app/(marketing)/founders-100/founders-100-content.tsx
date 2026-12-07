import {
  Award,
  Check,
  Crown,
  Gift,
  Heart,
  Lightbulb,
  Lock,
  MessageSquare,
  Shield,
  Sparkles,
  Star,
  Zap,
} from "lucide-react";
import {
  ButtonLink,
  Container,
  IconTile,
  PublicCard,
  Section,
  SectionHeading,
  SITE_LINKS,
  Tag,
  type SiteLinks,
} from "@/components/marketing/public-ui";
import {
  FOUNDERS_BENEFIT_TITLE,
  FOUNDERS_FINAL_CTA_LINE,
  FOUNDERS_GUARANTEE_LINE,
  FOUNDERS_HERO_OFFER_LINE,
  FOUNDERS_NO_PAYMENT_LINE,
  FOUNDERS_PAGE_OFFER_TERM,
  FOUNDERS_PRICE_PERIOD,
  FOUNDERS_PRICING_TERM,
  FOUNDERS_SAVINGS_LABEL,
  FOUNDERS_SCARCITY_LINE,
  PREMIUM_FOUNDERS_ANNUAL_PRICE,
  PREMIUM_FOUNDERS_MONTHLY_PRICE,
  PREMIUM_FOUNDERS_SIX_MONTH_PRICE,
  PREMIUM_REGULAR_ANNUAL_PRICE,
  PREMIUM_REGULAR_MONTHLY_PRICE,
  PREMIUM_REGULAR_SIX_MONTH_PRICE,
  PRO_FOUNDERS_ANNUAL_PRICE,
  PRO_FOUNDERS_MONTHLY_PRICE,
  PRO_FOUNDERS_SIX_MONTH_PRICE,
  PRO_REGULAR_ANNUAL_PRICE,
  PRO_REGULAR_MONTHLY_PRICE,
  PRO_REGULAR_SIX_MONTH_PRICE,
} from "@/lib/campaign-copy";
import { cn } from "@/lib/utils/cn";

const benefits = [
  {
    icon: Lock,
    title: FOUNDERS_BENEFIT_TITLE,
    description: FOUNDERS_PAGE_OFFER_TERM,
  },
  {
    icon: Sparkles,
    title: "Early Access to New Features",
    description:
      "Be the first to try new capabilities before they roll out to the general public.",
  },
  {
    icon: MessageSquare,
    title: "Direct Feedback Channel",
    description:
      "A private line to the founders. Share ideas, report issues, and help shape the product roadmap.",
  },
  {
    icon: Award,
    title: "Founding Member Badge",
    description:
      "A permanent badge inside the app that marks you as one of the original 100.",
  },
  {
    icon: Lightbulb,
    title: "Influence Future Features",
    description:
      "Vote on what we build next. Founders 100 members get priority input on the product roadmap.",
  },
  {
    icon: Gift,
    title: "Exclusive Content & Perks",
    description:
      "Get founder-only guides, templates, and surprise perks as we grow together.",
  },
];

const proFeatures = [
  "Context-aware AI coach — remembers your history",
  "Real-time adaptive suggestions as your day unfolds",
  "Proactive coaching — your AI reaches out first",
  "Photo-based meal logging — snap, review, and log",
  "Dynamic calorie adjustments based on behavior",
  "Menu scanning + AI-optimized restaurant orders",
  "Weight and body trends over time",
  "Personalized learning engine — adapts to your patterns",
  "Fully personalized recipes matched to your macros",
  "Macro tracking with smart calculations",
  "Grocery list generator",
  "Weekly summaries + weight tracking",
  "General lifestyle guidance",
];

const premiumExtras = [
  { label: "Adaptive workout builder — daily custom workouts", highlight: true },
  { label: "Injury & recovery coaching with substitutions", highlight: true },
  { label: "Milestones and progress insights", highlight: true },
  { label: "Advanced progress reports — trends + weekly goal review", highlight: false },
  { label: "Budget-optimized grocery planning", highlight: false },
  { label: "Garmin Connect integration — coming soon", highlight: false },
];

const trustBadges = [
  { icon: Shield, label: "Privacy-first" },
  { icon: Zap, label: "No contracts" },
  { icon: Heart, label: "Cancel anytime" },
];

type Founders100ContentProps = {
  spotsClaimed: number | null;
  links?: SiteLinks;
};

function PriceBlock({
  monthly,
  regularMonthly,
  sixMonth,
  regularSixMonth,
  annual,
  regularAnnual,
}: {
  monthly: string;
  regularMonthly: string;
  sixMonth: string;
  regularSixMonth: string;
  annual: string;
  regularAnnual: string;
}) {
  return (
    <div className="mt-5 rounded-inner bg-mint-block p-4">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="type-hero-figure text-[36px] text-ink">{monthly}</span>
        <span className="text-ink-muted">{FOUNDERS_PRICE_PERIOD}</span>
        <span className="ml-auto text-sm text-ink-muted line-through">Regular {regularMonthly}/mo</span>
      </div>
      <p className="mt-1 text-sm leading-relaxed text-ink-muted">
        or <span className="font-semibold text-ink">{sixMonth}/6mo</span>{" "}
        <span className="line-through">{regularSixMonth}</span>{" · "}
        <span className="font-semibold text-ink">{annual}/year</span>{" "}
        <span className="line-through">{regularAnnual}</span> —{" "}
        <span className="font-semibold text-primary-800">{FOUNDERS_SAVINGS_LABEL}</span>
      </p>
    </div>
  );
}

export function Founders100Content({ spotsClaimed, links = SITE_LINKS }: Founders100ContentProps) {
  const spotsRemaining = spotsClaimed === null ? null : Math.max(0, 100 - spotsClaimed);

  return (
    <>
      <section className="pb-12 pt-12 sm:pb-16 sm:pt-16" aria-labelledby="founders-title">
        <Container className="max-w-3xl text-center">
          <Tag>
            <Star className="h-3.5 w-3.5 shrink-0 fill-current" aria-hidden="true" />
            Limited to 100 Members
          </Tag>
          <h1 id="founders-title" className="type-display mt-6 text-[36px] text-ink sm:text-[44px] lg:text-[52px]">
            Become one of the first 100 members shaping FuelWell.
          </h1>
          <p className="mt-5 text-[17px] leading-[1.6] text-ink-muted sm:text-lg">{FOUNDERS_HERO_OFFER_LINE}</p>

          {spotsClaimed !== null && (
            <div className="mt-8 inline-flex items-center gap-5 rounded-card border border-hairline bg-surface px-6 py-5 text-left shadow-e2 sm:px-8">
              <span className="flex size-12 items-center justify-center rounded-inner bg-mint-block text-primary-700" aria-hidden="true">
                <Crown className="h-6 w-6" strokeWidth={2} />
              </span>
              <div>
                <p className="type-hero-figure text-[36px] text-ink">{spotsClaimed}/100</p>
                <p className="text-sm font-semibold text-ink-muted">spots claimed</p>
              </div>
              <div className="hidden h-10 w-px bg-hairline sm:block" aria-hidden="true" />
              <div className="hidden sm:block">
                <p className="type-figure text-[24px] text-primary-800">{spotsRemaining}</p>
                <p className="text-xs text-ink-muted">remaining</p>
              </div>
            </div>
          )}

          <ul className="mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
            {trustBadges.map((badge) => (
              <li key={badge.label} className="flex items-center gap-1.5 text-[13px] text-ink-muted">
                <badge.icon className="h-4 w-4 text-primary-700" aria-hidden="true" />
                {badge.label}
              </li>
            ))}
          </ul>
        </Container>
      </section>

      <Section id="benefits" className="border-y border-hairline bg-surface" labelledBy="benefits-title">
        <SectionHeading id="benefits-title" align="center" eyebrow="Exclusive Perks" title="What Founding Members Get" />
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {benefits.map((benefit) => (
            <li key={benefit.title} className="h-full rounded-card bg-page p-5 sm:p-6">
              <IconTile icon={benefit.icon} />
              <h3 className="mt-4 font-heading text-[21px] font-medium leading-tight text-ink">{benefit.title}</h3>
              <p className="mt-2 text-[15px] leading-[1.6] text-ink-muted">{benefit.description}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="pricing" labelledBy="pricing-title">
        <SectionHeading
          id="pricing-title"
          align="center"
          eyebrow="Founders Pricing"
          title="Founders 100 Pricing"
          lede={FOUNDERS_PRICING_TERM}
        />

        <div className="mx-auto mt-10 grid max-w-4xl gap-5 md:grid-cols-2">
          <PublicCard className="flex h-full flex-col sm:p-7">
            <div className="flex items-center gap-3">
              <IconTile icon={Zap} />
              <div>
                <h3 className="font-heading text-[24px] font-medium text-ink">FuelWell Pro</h3>
                <p className="text-sm text-ink-muted">AI-powered nutrition coaching</p>
              </div>
            </div>
            <PriceBlock
              monthly={PRO_FOUNDERS_MONTHLY_PRICE}
              regularMonthly={PRO_REGULAR_MONTHLY_PRICE}
              sixMonth={PRO_FOUNDERS_SIX_MONTH_PRICE}
              regularSixMonth={PRO_REGULAR_SIX_MONTH_PRICE}
              annual={PRO_FOUNDERS_ANNUAL_PRICE}
              regularAnnual={PRO_REGULAR_ANNUAL_PRICE}
            />
            <ul className="mt-6 flex-1 space-y-3">
              {proFeatures.map((feature) => (
                <li key={feature} className="flex items-start gap-3 text-[15px] text-ink">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary-700" strokeWidth={2.5} aria-hidden="true" />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
          </PublicCard>

          <PublicCard className="flex h-full flex-col ring-2 ring-inset ring-mint-line sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <IconTile icon={Crown} />
                <div>
                  <h3 className="font-heading text-[24px] font-medium text-ink">FuelWell Premium</h3>
                  <p className="text-sm font-semibold text-primary-700">Your full AI coaching experience</p>
                </div>
              </div>
              <Tag>
                <Star className="h-3 w-3 shrink-0 fill-current" aria-hidden="true" />
                Most Popular
              </Tag>
            </div>
            <PriceBlock
              monthly={PREMIUM_FOUNDERS_MONTHLY_PRICE}
              regularMonthly={PREMIUM_REGULAR_MONTHLY_PRICE}
              sixMonth={PREMIUM_FOUNDERS_SIX_MONTH_PRICE}
              regularSixMonth={PREMIUM_REGULAR_SIX_MONTH_PRICE}
              annual={PREMIUM_FOUNDERS_ANNUAL_PRICE}
              regularAnnual={PREMIUM_REGULAR_ANNUAL_PRICE}
            />
            <p className="mt-6 flex items-center gap-1.5 text-[13px] font-bold text-primary-700">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Everything in Pro, plus:
            </p>
            <ul className="mt-3 flex-1 space-y-2.5">
              {premiumExtras.map((feature) => (
                <li key={feature.label} className="flex items-start gap-3 text-[15px]">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary-700" strokeWidth={2.5} aria-hidden="true" />
                  <span className={cn(feature.highlight ? "font-semibold text-ink" : "text-ink")}>{feature.label}</span>
                </li>
              ))}
            </ul>
          </PublicCard>
        </div>

        <div className="mt-10 text-center">
          <ButtonLink href={links.foundersSignup} arrow>
            Claim Your Founders 100 Spot
          </ButtonLink>
          <p className="mt-3 text-[13px] text-ink-muted">{FOUNDERS_NO_PAYMENT_LINE}</p>
          <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-surface px-4 py-2.5 text-sm text-ink-muted ring-1 ring-inset ring-hairline">
            <Shield className="h-4 w-4 shrink-0 text-primary-700" aria-hidden="true" />
            {FOUNDERS_GUARANTEE_LINE}
          </p>
        </div>
      </Section>

      <section className="border-t border-hairline bg-surface py-16 sm:py-20" aria-labelledby="secure-title">
        <Container className="max-w-2xl text-center">
          <Tag tone="neutral">
            {spotsRemaining === null ? FOUNDERS_SCARCITY_LINE : `Limited availability — ${spotsRemaining} spots remaining`}
          </Tag>
          <h2 id="secure-title" className="mt-6 font-heading text-[30px] font-medium text-ink sm:text-[38px]">Secure Your Spot</h2>
          <p className="mt-3 text-[17px] leading-relaxed text-ink-muted">{FOUNDERS_FINAL_CTA_LINE}</p>
          <div className="mt-7 flex justify-center">
            <ButtonLink href={links.foundersSignup} arrow>
              Claim Your Spot
            </ButtonLink>
          </div>
        </Container>
      </section>
    </>
  );
}
