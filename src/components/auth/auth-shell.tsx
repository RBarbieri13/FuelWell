"use client";

import { usePreviewIdentity } from "@/components/auth/preview-identity";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { isIOSShellUserAgent } from "@/lib/ios-shell";
import { ArrowRight } from "lucide-react";
import { Logo } from "@/components/ui/logo";
import { cn } from "@/lib/utils/cn";

interface AuthShellProps {
  title: string;
  subtitle: string;
  panelTitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}

function noopSubscribe() {
  return () => {};
}

export function AuthShell({
  title,
  subtitle,
  panelTitle,
  children,
  footer,
  className,
}: AuthShellProps) {
  const showPreviewCard = usePreviewIdentity();
  const inIOSShell = useSyncExternalStore(
    noopSubscribe,
    () => isIOSShellUserAgent(navigator.userAgent),
    () => false,
  );
  const homeHref = inIOSShell ? "" : "/";

  return (
    // dvh, not vh: on iOS Safari a 100vh column is taller than the visible
    // viewport while the browser chrome is up, which pushed the submit button
    // of every auth form under the fold on first paint.
    <main className="min-h-dvh bg-page">
      <div className="grid min-h-dvh lg:grid-cols-[22rem_minmax(0,1fr)] xl:grid-cols-[24rem_minmax(0,1fr)]">
        <aside className="fw-nav-rail hidden flex-col justify-between gap-10 p-10 text-white lg:flex [&_a:focus-visible]:outline-white!">
          <div className="flex items-center justify-between gap-4">
            {/* The lockup's coral and teal wordmark loses contrast on the green
                rail (the on-dark asset too), so it sits on a white pill. */}
            <div className="rounded-full bg-surface px-4 py-1 [&_a[href]:focus-visible]:outline-primary-700!">
              <Logo href={homeHref} size="md" />
            </div>
            {!inIOSShell && (
              <Link
                href="/"
                className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-bold text-white/90 transition-colors hover:bg-white/8 hover:text-white"
              >
                Home
              </Link>
            )}
          </div>

          <p className="font-heading text-[28px] font-medium leading-tight text-white">
            {panelTitle}
          </p>

          {showPreviewCard ? (
            <div>
              <p className="type-eyebrow text-primary-200">Preview mode</p>
              <p className="mt-2 text-sm text-white/90">Setup takes a few minutes</p>
            </div>
          ) : (
            <span aria-hidden="true" />
          )}
        </aside>

        {/* The notch owns the top-left corner in landscape, and the home
            indicator the bottom edge; the card must clear both. */}
        <section className="flex min-h-dvh min-w-0 items-center justify-center pb-[max(env(safe-area-inset-bottom),2rem)] pl-[max(env(safe-area-inset-left),1rem)] pr-[max(env(safe-area-inset-right),1rem)] pt-[max(env(safe-area-inset-top),2rem)] sm:pl-8 sm:pr-8 lg:py-12">
          <div className={cn("w-full min-w-0 max-w-md", className)}>
            <div className="mb-5 flex items-center justify-between gap-4 lg:hidden">
              <Logo size="sm" href={homeHref} />
              {!inIOSShell && (
                <Link
                  href="/"
                  className="inline-flex min-h-11 shrink-0 items-center rounded-full px-2 text-sm font-bold text-primary-700 transition-colors hover:text-primary-800"
                >
                  Home
                </Link>
              )}
            </div>

            <div className="rounded-card border border-hairline bg-surface p-5 shadow-e2 sm:p-7">
              <div className="mb-6">
                <p className="type-eyebrow text-primary-700">FuelWell</p>
                <h1 className="mt-2.5 type-display text-[28px] text-ink md:text-[32px]">{title}</h1>
                <p className="mt-1.5 text-sm leading-normal text-ink-muted">{subtitle}</p>
              </div>
              {children}
            </div>

            {footer && (
              <div className="mt-6 text-center text-sm text-ink-muted">
                {footer}
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

/**
 * Shared field refinement for the three auth forms. The Input primitive owns
 * the pill, ring and 16px text; this only adds a calm hover edge.
 */
export const authFieldClass = "hover:border-primary-200";

/**
 * Two hairlines around a centred kicker. Lives here rather than being pasted
 * per page so the login and signup forms cannot drift apart by a tracking
 * step. `hidden` keeps the caller from having to re-declare the layout
 * classes just to hide it.
 */
export function AuthDivider({
  label,
  hidden = false,
}: {
  label: string;
  hidden?: boolean;
}) {
  return (
    <div
      className={cn("items-center gap-3", hidden ? "hidden" : "flex")}
      aria-hidden="true"
    >
      <span className="h-px flex-1 bg-hairline-strong" />
      <span className="type-eyebrow text-ink-muted">{label}</span>
      <span className="h-px flex-1 bg-hairline-strong" />
    </div>
  );
}

export function AuthLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="group -mx-1 -my-2.5 inline-flex min-h-11 items-center gap-1 rounded-full px-1 py-2.5 font-bold text-primary-700 underline-offset-4 transition-colors hover:text-primary-800 hover:underline"
    >
      {children}
      <ArrowRight
        className="h-3.5 w-3.5 shrink-0 transition-transform duration-200 ease-out-soft group-hover:translate-x-0.5"
        strokeWidth={2.5}
      />
    </Link>
  );
}
