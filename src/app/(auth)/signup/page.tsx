"use client";

import { usePreviewIdentity } from "@/components/auth/preview-identity";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { OAuthButtons } from "@/components/auth/oauth-buttons";
import {
  AuthDivider,
  AuthField,
  AuthLink,
  AuthShell,
  PasswordChecklist,
  PasswordField,
} from "@/components/auth/auth-shell";
import { emailProblem, PASSWORD_MIN_LENGTH } from "@/lib/auth-validation";
import { AlertCircle, CircleCheck, ShieldCheck, UserPlus } from "lucide-react";
import { writePreviewKindCookie } from "@/lib/preview-kind-cookie";
import { AUTH_FAILURE, runAuthRequest } from "@/components/auth/auth-request";

const ONBOARDING_STORAGE_KEY = "fuelwell:onboarding:v1";
const PREVIEW_KIND_STORAGE_KEY = "fuelwell:preview-user-kind";

function validatePassword(value: string) {
  if (!value) return "Enter a password.";
  if (value.length < PASSWORD_MIN_LENGTH) return `Passwords need at least ${PASSWORD_MIN_LENGTH} characters.`;
  return null;
}

export default function SignupPage() {
  const router = useRouter();
  const preview = usePreviewIdentity();
  const [confirmationPending, setConfirmationPending] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [isNewUserPreview, setIsNewUserPreview] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const emailLooksRight = email.length > 0 && !emailProblem(email);
  const readyToSubmit = emailLooksRight && validatePassword(password) === null;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const previewMode = preview && params.get("preview") === "new-user";
    // URL-derived preview mode must be read after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsNewUserPreview(previewMode);
    if (previewMode) {
      setEmail("newuser@fuelwell.preview");
      setPassword("PreviewPass123!");
    }
  }, [preview]);

  async function handleEmailSignup(e: React.FormEvent) {
    e.preventDefault();

    const nextEmailError = emailProblem(email);
    const nextPasswordError = validatePassword(password);
    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);
    if (nextEmailError || nextPasswordError) {
      (nextEmailError ? emailRef : passwordRef).current?.focus();
      return;
    }

    setLoading(true);
    setError(null);
    setFormError(null);

    if (isNewUserPreview) {
      try {
        window.localStorage.removeItem(ONBOARDING_STORAGE_KEY);
        window.localStorage.setItem(PREVIEW_KIND_STORAGE_KEY, "new-user");
        writePreviewKindCookie("new-user");
      } catch {
        // Preview still works; intake just won't persist if storage is blocked.
      }
      router.push("/app/onboarding?preview=new-user&reset=1");
      return;
    }

    const { result, message } = await runAuthRequest(
      () =>
        createClient().auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/callback?next=/app/onboarding`,
          },
        }),
      AUTH_FAILURE.signUp,
    );

    if (!result || message === AUTH_FAILURE.signUp) {
      setFormError(AUTH_FAILURE.signUp);
      setLoading(false);
      return;
    }
    if (message) {
      setError(message);
      setLoading(false);
      return;
    }

    if (!result.data.session) {
      setLoading(false);
      setPassword("");
      setConfirmationPending(true);
      return;
    }
    router.push("/app/onboarding");
    router.refresh();
  }

  return (
    <AuthShell
      title={confirmationPending ? "Check your email" : "Create your account"}
      subtitle={confirmationPending ? "Open the confirmation link to finish creating your account." : "Your plan is ready in a few minutes."}
      panelTitle="Start with a plan that already knows the job."
      footer={
        <>
          Already have an account?{" "}
          <AuthLink href="/login">Sign in</AuthLink>
        </>
      }
    >
      {confirmationPending ? (
        <p role="status" className="text-[15px] leading-normal text-ink [overflow-wrap:anywhere]">
          Check {email} for your confirmation link.
        </p>
      ) : (
        <div className="space-y-6">
            {isNewUserPreview ? (
              <div className="flex items-start gap-2.5 rounded-inner bg-lemon-50 px-3.5 py-3">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-lemon-700" strokeWidth={2.25} aria-hidden="true" />
                <p className="min-w-0 text-xs leading-5 text-ink-muted">
                  <span className="font-bold text-ink">
                    New-user preview account.
                  </span>{" "}
                  Local review only — no auth email, no production record.
                </p>
              </div>
            ) : (
              <OAuthButtons next="/app/onboarding" />
            )}

            <AuthDivider label="or email" hidden={isNewUserPreview} />

            <form onSubmit={handleEmailSignup} noValidate className="space-y-4">
              {formError && (
                <p
                  className="flex items-start gap-2 rounded-inner border border-rose-100 bg-rose-50 px-3.5 py-2.5 text-sm leading-5 text-rose-700"
                  role="alert"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2.25} />
                  <span className="min-w-0">{formError}</span>
                </p>
              )}
              <AuthField
                ref={emailRef}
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
                trailing={
                  emailLooksRight ? (
                    <span className="flex size-11 items-center justify-center text-primary-700">
                      <CircleCheck className="size-5" strokeWidth={2} aria-hidden="true" />
                      <span className="sr-only">Email looks right</span>
                    </span>
                  ) : undefined
                }
              />
              <div>
                <PasswordField
                  ref={passwordRef}
                  id="password"
                  label="Password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (passwordError && !validatePassword(e.target.value)) setPasswordError(null);
                  }}
                  onBlur={() => setPasswordError(password ? validatePassword(password) : null)}
                  required
                  minLength={PASSWORD_MIN_LENGTH}
                  placeholder={`Min ${PASSWORD_MIN_LENGTH} characters`}
                  autoComplete="new-password"
                  aria-describedby={passwordError || error ? "password-error password-rules" : "password-rules"}
                  error={passwordError || error || undefined}
                />
                <PasswordChecklist id="password-rules" password={password} />
              </div>

              <Button type="submit" size="lg" className="w-full" loading={loading} disabled={!readyToSubmit}>
                {!loading && (
                  <UserPlus className="h-4 w-4 shrink-0" strokeWidth={2.25} />
                )}
                {isNewUserPreview ? "Create preview account" : "Create account"}
              </Button>
            </form>
        </div>
      )}
    </AuthShell>
  );
}
