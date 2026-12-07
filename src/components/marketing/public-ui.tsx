import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  buttonBaseStyles,
  buttonSizeStyles,
  buttonVariantStyles,
} from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";

export type SiteLinks = {
  home: string;
  features: string;
  founders: string;
  about: string;
  foundersSignup: string;
  footerSignup: string;
  contact: string;
};

export const SITE_LINKS: SiteLinks = {
  home: "/",
  features: "/features",
  founders: "/founders-100",
  about: "/about",
  foundersSignup: "/founders-100/signup",
  footerSignup: "/founders-100/signup",
  contact: "/contact",
};

// The v2 routes keep the targets they always had: Founders sign-up CTAs go to
// the one real form, and the footer's Sign Up opened account signup.
export const V2_SITE_LINKS: SiteLinks = {
  home: "/v2",
  features: "/v2/features",
  founders: "/v2/founders-100",
  about: "/v2/about",
  foundersSignup: "/founders-100/signup",
  footerSignup: "/signup",
  contact: "/contact",
};

export function Container({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn("mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-9", className)}
    >
      {children}
    </div>
  );
}

export function Eyebrow({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <p className={cn("type-eyebrow text-primary-700", className)}>{children}</p>
  );
}

export function PageIntro({
  eyebrow,
  title,
  lede,
  children,
  align = "left",
}: {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  lede?: React.ReactNode;
  children?: React.ReactNode;
  align?: "left" | "center";
}) {
  return (
    <section className="pb-12 pt-12 sm:pb-16 sm:pt-16">
      <Container>
        <div
          className={cn(
            "max-w-3xl",
            align === "center" && "mx-auto text-center",
          )}
        >
          {eyebrow && <Eyebrow className="mb-4">{eyebrow}</Eyebrow>}
          <h1 className="type-display text-[36px] text-ink sm:text-[44px] lg:text-[52px]">
            {title}
          </h1>
          {lede && (
            <p className="mt-4 text-[17px] leading-[1.55] text-ink-muted sm:text-lg">
              {lede}
            </p>
          )}
          {children}
        </div>
      </Container>
    </section>
  );
}

export function SectionHeading({
  id,
  eyebrow,
  title,
  lede,
  align = "left",
  className,
}: {
  id?: string;
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  lede?: React.ReactNode;
  align?: "left" | "center";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "max-w-2xl",
        align === "center" && "mx-auto text-center",
        className,
      )}
    >
      {eyebrow && <Eyebrow className="mb-3">{eyebrow}</Eyebrow>}
      <h2
        id={id}
        className="font-heading text-[28px] font-medium leading-[1.15] text-ink sm:text-[34px]"
      >
        {title}
      </h2>
      {lede && (
        <p className="mt-3 text-base leading-[1.6] text-ink-muted sm:text-[17px]">
          {lede}
        </p>
      )}
    </div>
  );
}

export function Section({
  id,
  className,
  children,
  labelledBy,
}: {
  id?: string;
  className?: string;
  children: React.ReactNode;
  labelledBy?: string;
}) {
  return (
    <section
      id={id}
      aria-labelledby={labelledBy}
      className={cn("py-14 sm:py-20", className)}
    >
      <Container>{children}</Container>
    </section>
  );
}

export function ButtonLink({
  href,
  children,
  variant = "primary",
  arrow = false,
  className,
}: {
  href: string;
  children: React.ReactNode;
  variant?: "primary" | "secondary";
  arrow?: boolean;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        buttonBaseStyles,
        buttonVariantStyles[variant],
        buttonSizeStyles.lg,
        "px-5",
        className,
      )}
    >
      {children}
      {arrow && (
        <ArrowRight
          className="h-4 w-4 shrink-0"
          strokeWidth={2.4}
          aria-hidden="true"
        />
      )}
    </Link>
  );
}

export function Tag({
  children,
  tone = "mint",
  className,
}: {
  children: React.ReactNode;
  tone?: "mint" | "neutral";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-bold leading-snug",
        tone === "mint"
          ? "bg-mint-block text-primary-800"
          : "bg-surface text-ink-muted ring-1 ring-inset ring-hairline-strong",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function PublicCard({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "rounded-card border border-hairline bg-surface p-5 shadow-e2 sm:p-6",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function IconTile({
  icon: Icon,
}: {
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}) {
  return (
    <span
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-inner bg-mint-block text-primary-700"
      aria-hidden="true"
    >
      <Icon className="h-5 w-5" strokeWidth={2} />
    </span>
  );
}

const APP_SHOTS = {
  today: {
    src: "/marketing/app-today.webp",
    alt: "FuelWell Today screen: 1,400 kcal left, 102 g protein left and the next meal to log",
  },
  log: {
    src: "/marketing/app-log.webp",
    alt: "FuelWell Log screen: food search, Scan, Photo, Tell Coach and Eat out, with recent meals to log again",
  },
  coach: {
    src: "/marketing/app-coach.webp",
    alt: "FuelWell Coach screen: room for a full dinner, with Plan my dinner and quick requests",
  },
  workouts: {
    src: "/marketing/app-workouts.webp",
    alt: "FuelWell Workouts screen: days moved this week, the library, this week's minutes and Coach's recommended workout",
  },
} as const;

export type AppShotName = keyof typeof APP_SHOTS;

export function AppShot({
  shot,
  className,
  eager = false,
}: {
  shot: AppShotName;
  className?: string;
  eager?: boolean;
}) {
  const { src, alt } = APP_SHOTS[shot];
  return (
    <figure
      className={cn(
        "w-full max-w-[300px] overflow-hidden rounded-card border border-hairline bg-surface shadow-e2",
        className,
      )}
    >
      <Image
        src={src}
        alt={alt}
        width={780}
        height={1688}
        sizes="(min-width: 1024px) 300px, 70vw"
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : undefined}
        className="block h-auto w-full"
      />
    </figure>
  );
}
