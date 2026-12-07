import Link from "next/link";
import { ArrowLeft, ArrowRight, type LucideIcon } from "lucide-react";
import { Logo } from "@/components/ui/logo";
import { buttonBaseStyles, buttonSizeStyles, buttonVariantStyles } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";

export function PublicInfoPage({
  eyebrow,
  title,
  description,
  icon: Icon,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  icon: LucideIcon;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-page">
      <header className="sticky top-0 z-40 border-b border-hairline bg-page">
        <nav className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Logo size="md" href="/" />
          <Link
            href="/login"
            className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.sm, "shrink-0 gap-2")}
          >
            Sign in
            <ArrowRight className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
          </Link>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-primary-700 hover:text-primary-800"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
          FuelWell home
        </Link>

        <div className="mt-6">
          <div className="inline-flex items-center gap-2 type-eyebrow text-primary-700">
            <Icon className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
            {eyebrow}
          </div>
          <h1 className="mt-4 type-display text-ink">{title}</h1>
          <p className="mt-3 text-base leading-[1.6] text-ink-muted">{description}</p>
        </div>

        <article className="mt-8 rounded-card border border-hairline bg-surface px-5 shadow-e2 sm:mt-10 sm:px-8">
          {children}
        </article>
      </main>

      <footer className="border-t border-hairline">
        <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-7 text-sm text-ink-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>&copy; {new Date().getFullYear()} FuelWell</p>
          <nav aria-label="Legal and support" className="flex flex-wrap gap-x-5 gap-y-3">
            <Link className="min-h-11 content-center font-semibold text-primary-700 hover:text-primary-800" href="/privacy">
              Privacy
            </Link>
            <Link className="min-h-11 content-center font-semibold text-primary-700 hover:text-primary-800" href="/terms">
              Terms
            </Link>
            <Link className="min-h-11 content-center font-semibold text-primary-700 hover:text-primary-800" href="/support">
              Support
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}

export function PublicInfoSection({
  title,
  children,
  className,
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("border-b border-hairline-soft py-6 last:border-b-0 sm:py-8", className)}>
      <h2 className="type-card-title text-[21px] text-ink sm:text-[22px]">{title}</h2>
      <div className="mt-3 space-y-3 text-[15px] leading-[1.6] text-ink sm:text-base">
        {children}
      </div>
    </section>
  );
}
