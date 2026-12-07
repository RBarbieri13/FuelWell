import {
  BarChart3,
  Camera,
  Check,
  ChefHat,
  Dumbbell,
  Flag,
  MessageCircle,
  ShoppingCart,
  TrendingUp,
  Utensils,
  Watch,
} from "lucide-react";
import { InteractiveCoach } from "@/components/interactive-coach";
import { MacroCalculator } from "@/components/macro-calculator";
import {
  AppShot,
  ButtonLink,
  Container,
  IconTile,
  PageIntro,
  PublicCard,
  Section,
  SectionHeading,
  Tag,
  type AppShotName,
  type SiteLinks,
} from "@/components/marketing/public-ui";
import { cn } from "@/lib/utils/cn";

type CoreFeature = {
  icon: typeof MessageCircle;
  title: string;
  description: string;
  bullets: string[];
  shot: AppShotName;
  premium?: boolean;
};

const coreFeatures: CoreFeature[] = [
  {
    icon: MessageCircle,
    title: "24/7 AI Coaching",
    description:
      "Conversational coaching that understands your goals, schedule, and preferences. Ask anything from meal ideas to motivation — day or night.",
    bullets: [
      "\"What should I eat before a morning workout?\"",
      "\"I’m at a party and there’s only pizza — what do I do?\"",
      "\"I missed my protein goal yesterday, how do I make up for it?\"",
      "\"Can I have a cheat meal and still stay on track?\"",
    ],
    shot: "coach",
  },
  {
    icon: Utensils,
    title: "Smart Real-World Food Suggestions",
    description:
      "FuelWell knows that life happens outside the kitchen. Get macro-friendly suggestions for restaurants, fast food, and social situations.",
    bullets: [
      "Ask for dressing on the side and dip your salad",
      "Half rice, half beans at Chipotle for better macros",
      "Protein-first ordering at any restaurant menu",
      "Smart swaps that save 200+ calories without sacrificing flavor",
    ],
    shot: "today",
  },
  {
    icon: Camera,
    title: "Photo-Based Food Logging",
    description:
      "Snap a photo of your plate or describe it — FuelWell suggests foods for you to review before anything is logged.",
    bullets: [
      "Take a photo and get suggested foods to review",
      "Search foods by name when you’d rather type",
      "Each food starts from a standard serving you can adjust",
      "Edit and refine entries with a single tap",
    ],
    shot: "log",
  },
  {
    icon: ChefHat,
    title: "AI Recipe Creation",
    description:
      "Generate meals tailored to your exact macro goals, available ingredients, time constraints, and budget. Every recipe comes with full nutrition details.",
    bullets: [
      "Calories, protein, carbs, and fat per serving",
      "Adjustable portion sizes for meal prep",
      "Prep time on every recipe",
      "Filter by diet, prep time, or what’s on your grocery list",
    ],
    shot: "coach",
  },
  {
    icon: ShoppingCart,
    title: "Budget-Friendly Meal Planning",
    description:
      "Set a weekly grocery budget and let FuelWell build meal plans with a matching grocery list — hitting your macros without breaking the bank.",
    bullets: [
      "Weekly meal plans that respect your budget",
      "Auto-generated grocery lists organized by store section",
      "Check items off as you shop",
    ],
    shot: "today",
  },
  {
    icon: Dumbbell,
    title: "Adaptive Training Programs",
    description:
      "Personalized workout plans that evolve with you. FuelWell factors in soreness, energy levels, and your equipment to keep you progressing safely.",
    bullets: [
      "Recovery shows which muscles need rest before you pick a workout",
      "Lighter options from Coach when you’re sore or low on energy",
      "Progressive overload and deload workouts in the library",
      "Garmin Connect is coming soon",
    ],
    shot: "workouts",
    premium: true,
  },
];

const progressItems = [
  {
    icon: BarChart3,
    title: "Weekly Goal Review",
    description:
      "Ask Coach how your week went. It checks your targets against what you logged and tells you what to adjust next.",
  },
  {
    icon: TrendingUp,
    title: "Trends Over Time",
    description:
      "Track weight, calories, protein, and activity over weeks and months, so one off day never hides the bigger picture.",
  },
  {
    icon: Flag,
    title: "Milestones",
    description: "Progress marks the milestones you reach along the way, so you can see how far you’ve come.",
  },
];

const gallery: { shot: AppShotName; label: string }[] = [
  { shot: "today", label: "Today" },
  { shot: "log", label: "Log" },
  { shot: "coach", label: "Coach" },
  { shot: "workouts", label: "Workouts" },
];

export function FeaturesContent({ links }: { links: SiteLinks }) {
  return (
    <>
      <PageIntro
        align="center"
        eyebrow="Full Feature Breakdown"
        title="Everything you need to stay on track"
        lede="From real-time AI coaching and photo-based food logging to budget-friendly meal plans and adaptive workouts — FuelWell is your all-in-one wellness platform."
      />

      <section id="core-features" aria-label="Core features" className="border-t border-hairline bg-surface py-14 sm:py-20">
        <Container className="space-y-16 sm:space-y-24">
          {coreFeatures.map((feature, index) => (
            <article key={feature.title} className="mx-auto grid max-w-5xl items-center gap-8 md:grid-cols-2 md:gap-14">
              <div className={cn(index % 2 === 1 && "md:order-2")}>
                <div className="flex items-center gap-2">
                  <IconTile icon={feature.icon} />
                  {feature.premium && <Tag tone="neutral">Premium</Tag>}
                </div>
                <h2 className="mt-4 font-heading text-[26px] font-medium leading-tight text-ink sm:text-[32px]">{feature.title}</h2>
                <p className="mt-3 text-base leading-[1.65] text-ink-muted sm:text-[17px]">{feature.description}</p>
                <ul className="mt-5 space-y-3">
                  {feature.bullets.map((bullet) => (
                    <li key={bullet} className="flex items-start gap-3 text-[15px] leading-relaxed text-ink">
                      <Check className="mt-0.5 h-5 w-5 shrink-0 text-primary-700" strokeWidth={2.25} aria-hidden="true" />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className={cn("flex justify-center", index % 2 === 1 && "md:order-1")}>
                <AppShot shot={feature.shot} className="max-w-[260px] sm:max-w-[290px]" />
              </div>
            </article>
          ))}
        </Container>
      </section>

      <Section id="progress" className="border-t border-hairline" labelledBy="progress-title">
        <SectionHeading
          id="progress-title"
          align="center"
          title="Progress & Reporting"
          lede="See where you've been, where you are, and where you're headed — with clear trends and a weekly check-in."
        />
        <ul className="mx-auto mt-10 grid max-w-5xl gap-4 md:grid-cols-3">
          {progressItems.map((item) => (
            <li key={item.title}>
              <PublicCard className="h-full">
                <IconTile icon={item.icon} />
                <h3 className="mt-4 font-heading text-[21px] font-medium text-ink">{item.title}</h3>
                <p className="mt-2 text-[15px] leading-[1.6] text-ink-muted">{item.description}</p>
              </PublicCard>
            </li>
          ))}
        </ul>
      </Section>

      <Section className="border-y border-hairline bg-surface" labelledBy="macros-title">
        <SectionHeading
          id="macros-title"
          align="center"
          title="Your personalized macros, calculated live."
          lede="Drag the sliders and watch your starting plan update in real time."
        />
        <div className="mx-auto mt-10 max-w-6xl">
          <MacroCalculator />
        </div>
      </Section>

      <Section labelledBy="coach-title">
        <SectionHeading
          id="coach-title"
          align="center"
          title="Coaching that sounds like a friend, not a textbook."
          lede="Tap a question and see how Coach answers."
        />
        <div className="mx-auto mt-10 max-w-6xl">
          <InteractiveCoach />
        </div>
      </Section>

      <Section className="border-y border-hairline bg-surface" labelledBy="screens-title">
        <SectionHeading
          id="screens-title"
          align="center"
          title="See it in action"
          lede="Real FuelWell 3.0 screens — from your day at a glance to Coach and your workouts."
        />
        <ul className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {gallery.map((item) => (
            <li key={item.shot} className="flex flex-col items-center gap-3">
              <AppShot shot={item.shot} />
              <p className="text-sm font-bold text-ink">{item.label}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="integrations" labelledBy="integrations-title">
        <div className="mx-auto max-w-xl text-center">
          <h2 id="integrations-title" className="font-heading text-[26px] font-medium text-ink sm:text-[30px]">
            Connects With Your Favorite Devices
          </h2>
          <p className="mt-3 inline-flex items-center gap-2 text-[15px] text-ink-muted">
            <Watch className="h-4 w-4 shrink-0 text-primary-700" strokeWidth={2} aria-hidden="true" />
            Garmin Connect is coming soon.
          </p>
        </div>
      </Section>

      <section className="border-t border-hairline bg-surface py-16 sm:py-20" aria-labelledby="features-cta-title">
        <Container className="max-w-xl text-center">
          <h2 id="features-cta-title" className="font-heading text-[30px] font-medium text-ink sm:text-[38px]">Ready to get started?</h2>
          <p className="mt-3 text-[17px] text-ink-muted">
            Be one of the first 100 members to experience AI-powered nutrition and fitness coaching.
          </p>
          <div className="mt-7 flex justify-center">
            <ButtonLink href={links.founders} arrow>
              Secure Your Spot
            </ButtonLink>
          </div>
        </Container>
      </section>
    </>
  );
}
