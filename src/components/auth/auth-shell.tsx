"use client";

import { usePreviewIdentity } from "@/components/auth/preview-identity";
import Link from "next/link";
import { forwardRef, useState, useSyncExternalStore } from "react";
import { isIOSShellUserAgent } from "@/lib/ios-shell";
import { ArrowRight, Check, Eye, EyeOff } from "lucide-react";
import { passwordRules, passwordStrength } from "@/lib/auth-validation";
import { Input } from "@/components/ui/input";
import { Logo } from "@/components/ui/logo";
import { Ring } from "@/components/ui/ring";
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
      <div className="grid min-h-dvh lg:grid-cols-[23rem_minmax(0,1fr)] xl:grid-cols-[25rem_minmax(0,1fr)]">
        {/* Desktop brand column (SHL-12): one serif line and what a day in
            FuelWell looks like, instead of an empty dark panel. */}
        <aside className="fw-nav-rail hidden flex-col gap-8 p-10 text-white lg:flex [&_a:focus-visible]:outline-white!">
          <div>
            <Logo href={homeHref} size="md" tone="inverse" />
          </div>

          <div className="mt-auto">
            <p className="font-heading text-[30px] font-medium leading-tight text-white">{panelTitle}</p>
            <ExampleDayCard />
          </div>

          {!inIOSShell && (
            <Link
              href="/"
              className="-ml-3 inline-flex min-h-11 items-center self-start rounded-full px-3 text-sm font-bold text-white/90 transition-colors hover:bg-white/8 hover:text-white"
            >
              Home
            </Link>
          )}
        </aside>

        {/* The notch owns the top-left corner in landscape, and the home
            indicator the bottom edge; the card must clear both. */}
        <section className="flex min-h-dvh min-w-0 flex-col items-center pb-[max(env(safe-area-inset-bottom),2rem)] pl-[max(env(safe-area-inset-left),1rem)] pr-[max(env(safe-area-inset-right),1rem)] pt-[max(env(safe-area-inset-top),1rem)] sm:pl-8 sm:pr-8 lg:justify-center lg:py-12">
          <div className={cn("w-full min-w-0 max-w-md", className)}>
            <div className="mb-3 flex items-center justify-between gap-4 lg:hidden">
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
              <div className="mb-5">
                <h1 className="type-display text-[28px] text-ink md:text-[32px]">{title}</h1>
                <p className="mt-1.5 text-[15px] leading-normal text-ink-muted">{subtitle}</p>
              </div>
              {children}
            </div>

            {footer && (
              <div className="mt-5 text-center text-sm text-ink-muted">
                {footer}
              </div>
            )}

            {showPreviewCard && (
              <p className="mt-3 text-center text-xs font-semibold text-lemon-700">
                Sample mode. Setup takes a few minutes.
              </p>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

// Static on purpose: the brand column shows what a day looks like before the
// visitor has an account, so it is labelled as an example, not their data.
const EXAMPLE_DAY = {
  caloriesLeft: 1400,
  caloriesTarget: 2250,
  macros: [
    { label: "Protein", left: 102, target: 175, meter: "bg-macro-protein" },
    { label: "Carbs", left: 152, target: 240, meter: "bg-macro-carbs" },
  ],
};

function ExampleDayCard() {
  const eaten = EXAMPLE_DAY.caloriesTarget - EXAMPLE_DAY.caloriesLeft;
  return (
    <div className="mt-7 rounded-card bg-surface p-[18px] text-ink shadow-e3">
      <p className="type-eyebrow text-primary-700">Today in FuelWell</p>
      <div className="mt-3 flex items-center gap-4">
        <Ring value={eaten} target={EXAMPLE_DAY.caloriesTarget} label="Example day calories" className="size-24">
          <span className="type-figure text-[22px] leading-none">{EXAMPLE_DAY.caloriesLeft.toLocaleString("en-US")}</span>
          <span className="mt-0.5 text-[10px] font-semibold text-ink-muted">kcal left</span>
        </Ring>
        <div className="min-w-0 flex-1 space-y-2.5">
          {EXAMPLE_DAY.macros.map((macro) => (
            <div key={macro.label}>
              <div className="mb-1 flex justify-between text-xs">
                <b>{macro.label}</b>
                <span className="text-ink-muted">{macro.left}g left</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-track">
                <span
                  className={cn("block h-full rounded-full", macro.meter)}
                  style={{ width: `${Math.round(((macro.target - macro.left) / macro.target) * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
      <p className="type-meta mt-3 text-ink-muted">Example day</p>
    </div>
  );
}

/**
 * Shared field refinement for the three auth forms. The Input primitive owns
 * the pill, ring and 16px text; this only adds a calm hover edge.
 */
export const authFieldClass = "hover:border-primary-200";

type AuthFieldProps = Omit<React.ComponentProps<typeof Input>, "label" | "id"> & {
  id: string;
  label: string;
  /** Right of the label, e.g. the "Forgot?" link. */
  labelAction?: React.ReactNode;
  /** Inside the pill at its right edge: a check or the show toggle. */
  trailing?: React.ReactNode;
};

/**
 * The Foundation Input with a label row that can carry a link and a slot at
 * the right edge of the pill (SHL-12). The label stays a real <label>, so
 * getByLabel and screen readers see the same field as before.
 */
export const AuthField = forwardRef<HTMLInputElement, AuthFieldProps>(function AuthField(
  { id, label, labelAction, trailing, className, ...props },
  ref,
) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-end justify-between gap-3">
        <label htmlFor={id} className="block text-[13px] font-semibold text-ink">
          {label}
        </label>
        {labelAction}
      </div>
      <div className="relative">
        <Input ref={ref} id={id} className={cn(authFieldClass, trailing && "pr-13", className)} {...props} />
        {trailing && <div className="absolute right-1 top-0 flex h-12 items-center">{trailing}</div>}
      </div>
    </div>
  );
});

/** Password field with a show toggle. The toggle says Show or Hide, never "password", so getByLabel("Password") still finds one field. */
export const PasswordField = forwardRef<HTMLInputElement, Omit<AuthFieldProps, "type" | "trailing">>(
  function PasswordField(props, ref) {
    const [visible, setVisible] = useState(false);
    return (
      <AuthField
        ref={ref}
        type={visible ? "text" : "password"}
        trailing={
          <button
            type="button"
            onClick={() => setVisible((current) => !current)}
            aria-pressed={visible}
            aria-controls={props.id}
            aria-label={visible ? "Hide" : "Show"}
            className="flex size-11 items-center justify-center rounded-full text-ink-muted transition-colors hover:text-ink"
          >
            {visible ? (
              <EyeOff className="size-5" strokeWidth={2} aria-hidden="true" />
            ) : (
              <Eye className="size-5" strokeWidth={2} aria-hidden="true" />
            )}
          </button>
        }
        {...props}
      />
    );
  },
);

/**
 * Strength meter and the live rules list under a new password (SHL-12), for
 * signup and the update-password form.
 */
export function PasswordChecklist({ id, password }: { id: string; password: string }) {
  const strength = passwordStrength(password);
  const rules = passwordRules(password);
  // Only the length rule gates submit; number and case raise the meter so a
  // stronger choice is visible, not forced.
  return (
    <div className="mt-2.5 space-y-2">
      <div
        className="flex gap-1"
        role="img"
        aria-label={strength.level ? `Password strength: ${strength.label}, ${strength.level} of 4` : "Password strength: not set"}
      >
        {[1, 2, 3, 4].map((level) => (
          <span
            key={level}
            className={cn(
              "h-1.5 flex-1 rounded-full transition-colors duration-300 ease-out-soft",
              level <= strength.level ? "bg-primary-500" : "bg-track",
            )}
          />
        ))}
      </div>
      <ul id={id} className="space-y-1" aria-live="polite">
        {rules.map((rule) => (
          <li
            key={rule.id}
            className={cn(
              "flex min-h-6 items-center gap-2 text-[13px]",
              rule.met ? "text-primary-700" : "text-ink-muted",
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "flex size-5 shrink-0 items-center justify-center rounded-full",
                rule.met ? "bg-primary-700 text-white" : "border-[1.5px] border-hairline-strong",
              )}
            >
              {rule.met && <Check className="size-3" strokeWidth={3} />}
            </span>
            <span className="min-w-0">
              {rule.label}
              {rule.progress && ` · ${rule.progress}`}
              <span className="sr-only">{rule.met ? ", done" : ", not yet"}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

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
