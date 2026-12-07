"use client";

import { useEffect, useRef, useState } from "react";
import { Check, CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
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
  SIGNUP_FORM_NO_PAYMENT_NOTE,
  SIGNUP_FORM_PRICING_HEADING,
} from "@/lib/campaign-copy";

type Source = "signup" | "founders-100";

const founders100Pricing = [
  {
    key: "pro" as const,
    name: "FuelWell Pro",
    description: "AI-powered nutrition coaching",
    plans: [
      { period: "Monthly", founders: `${PRO_FOUNDERS_MONTHLY_PRICE}/mo`, regular: `${PRO_REGULAR_MONTHLY_PRICE}/mo` },
      { period: "6-Month", founders: PRO_FOUNDERS_SIX_MONTH_PRICE, regular: PRO_REGULAR_SIX_MONTH_PRICE },
      { period: "Annual", founders: PRO_FOUNDERS_ANNUAL_PRICE, regular: PRO_REGULAR_ANNUAL_PRICE },
    ],
  },
  {
    key: "premium" as const,
    name: "FuelWell Premium",
    description: "Full AI coaching experience",
    plans: [
      { period: "Monthly", founders: `${PREMIUM_FOUNDERS_MONTHLY_PRICE}/mo`, regular: `${PREMIUM_REGULAR_MONTHLY_PRICE}/mo` },
      { period: "6-Month", founders: PREMIUM_FOUNDERS_SIX_MONTH_PRICE, regular: PREMIUM_REGULAR_SIX_MONTH_PRICE },
      { period: "Annual", founders: PREMIUM_FOUNDERS_ANNUAL_PRICE, regular: PREMIUM_REGULAR_ANNUAL_PRICE },
    ],
  },
];

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

type Field = "firstName" | "lastName" | "email";

export function signupFieldErrors(values: Record<Field, string>): Partial<Record<Field, string>> {
  const errors: Partial<Record<Field, string>> = {};
  if (!values.firstName.trim()) errors.firstName = "Enter your first name.";
  if (!values.lastName.trim()) errors.lastName = "Enter your last name.";
  const email = values.email.trim();
  if (!email) errors.email = "Enter your email address.";
  else if (!isValidEmail(email)) errors.email = "Enter an email like alex@example.com.";
  return errors;
}

type SignupFormProps = {
  source?: Source;
  submitLabel?: string;
  successTitle?: string;
  successMessage?: string;
  showFoundersPricing?: boolean;
};

export function SignupForm({
  source = "signup",
  submitLabel = "Join FuelWell",
  successTitle = "You're on the list!",
  successMessage = "We'll be in touch soon.",
  showFoundersPricing = false,
}: SignupFormProps) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [toastVisible, setToastVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({});
  const firstNameRef = useRef<HTMLInputElement>(null);
  const lastNameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!toastVisible) return;
    const timer = setTimeout(() => setToastVisible(false), 4500);
    return () => clearTimeout(timer);
  }, [toastVisible]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedFirstName = firstName.trim();
    const trimmedLastName = lastName.trim();
    const trimmedEmail = email.trim();

    const nextFieldErrors = signupFieldErrors({ firstName, lastName, email });
    setFieldErrors(nextFieldErrors);
    const firstBad = (["firstName", "lastName", "email"] as const).find((field) => nextFieldErrors[field]);
    if (firstBad) {
      ({ firstName: firstNameRef, lastName: lastNameRef, email: emailRef })[firstBad].current?.focus();
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch("/api/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `${trimmedFirstName} ${trimmedLastName}`,
          firstName: trimmedFirstName,
          lastName: trimmedLastName,
          email: trimmedEmail,
          source,
        }),
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(result.error ?? "Something went wrong. Please try again.");
        return;
      }

      setSuccess(true);
      setToastVisible(true);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (success) {
    return (
      <>
        <Toast visible={toastVisible} message={successTitle} />
        <div className="mx-auto max-w-xl space-y-3 rounded-card border border-hairline bg-surface px-5 py-10 text-center shadow-e2">
          <CheckCircle className="mx-auto h-12 w-12 text-primary-700" strokeWidth={1.75} aria-hidden="true" />
          <h2 className="type-sheet-title text-ink">{successTitle}</h2>
          <p className="text-[15px] leading-relaxed text-ink-muted">{successMessage}</p>
        </div>
      </>
    );
  }

  return (
    <>
      <Toast visible={toastVisible} message={successTitle} />
      <form onSubmit={handleSubmit} noValidate className="mx-auto max-w-xl space-y-5 rounded-card border border-hairline bg-surface p-5 shadow-e2 sm:p-7">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <FieldLabel htmlFor="firstName">First name</FieldLabel>
          <Input
            ref={firstNameRef}
            id="firstName"
            maxLength={100}
            type="text"
            placeholder="First name"
            value={firstName}
            onChange={(e) => {
              setFirstName(e.target.value);
              if (fieldErrors.firstName) setFieldErrors((current) => ({ ...current, firstName: undefined }));
            }}
            error={fieldErrors.firstName}
            required
            autoComplete="given-name"
          />
        </div>
        <div className="space-y-1.5">
          <FieldLabel htmlFor="lastName">Last name</FieldLabel>
          <Input
            ref={lastNameRef}
            id="lastName"
            maxLength={100}
            type="text"
            placeholder="Last name"
            value={lastName}
            onChange={(e) => {
              setLastName(e.target.value);
              if (fieldErrors.lastName) setFieldErrors((current) => ({ ...current, lastName: undefined }));
            }}
            error={fieldErrors.lastName}
            required
            autoComplete="family-name"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <FieldLabel htmlFor="email">Email</FieldLabel>
        <Input
          ref={emailRef}
          id="email"
          maxLength={254}
          type="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (fieldErrors.email) setFieldErrors((current) => ({ ...current, email: undefined }));
          }}
          error={fieldErrors.email}
          required
        />
      </div>

      {showFoundersPricing && (
        <div className="space-y-3 rounded-card border border-mint-line bg-mint-block p-4 sm:p-5">
          <p className="text-sm font-bold text-ink">{SIGNUP_FORM_PRICING_HEADING}</p>
          <p className="text-[13px] leading-relaxed text-neutral-600">
            {SIGNUP_FORM_NO_PAYMENT_NOTE}
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            {founders100Pricing.map((tier) => (
              <div key={tier.key} className="space-y-3 rounded-inner bg-surface p-4">
                <div>
                  <p className="text-sm font-bold text-ink">{tier.name}</p>
                  <p className="mt-1 text-[13px] leading-snug text-ink-muted">
                    {tier.description}
                  </p>
                </div>
                <ul className="space-y-1.5 text-[13px]">
                  {tier.plans.map((plan) => (
                    <li key={plan.period} className="flex flex-wrap items-center justify-between gap-x-2">
                      <span className="text-ink-muted">{plan.period}</span>
                      <span className="flex items-baseline gap-2">
                        <span className="text-ink-muted line-through">
                          <span className="sr-only">Regular </span>
                          {plan.regular}
                        </span>
                        <span className="font-bold text-primary-800">
                          {plan.founders}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-inner bg-rose-50 px-4 py-3 text-center text-sm font-semibold text-rose-700">
          {error}
        </p>
      )}

      <div className="pt-1">
        <Button type="submit" size="lg" disabled={submitting} className="w-full">
          {submitting ? "Saving your spot..." : submitLabel}
        </Button>
      </div>
      </form>
    </>
  );
}

function FieldLabel({ htmlFor, children }: { htmlFor: string; children: React.ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="block text-[13px] font-semibold text-ink">
      {children} <span className="text-ink-muted" aria-hidden="true">*</span>
    </label>
  );
}

function Toast({ visible, message }: { visible: boolean; message: string }) {
  return (
    <div className="pointer-events-none fixed inset-x-4 top-6 z-50 flex justify-center" role="status" aria-live="polite">
      {visible && (
        <div className="flex items-center gap-3 rounded-inner bg-primary-950 px-4 py-3 text-white shadow-e3">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-300 text-primary-950" aria-hidden="true">
            <Check className="h-3.5 w-3.5" strokeWidth={3} />
          </span>
          <span className="text-sm font-semibold">{message}</span>
        </div>
      )}
    </div>
  );
}
