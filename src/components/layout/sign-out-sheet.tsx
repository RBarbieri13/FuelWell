"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { useSessionOwner } from "@/components/auth/preview-identity";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { clearUserScopedIdentityCaches } from "@/lib/profile-preferences";
import { clearPreferencesForUser } from "@/lib/use-preferences";
import { createClient } from "@/lib/supabase/client";
import { beginSignOut, endSignOut } from "./signing-out";

/** Solid coral pill: the one place a destructive action is the primary one. */
export const dangerFillClass =
  "bg-accent-700 text-white hover:bg-accent-700/90 active:bg-accent-700/90 disabled:bg-accent-700/50";

/**
 * One sign-out confirm for the account sheet, Settings and Profile (SHL-14).
 * The sample account has no session to end, so confirming there returns to
 * Today, as the old Settings and Profile buttons did.
 */
export function useSignOut({ preview = false }: { preview?: boolean } = {}) {
  const router = useRouter();
  const owner = useSessionOwner();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
    if (preview) {
      setOpen(false);
      router.push("/app/dashboard");
      return;
    }
    setSigningOut(true);
    // The account the server resolved for this page, so the clear cannot be
    // skipped by a lookup that fails.
    if (owner) {
      beginSignOut(owner);
      clearUserScopedIdentityCaches(owner);
      clearPreferencesForUser(owner);
    }
    try {
      await createClient().auth.signOut();
    } catch (error) {
      endSignOut();
      setSigningOut(false);
      throw error;
    }
    setOpen(false);
    router.push("/login");
    router.refresh();
  }

  const signOutSheet = (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!signingOut) setOpen(next);
      }}
      eyebrow={<span className="text-accent-700">Sign out</span>}
      title="Sign out on this device?"
      description={
        preview
          ? "This is the sample account, so nothing is signed in. Sample changes stay on this device."
          : "Your logs, plan and coach history stay in your account. Sign back in any time."
      }
      closeLabel="Close sign out"
      actions={
        <>
          <Button size="lg" onClick={signOut} loading={signingOut} className={dangerFillClass}>
            {!signingOut && <LogOut className="size-4" strokeWidth={2.4} aria-hidden="true" />}
            {signingOut ? "Signing out…" : "Sign out"}
          </Button>
          <Button size="lg" variant="secondary" onClick={() => setOpen(false)} disabled={signingOut}>
            Stay signed in
          </Button>
        </>
      }
    />
  );

  return { requestSignOut: () => setOpen(true), signingOut, signOutSheet };
}
