"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Button, buttonBaseStyles, buttonSizeStyles, buttonVariantStyles } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuthShell, authFieldClass } from "@/components/auth/auth-shell";
import { ArrowLeft, Mail, Send } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { AUTH_FAILURE, runAuthRequest } from "@/components/auth/auth-request";
import { emailProblem } from "@/lib/auth-validation";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const problem = emailProblem(email);
    if (problem) {
      setError(problem);
      emailRef.current?.focus();
      return;
    }
    setLoading(true);
    setError(null);

    const { message } = await runAuthRequest(
      () =>
        createClient().auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/callback?next=/app/update-password`,
        }),
      AUTH_FAILURE.reset,
    );

    if (message) {
      setError(message);
      setLoading(false);
      return;
    }

    setSent(true);
    setLoading(false);
  }

  return (
    <AuthShell
      title={sent ? "Check your email" : "Reset your password"}
      subtitle={
        sent
          ? "The reset link is on its way."
          : "Enter your email and we will send you a reset link."
      }
      panelTitle="Get back to your plan without losing momentum."
      footer={
        sent ? undefined : (
          <Link
            href="/login"
            className="group -mx-1 -my-2.5 inline-flex min-h-11 items-center gap-1.5 rounded-full px-1 py-2.5 font-bold text-primary-700 underline-offset-4 transition-colors hover:text-primary-800 hover:underline"
          >
            <ArrowLeft
              className="h-3.5 w-3.5 shrink-0 transition-transform duration-200 ease-out-soft group-hover:-translate-x-0.5"
              strokeWidth={2.5}
            />
            Back to sign in
          </Link>
        )
      }
    >
      {sent ? (
        <div className="text-center" role="status">
          <Mail className="mx-auto mb-4 h-[22px] w-[22px] text-primary-700" strokeWidth={2} aria-hidden="true" />
          <p className="text-sm leading-normal text-ink-muted">
            We sent a password reset link to{" "}
            {/* The address wraps mid-string on narrow screens rather than
                pushing the card wider than the viewport. */}
            <strong className="font-bold text-ink [overflow-wrap:anywhere]">
              {email}
            </strong>
            . Click the link in the email to reset your password.
          </p>
          {/* The Link has to carry the width too, or a full-width button inside
              an inline anchor collapses to its text on mobile. */}
          <Link
            href="/login"
            className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.md, "mt-6 w-full sm:w-auto")}
          >
            <ArrowLeft className="h-4 w-4 shrink-0" strokeWidth={2.25} aria-hidden="true" />
            Back to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <Input
            ref={emailRef}
            label="Email"
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (error && !emailProblem(e.target.value)) setError(null);
            }}
            required
            placeholder="you@example.com"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            error={error || undefined}
            className={authFieldClass}
            autoFocus
          />
          <Button type="submit" size="lg" className="w-full" loading={loading}>
            {!loading && <Send className="h-4 w-4 shrink-0" strokeWidth={2.25} />}
            Send reset link
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
