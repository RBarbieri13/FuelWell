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
  PasswordField,
} from "@/components/auth/auth-shell";
import { cn } from "@/lib/utils/cn";
import {
  emailProblem,
  PASSWORD_MIN_LENGTH,
  passwordRules,
  passwordStrength as scorePassword,
} from "@/lib/auth-validation";
import { Check, CircleCheck, ShieldCheck, UserPlus } from "lucide-react";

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
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [isNewUserPreview, setIsNewUserPreview] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const strength = scorePassword(password);
  const rules = passwordRules(password);
  const emailLooksRight = email.length > 0 && !emailProblem(email);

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

    if (isNewUserPreview) {
      try {
        window.localStorage.removeItem(ONBOARDING_STORAGE_KEY);
        window.localStorage.setItem(PREVIEW_KIND_STORAGE_KEY, "new-user");
      } catch {
        // Preview still works; intake just won't persist if storage is blocked.
      }
      router.push("/app/onboarding?preview=new-user&reset=1");
      return;
    }

    const supabase = createClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/callback?next=/app/onboarding`,
      },
    });

    if (error) {
      setError(error.message);
      setLoading(false);
      return;
    }

    if (!data.session) {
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
          <AuthLink href="/login">Log in</AuthLink>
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
                {/* Only the length rule gates Create account; number and case
                    raise the meter so a stronger choice is visible, not forced. */}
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
                  <ul id="password-rules" className="space-y-1" aria-live="polite">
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
              </div>

              <Button type="submit" size="lg" className="w-full" loading={loading}>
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
