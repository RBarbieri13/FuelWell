"use client";

import { createContext, useContext, type ReactNode } from "react";
import { usePreviewOnboardingOverride } from "@/lib/preview-onboarding";
import { initialsFor } from "@/lib/initials";

export interface ShellIdentity {
  name: string;
  email: string;
}

const ShellIdentityContext = createContext<ShellIdentity>({ name: "", email: "" });

export function ShellIdentityProvider({ identity, children }: { identity: ShellIdentity; children: ReactNode }) {
  return <ShellIdentityContext.Provider value={identity}>{children}</ShellIdentityContext.Provider>;
}

/**
 * The name and email the shell resolved on the server. In sample mode a name
 * typed during setup wins, as it does on Profile and Settings.
 */
export function useShellIdentity() {
  const identity = useContext(ShellIdentityContext);
  const override = usePreviewOnboardingOverride();
  const name = override?.data?.displayName?.trim() || identity.name;
  return { name, email: identity.email, initials: initialsFor(name, identity.email) };
}
