import {
  BarChart3,
  BookOpen,
  Brain,
  Camera,
  ChefHat,
  DollarSign,
  Dumbbell,
  Globe,
  Minus,
  Smartphone,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
  Watch,
} from "lucide-react";
import { InteractiveCoach } from "@/components/interactive-coach";
import { MacroCalculator } from "@/components/macro-calculator";
import {
  AppShot,
  ButtonLink,
  Container,
  IconTile,
  PublicCard,
  Section,
  SectionHeading,
  Tag,
  type AppShotName,
  type SiteLinks,
} from "@/components/marketing/public-ui";
import { cn } from "@/lib/utils/cn";

const credibilityItems = [
  { icon: Brain, label: "AI-guided nutrition" },
  { icon: DollarSign, label: "Budget-friendly planning" },
  { icon: Dumbbell, label: "Adaptive workouts" },
  { icon: TrendingUp, label: "Progress insights" },
  { icon: Users, label: "Supports trainers" },
];

const problemBullets = [
  "You eat out and don’t know what to order.",
  "Weekends throw you off and you can’t recover.",
  "Your weight jumps around and nobody explains why.",
  "Eating healthy feels like a second job.",
  "Your workout plan ignores how your body actually feels.",
];

const howItWorksSteps = [
  {
    number: 1,
    title: "Tell",
    description:
      "Share your goals, preferences, dietary needs, and budget. FuelWell adapts to who you are and how you live.",
  },
  {
    number: 2,
    title: "Get",
    description:
      "Receive personalized meal suggestions, grocery lists, workout plans, and real-time coaching — all tailored to your day.",
  },
  {
    number: 3,
    title: "Track",
    description:
      "See your progress clearly with trends, insights, and smart nudges that keep you moving forward without obsessing over numbers.",
  },
];

const scenarioShowcases: { shot: AppShotName; title: string; subtitle: string; description: string }[] = [
  {
    shot: "log",
    title: "At a restaurant?",
    subtitle: "Eat out finds picks that fit.",
    description:
      "FuelWell checks what’s left of your day, finds nearby places with picks that fit it, and Coach can scan a menu photo for the best choices.",
  },
  {
    shot: "today",
    title: "Ate more than planned?",
    subtitle: "No guilt. Just recalibration.",
    description:
      "One meal doesn’t define your journey. FuelWell updates what’s left for the day and suggests meals that fit the rest of it.",
  },
  {
    shot: "workouts",
    title: "Sore or low energy?",
    subtitle: "Your body is telling you something.",
    description:
      "Tell FuelWell how sore you feel. Recovery shows which muscles need rest, and Coach suggests lighter movement and the right fuel for the day.",
  },
];

const featureShowcases = [
  {
    title: "Make smarter food decisions",
    description:
      "Snap a photo of your meal or describe what you’re eating. FuelWell suggests the foods for you to review, then shows what’s left and what fits next — not just calorie counts.",
    icon: Camera,
  },
  {
    title: "Build meals that taste good",
    description:
      "Optimized nutrition doesn’t mean sacrificing flavor. Get AI-personalized recipes engineered for your macros and taste preferences — with step-by-step prep guides.",
    icon: ChefHat,
  },
  {
    title: "Stay on budget",
    description:
      "Fueling your body shouldn’t break the bank. Set your grocery budget once, plan the week, and FuelWell turns the plan into a grocery list grouped by aisle.",
    icon: Wallet,
  },
  {
    title: "Get customized workouts",
    description:
      "Whether you’re at home, in a gym, or traveling — FuelWell builds workouts around your equipment, time, and fitness level. Set milestones and get real-time AI coaching.",
    icon: Dumbbell,
    premium: true,
  },
  {
    title: "Understand your body",
    description:
      "See your daily steps, active minutes, calorie trends, and weight in one place. Learn why your weight changes, what affects your energy, and how food and movement connect.",
    icon: BookOpen,
  },
  {
    title: "Track progress clearly",
    description:
      "Visual dashboards that show trends over time — not just daily numbers. Monitor weight, calories, protein, and activity with AI-powered insights that keep you motivated.",
    icon: BarChart3,
  },
];

const gallery: { shot: AppShotName; label: string }[] = [
  { shot: "today", label: "Today" },
  { shot: "log", label: "Log" },
  { shot: "coach", label: "Coach" },
  { shot: "workouts", label: "Workouts" },
];

const platforms = [
  { icon: Globe, label: "Web App", desc: "Any browser" },
  { icon: Smartphone, label: "iPhone", desc: "iOS 17+" },
];

export function HomeContent({
  links,
  offerLine,
  statusLine,
}: {
  links: SiteLinks;
  offerLine: string;
  statusLine: string;
}) {
  return (
    <>
      <section className="pb-14 pt-10 sm:pb-20 sm:pt-16" aria-labelledby="home-title">
        <Container className="grid items-center gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-14">
          <div>
            <div className="flex flex-wrap gap-2">
              <Tag>
                <Sparkles className="h-3.5 w-3.5 shrink-0" strokeWidth={2.25} aria-hidden="true" />
                {offerLine}
              </Tag>
              <Tag tone="neutral">{statusLine}</Tag>
            </div>
            <h1 id="home-title" className="type-display mt-6 text-[40px] text-ink sm:text-[52px] lg:text-[60px]">
              Build a healthier lifestyle without giving up real life.
            </h1>
            <p className="mt-5 max-w-xl text-[17px] leading-[1.6] text-ink-muted sm:text-lg">
              Smarter food choices. Adaptive workouts. Real-time coaching.
              Habits that actually stick — because they fit your life.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <ButtonLink href={links.founders} arrow>
                Secure Your Spot
              </ButtonLink>
              <ButtonLink href={links.features} variant="secondary">
                See How It Works
              </ButtonLink>
            </div>
            <p className="mt-5 text-sm text-ink-muted">
              No rigid diets. No guilt. Just smarter decisions, every day.
            </p>
          </div>
          <div className="flex justify-center lg:justify-end">
            <AppShot shot="today" eager className="max-w-[280px] sm:max-w-[320px]" />
          </div>
        </Container>
      </section>

      <Section className="border-y border-hairline bg-surface" labelledBy="guide-title">
        <div className="mx-auto max-w-2xl text-center">
          <h2 id="guide-title" className="font-heading text-[28px] font-medium leading-[1.15] text-ink sm:text-[34px]">
            Built to Guide, Not Judge
          </h2>
          <p className="mt-4 text-[17px] leading-[1.65] text-ink-muted">
            No guilt trips. No punishment days. FuelWell helps you make
            better choices while staying in control — and it works
            alongside your trainer, not against them.
          </p>
        </div>
        <ul className="mx-auto mt-10 flex max-w-4xl flex-wrap justify-center gap-2.5">
          {credibilityItems.map((item) => (
            <li key={item.label}>
              <Tag tone="neutral" className="px-3.5 py-2 text-sm text-ink">
                <item.icon className="h-4 w-4 shrink-0 text-primary-700" strokeWidth={2} aria-hidden="true" />
                {item.label}
              </Tag>
            </li>
          ))}
        </ul>
      </Section>

      <Section labelledBy="life-title">
        <SectionHeading
            id="life-title"
            align="center"
            title="FuelWell meets you where life happens."
            lede="Real situations. Real solutions. See exactly how FuelWell responds."
          />
        <div className="mt-12 space-y-12 sm:space-y-16">
          {scenarioShowcases.map((scenario, i) => (
            <div
              key={scenario.title}
              className="mx-auto grid max-w-5xl items-center gap-8 md:grid-cols-2 md:gap-14"
            >
              <div className={cn("flex justify-center", i % 2 === 1 && "md:order-2")}>
                <AppShot shot={scenario.shot} className="max-w-[260px] sm:max-w-[290px]" />
              </div>
              <div className="max-w-lg">
                <h3 className="font-heading text-[26px] font-medium leading-tight text-ink sm:text-[30px]">{scenario.title}</h3>
                <p className="type-verdict mt-2 text-primary-700">{scenario.subtitle}</p>
                <p className="mt-3 text-base leading-[1.65] text-ink-muted sm:text-[17px]">{scenario.description}</p>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section className="border-y border-hairline bg-surface" labelledBy="problem-title">
        <div className="mx-auto max-w-2xl">
          <SectionHeading
            id="problem-title"
              align="center"
              title="Most fitness plans break the moment life gets real."
              lede="Rigid meal plans don't survive restaurant dinners, weekend plans, or tight budgets. Sound familiar?"
            />
          <ul className="mx-auto mt-8 max-w-md space-y-3">
            {problemBullets.map((bullet) => (
              <li key={bullet} className="flex items-start gap-3">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-page text-ink-muted" aria-hidden="true">
                  <Minus className="h-3.5 w-3.5" strokeWidth={2.5} />
                </span>
                <span className="text-[15px] leading-relaxed text-ink">{bullet}</span>
              </li>
            ))}
          </ul>
        </div>
      </Section>

      <Section labelledBy="how-title">
        <SectionHeading id="how-title" align="center" title="Your daily decision coach." lede="Three steps. No overthinking." />
        <ol className="mx-auto mt-10 grid max-w-5xl gap-4 md:grid-cols-3">
          {howItWorksSteps.map((step) => (
            <li key={step.number}>
              <PublicCard className="h-full">
                <span className="flex size-10 items-center justify-center rounded-full bg-mint-block font-heading text-[19px] font-medium text-primary-800" aria-hidden="true">
                  {step.number}
                </span>
                <h3 className="mt-4 font-heading text-[21px] font-medium text-ink">
                  <span className="sr-only">Step {step.number}: </span>
                  {step.title}
                </h3>
                <p className="mt-2 text-[15px] leading-[1.6] text-ink-muted">{step.description}</p>
              </PublicCard>
            </li>
          ))}
        </ol>
      </Section>

      <Section className="border-y border-hairline bg-surface" labelledBy="changes-title">
        <SectionHeading
            id="changes-title"
            align="center"
            title="What changes when you have FuelWell"
            lede="Eat smarter. Train better. Actually stay consistent."
          />
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {featureShowcases.map((feature) => (
            <li key={feature.title}>
              <div className="h-full rounded-card bg-page p-5 sm:p-6">
                <div className="flex items-center gap-2">
                  <IconTile icon={feature.icon} />
                  {feature.premium && <Tag tone="neutral">Premium</Tag>}
                </div>
                <h3 className="mt-4 font-heading text-[21px] font-medium leading-tight text-ink">{feature.title}</h3>
                <p className="mt-2 text-[15px] leading-[1.6] text-ink-muted">{feature.description}</p>
              </div>
            </li>
          ))}
        </ul>
        <ul className="mt-12 grid grid-cols-2 gap-4 lg:grid-cols-4" aria-label="FuelWell 3.0 screens">
          {gallery.map((item) => (
            <li key={item.shot} className="flex flex-col items-center gap-3">
              <AppShot shot={item.shot} />
              <p className="text-sm font-bold text-ink">{item.label}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section labelledBy="coach-title">
        <SectionHeading
            id="coach-title"
            align="center"
            title="Coaching that sounds like a friend, not a textbook."
            lede="Real questions. Real answers. Zero judgment."
          />
        <div className="mx-auto mt-10 max-w-6xl">
          <InteractiveCoach />
        </div>
      </Section>

      <Section className="border-y border-hairline bg-surface" labelledBy="platform-title">
        <div className="mx-auto max-w-3xl text-center">
          <h2 id="platform-title" className="font-heading text-[26px] font-medium text-ink sm:text-[30px]">Available Everywhere You Are</h2>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-muted">
            Use FuelWell across all your devices, synced and seamless.
          </p>
          <ul className="mt-8 flex flex-wrap justify-center gap-4">
            {platforms.map((p) => (
              <li key={p.label} className="flex min-w-40 items-center gap-3 rounded-card bg-page px-4 py-3 text-left">
                <IconTile icon={p.icon} />
                <span>
                  <span className="block text-sm font-bold text-ink">{p.label}</span>
                  <span className="block text-[13px] text-ink-muted">{p.desc}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-6 inline-flex items-center gap-2 text-[15px] text-ink-muted">
            <Watch className="h-4 w-4 shrink-0 text-primary-700" strokeWidth={2} aria-hidden="true" />
            Garmin Connect is coming soon.
          </p>
        </div>
      </Section>

      <Section labelledBy="macros-title">
        <SectionHeading
            id="macros-title"
            align="center"
            title="Your personalized macros, calculated live."
            lede="Drag the sliders below and see exactly where FuelWell would start you — then get in the app to let real weight and training data refine it every week."
          />
        <div className="mx-auto mt-10 max-w-6xl">
          <MacroCalculator />
        </div>
      </Section>

      <section className="border-t border-hairline bg-surface py-16 sm:py-24" aria-labelledby="final-title">
        <Container className="max-w-xl text-center">
          <h2 id="final-title" className="font-heading text-[36px] font-medium leading-tight text-ink sm:text-[44px]">
            FuelWell. Feel well.
          </h2>
          <p className="mt-4 text-[17px] leading-relaxed text-ink-muted">
            Make consistency actually stick — with real-time guidance that fits your life.
          </p>
          <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
            <ButtonLink href={links.founders} arrow>
              Secure Your Spot
            </ButtonLink>
            <ButtonLink href={links.about} variant="secondary">
              Learn More
            </ButtonLink>
          </div>
        </Container>
      </section>
    </>
  );
}

