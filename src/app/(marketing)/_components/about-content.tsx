import Image from "next/image";
import { ChevronDown, Handshake, HeartHandshake, Infinity, TrendingUp, UserCheck } from "lucide-react";
import { FOUNDERS_FAQ_OFFER_SENTENCE } from "@/lib/campaign-copy";
import {
  ButtonLink,
  Container,
  IconTile,
  PageIntro,
  PublicCard,
  Section,
  SectionHeading,
  type SiteLinks,
} from "@/components/marketing/public-ui";

const principles = [
  { icon: UserCheck, title: "The user always runs the show" },
  { icon: HeartHandshake, title: "No guilt, no judgment, no \"failure\"" },
  { icon: TrendingUp, title: "Sustainable progress over perfection" },
  { icon: Handshake, title: "Enhancing trainers, not replacing them" },
  { icon: Infinity, title: "Fitness is a lifelong journey" },
];

const faqItems = [
  {
    question: "What makes FuelWell different from other fitness apps?",
    answer:
      "Most fitness apps focus on tracking what you already did. FuelWell focuses on helping you make better decisions in the moment. Our AI adapts to your real life — your schedule, preferences, energy levels, and goals — so the guidance you get is always relevant and actionable.",
  },
  {
    question: "Will FuelWell replace my personal trainer?",
    answer:
      "No, and that is by design. FuelWell is built to complement human coaching, not replace it. Think of it as your always-available assistant that fills in the gaps between sessions with your trainer, nutritionist, or coach.",
  },
  {
    question: "How does the AI coaching work?",
    answer:
      "FuelWell uses conversational AI that learns your patterns over time. It provides real-time guidance on nutrition, workouts, and recovery based on your goals, habits, and current context. The more you use it, the smarter it gets about what works for you.",
  },
  {
    question: "What is the Founders 100 program?",
    answer: `The Founders 100 is a limited early access program for our first 100 members. ${FOUNDERS_FAQ_OFFER_SENTENCE}`,
  },
  {
    question: "Is my data safe?",
    answer:
      "Absolutely. FuelWell is privacy-first. Your data belongs to you, period. We never sell your personal information to third parties, and you can export or delete your data at any time.",
  },
];

const founders = [
  { name: "Max", role: "Founder & President", image: "/max.png", alt: "Max — Founder & President" },
  { name: "Robby", role: "Co-Founder & Chief Technology Officer", image: "/robby.png", alt: "Robby — Co-Founder & CTO" },
];

export function AboutContent({ links }: { links: SiteLinks }) {
  return (
    <>
      <PageIntro
        align="center"
        title="Why FuelWell Was Created"
        lede="A smarter approach to health — built for real life, not perfection."
      />

      <Section className="border-y border-hairline bg-surface" labelledBy="story-title">
        <div className="mx-auto max-w-2xl space-y-5">
          <h2 id="story-title" className="font-heading text-[28px] font-medium text-ink sm:text-[34px]">Our Story</h2>
          <p className="type-statement text-ink">
            We got tired of the same cycle: start a plan on Monday, life
            happens by Wednesday, quit by Friday. Rigid diets and
            cookie-cutter workouts weren&apos;t built for people with real
            schedules, real budgets, and real appetites.
          </p>
          <p className="text-[17px] leading-[1.65] text-ink-muted">
            So we built what we wished existed — a coach that actually
            understands your day. One that helps you pick the right thing at a
            restaurant, adjusts when you&apos;re sore, and doesn&apos;t make you feel
            guilty for eating pizza on a Saturday night.
          </p>
        </div>
      </Section>

      <Section labelledBy="founders-title">
        <SectionHeading
            id="founders-title"
            align="center"
            title="Meet the Founders"
            lede="We're Max and Robby — two guys who got tired of nutrition apps that felt like spreadsheets. We've both been through the cycle of tracking obsessively, burning out, and quitting. FuelWell is what we wished existed: a coach that meets you where you are, and adapts to your life."
          />
        <ul className="mx-auto mt-10 grid max-w-3xl grid-cols-1 gap-6 sm:grid-cols-2">
          {founders.map((founder) => (
            <li key={founder.name}>
              <PublicCard className="text-center">
                <div className="relative mx-auto size-44 overflow-hidden rounded-full bg-page sm:size-52">
                  <Image src={founder.image} alt={founder.alt} fill sizes="208px" className="object-cover object-top" />
                </div>
                <h3 className="mt-5 font-heading text-[24px] font-medium text-ink">{founder.name}</h3>
                <p className="mt-1 text-[15px] font-semibold text-primary-700">{founder.role}</p>
              </PublicCard>
            </li>
          ))}
        </ul>
      </Section>

      <Section className="border-y border-hairline bg-surface" labelledBy="principles-title">
        <h2 id="principles-title" className="sr-only">Our principles</h2>
        <ul className="mx-auto grid max-w-4xl grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {principles.map((principle) => (
            <li key={principle.title} className="flex items-center gap-4 rounded-card bg-page p-5">
              <IconTile icon={principle.icon} />
              <p className="text-[17px] font-semibold leading-snug text-ink">{principle.title}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section labelledBy="faq-title">
        <div className="mx-auto max-w-3xl">
          <h2 id="faq-title" className="font-heading text-[28px] font-medium text-ink sm:text-[34px]">Frequently Asked Questions</h2>
          <div className="mt-6 space-y-3">
            {faqItems.map((item) => (
              <details key={item.question} className="group rounded-card border border-hairline bg-surface shadow-e2">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-card px-5 py-4 text-[17px] font-semibold text-ink [&::-webkit-details-marker]:hidden">
                  {item.question}
                  <ChevronDown className="h-5 w-5 shrink-0 text-ink-muted transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <p className="px-5 pb-5 text-[15px] leading-[1.65] text-ink-muted">{item.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </Section>

      <section className="border-t border-hairline bg-surface py-16 sm:py-20" aria-labelledby="about-cta-title">
        <Container className="max-w-xl text-center">
          <h2 id="about-cta-title" className="font-heading text-[30px] font-medium text-ink sm:text-[38px]">Ready to try it?</h2>
          <p className="mt-3 text-[17px] text-ink-muted">Be one of the first 100 members to shape what FuelWell becomes.</p>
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
