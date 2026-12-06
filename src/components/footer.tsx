import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { Logo } from "@/components/ui/logo";
import { SITE_LINKS, type SiteLinks } from "@/components/marketing/public-ui";

const LINKEDIN_URL = "https://www.linkedin.com/company/fuelwell-health/";

const footerLink =
  "inline-flex min-h-11 items-center text-[15px] text-ink-muted transition-colors hover:text-primary-800";

export function Footer({ links = SITE_LINKS }: { links?: SiteLinks }) {
  const groups = [
    {
      title: "Product",
      items: [
        { label: "Features", href: links.features },
        { label: "Founders 100", href: links.founders },
        { label: "Sign Up", href: links.footerSignup },
      ],
    },
    {
      title: "Company",
      items: [
        { label: "About", href: links.about },
        { label: "Contact", href: links.contact },
      ],
    },
    {
      title: "Legal",
      items: [
        { label: "Privacy Policy", href: "/privacy" },
        { label: "Terms of Service", href: "/terms" },
        { label: "Support", href: "/support" },
      ],
    },
  ];

  return (
    <footer className="border-t border-hairline bg-page">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-9">
        <div className="grid grid-cols-2 gap-8 md:grid-cols-5">
          <div className="col-span-2 space-y-4">
            <Logo href={links.home} size="sm" />
            <p className="max-w-xs text-[15px] leading-6 text-ink-muted">
              AI-powered nutrition and fitness coaching that adapts to your real
              life. Fuel well, feel well.
            </p>
            <div>
              <p className="text-[13px] font-semibold text-ink">Connect with Us</p>
              <a
                href={LINKEDIN_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold text-primary-700 hover:text-primary-800"
              >
                Follow us on LinkedIn
                <ExternalLink className="h-3.5 w-3.5" strokeWidth={2.25} aria-hidden="true" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </div>
          </div>

          {groups.map((group) => (
            <nav key={group.title} aria-label={group.title} className="space-y-2">
              <p className="type-eyebrow text-primary-700">{group.title}</p>
              <ul>
                {group.items.map((item) => (
                  <li key={item.label}>
                    <Link href={item.href} className={footerLink}>
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-hairline-soft pt-6 text-[13px] text-ink-muted md:flex-row md:items-center md:justify-between">
          <p>
            &copy; {new Date().getFullYear()} FuelWell Health, Inc. All rights
            reserved.
          </p>
          <p>
            Founded March 2026
          </p>
          <p>Made for healthier living</p>
        </div>

        <p className="mt-5 max-w-2xl text-[13px] leading-relaxed text-ink-muted">
          FuelWell is designed to support healthier decision-making and
          education. It does not replace medical advice, personal trainers, or
          licensed nutrition professionals.
        </p>
      </div>
    </footer>
  );
}
