"use client";

import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { OAuthButtons } from "@/components/auth/oauth-buttons";
import {
  AuthDivider,
  AuthField,
  AuthLink,
  AuthShell,
  PasswordField,
} from "@/components/auth/auth-shell";
import { emailProblem } from "@/lib/auth-validation";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertCircle, LogIn } from "lucide-react";
import { safeNativeAuthNextPath } from "@/components/auth/native-oauth-bridge";
import { AUTH_FAILURE, runAuthRequest } from "@/components/auth/auth-request";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const redirectTo = safeNativeAuthNextPath(searchParams.get("redirect"));
  // Only genuine credential mistakes belong on the password field; outages,
  // rate limits, and other server errors render at the form level instead.
  const isCredentialError = Boolean(
    error && /credential|password|email/i.test(error)
  );
  const recoveryFailed = searchParams.get("error") === "recovery_failed";
  const authError = recoveryFailed
    ? "This password reset link could not be used."
    : searchParams.get("error") === "auth_failed"
      ? "Sign-in could not be completed. Please try again."
      : null;
  const accountDeleted = searchParams.get("accountDeleted") === "1";

  async function handleEmailLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const { message } = await runAuthRequest(
      () => createClient().auth.signInWithPassword({ email, password }),
      AUTH_FAILURE.signIn,
    );

    if (message) {
      setError(message);
      setLoading(false);
      return;
    }

    router.push(redirectTo);
    router.refresh();
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to pick up today where you left it."
      panelTitle="One clear next step, every meal."
      footer={
        <>
          New to FuelWell?{" "}
          <AuthLink href="/signup">Create an account</AuthLink>
        </>
      }
    >
      <div className="space-y-6">
            {accountDeleted && (
              <p
                className="rounded-inner border border-mint-line bg-mint-block px-3.5 py-2.5 text-sm font-semibold leading-5 text-primary-800"
                role="status"
              >
                Your FuelWell account and stored data were deleted.
              </p>
            )}
            {authError && (
              <p
                className="flex items-start gap-2 rounded-inner border border-rose-100 bg-rose-50 px-3.5 py-2.5 text-sm leading-5 text-rose-700"
                role="alert"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2.25} />
                <span className="min-w-0">
                  {authError}{" "}
                  {recoveryFailed && <Link className="font-bold underline underline-offset-2" href="/forgot-password">Request a new reset link</Link>}
                </span>
              </p>
            )}

            <OAuthButtons next={redirectTo} />

            <AuthDivider label="or email" />

            <form onSubmit={handleEmailLogin} className="space-y-4">
              {error && !isCredentialError && (
                <p
                  className="flex items-start gap-2 rounded-inner border border-rose-100 bg-rose-50 px-3.5 py-2.5 text-sm leading-5 text-rose-700"
                  role="alert"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2.25} />
                  <span className="min-w-0">{error}</span>
                </p>
              )}
              {/* iOS capitalises and autocorrects the first token of a plain
                  email field, which turns "rob@…" into "Rob@…" and fails the
                  sign-in before it is sent. */}
              <AuthField
                id="email"
                label="Email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (emailError && !emailProblem(e.target.value)) setEmailError(null);
                }}
                onBlur={() => setEmailError(email ? emailProblem(email) : null)}
                required
                placeholder="you@example.com"
                autoComplete="email"
                inputMode="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                error={emailError || undefined}
              />
              <PasswordField
                id="password"
                label="Password"
                labelAction={
                  <Link
                    href="/forgot-password"
                    aria-label="Forgot? Reset it by email"
                    className="-my-3 -mr-2 inline-flex min-h-11 items-center rounded-full px-2 text-[13px] font-bold text-primary-700 underline-offset-4 transition-colors hover:text-primary-800 hover:underline"
                  >
                    Forgot?
                  </Link>
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="Your password"
                autoComplete="current-password"
                error={isCredentialError ? error || undefined : undefined}
              />

              <Button type="submit" size="lg" className="w-full" loading={loading}>
                {!loading && <LogIn className="h-4 w-4 shrink-0" strokeWidth={2.25} />}
                Sign in
              </Button>
            </form>
          </div>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        // Shape-matched to the real card (radius, edge, header block) so the
        // swap is a content change rather than a layout jump.
        <div className="flex min-h-dvh items-center justify-center bg-page px-4 py-8">
          <div
            className="w-full max-w-md rounded-card border border-hairline bg-surface p-5 shadow-e2 sm:p-7"
            role="status"
            aria-label="Loading sign-in"
          >
            <div className="space-y-3">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-8 w-48 rounded-full" />
              <Skeleton className="h-4 w-full max-w-xs" />
            </div>
            <div className="mt-6 space-y-2.5">
              <Skeleton className="h-11.5 w-full rounded-full" />
              <Skeleton className="h-11.5 w-full rounded-full" />
              <Skeleton className="h-11.5 w-full rounded-full" />
            </div>
            <span className="sr-only">Loading…</span>
          </div>
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
