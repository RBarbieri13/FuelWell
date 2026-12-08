import type { Metadata } from "next";
import { Mail, MessageSquare } from "lucide-react";
import { ButtonLink, IconTile, PageIntro, PublicCard, Section } from "@/components/marketing/public-ui";

export const metadata: Metadata = {
  title: "Contact",
  description: "Get in touch with the FuelWell team.",
};

const founders = [
  { name: "Robby", role: "Co-Founder & CTO", email: "Robby@fuelwellhealth.com" },
  { name: "Max", role: "Founder & President", email: "Max@fuelwellhealth.com" },
];

export default function ContactPage() {
  return (
    <>
      <PageIntro
        align="center"
        title="Get in Touch"
        lede="Have a question, idea, or just want to say hello? We'd love to hear from you."
      />

      <Section className="pt-0 sm:pt-0">
        <div className="mx-auto max-w-2xl">
          <h2 className="sr-only">Email the founders</h2>
          <ul className="grid gap-4 sm:grid-cols-2">
            {founders.map((founder) => (
              <li key={founder.email}>
                <a
                  href={`mailto:${founder.email}`}
                  className="fw-press flex h-full flex-col items-center gap-2 rounded-card border border-hairline bg-surface p-6 text-center shadow-e2 transition-colors hover:bg-primary-50"
                >
                  <IconTile icon={Mail} />
                  <span className="mt-2 font-heading text-[21px] font-medium text-ink">{founder.name}</span>
                  <span className="text-[13px] text-ink-muted">{founder.role}</span>
                  <span className="text-[15px] font-semibold text-primary-700 [overflow-wrap:anywhere]">{founder.email}</span>
                </a>
              </li>
            ))}
          </ul>

          <PublicCard className="mt-4 flex flex-col items-center gap-2 text-center">
            <IconTile icon={MessageSquare} />
            <h2 className="mt-2 font-heading text-[21px] font-medium text-ink">Founders 100</h2>
            <p className="text-[15px] text-ink-muted">Direct feedback channel for members</p>
          </PublicCard>

          <div className="mt-10 space-y-6 text-center">
            <p className="text-[17px] leading-relaxed text-ink-muted">
              We&apos;re a small team building something we believe in. We read
              every message and respond personally. Whether it&apos;s feedback, a
              feature request, or a partnership inquiry &mdash; reach out.
            </p>
            <ButtonLink href="/founders-100">Join the Founders 100 for Direct Access</ButtonLink>
          </div>
        </div>
      </Section>
    </>
  );
}
