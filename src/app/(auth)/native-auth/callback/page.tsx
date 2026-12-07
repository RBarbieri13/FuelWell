"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { AUTH_FAILURE, runAuthRequest } from "@/components/auth/auth-request";
import { parseNativeAuthCallback } from "@/components/auth/native-oauth-bridge";
import { buttonBaseStyles, buttonSizeStyles, buttonVariantStyles } from "@/components/ui/button";
import { Logo } from "@/components/ui/logo";
import { cn } from "@/lib/utils/cn";

export default function NativeAuthCallbackPage() {
  const [message, setMessage] = useState("Finishing secure sign in…");

  useEffect(() => {
    let isActive = true;

    async function finishSignIn() {
      const { code, providerError, next } = parseNativeAuthCallback(window.location.search);

      if (providerError || !code) {
        await Promise.resolve();
        if (isActive) {
          setMessage(providerError ?? "The sign-in callback was incomplete. Please try again.");
        }
        return;
      }

      const { message: failed } = await runAuthRequest(
        () => createClient().auth.exchangeCodeForSession(code),
        AUTH_FAILURE.signIn,
      );
      if (!isActive) return;
      if (failed) {
        setMessage("FuelWell could not finish sign in. Please try again.");
        return;
      }
      window.location.replace(next);
    }

    void finishSignIn();
    return () => {
      isActive = false;
    };
  }, []);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-page p-6">
      <Logo size="md" href="" />
      <section className="w-full max-w-md rounded-card border border-hairline bg-surface p-6 text-center shadow-e2">
        <h1 className="type-sheet-title text-ink">FuelWell sign in</h1>
        <p className="mt-2 text-sm leading-normal text-ink-muted" role="status">
          {message}
        </p>
        {message !== "Finishing secure sign in…" && (
          <Link
            className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.md, "mt-5")}
            href="/login"
          >
            Back to sign in
          </Link>
        )}
      </section>
    </main>
  );
}
