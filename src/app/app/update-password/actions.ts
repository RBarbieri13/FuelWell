"use server";

import { readAppIdentity } from "@/lib/app-identity";
import { AUTH_FAILURE } from "@/components/auth/auth-request";

export async function savePassword(expectedOwner: string, password: string) {
  if (typeof password !== "string" || password.length < 8) return "Enter a password with at least eight characters.";
  let identity: Awaited<ReturnType<typeof readAppIdentity>>;
  try {
    // An action is a POST to the page, so the proxy marks the request rather
    // than answering 503 when it cannot verify the session. readAppIdentity
    // honours that mark and throws; a failed lookup here throws as well.
    identity = await readAppIdentity();
  } catch {
    return "We could not confirm your account just now, so your password was not changed. Try again.";
  }
  if (identity.mode !== "authenticated" || identity.user.id !== expectedOwner) {
    return "Your session changed. Open a fresh password reset link.";
  }
  const { error } = await identity.supabase.auth.updateUser({ password });
  if (error?.name === "AuthRetryableFetchError") return AUTH_FAILURE.password;
  return error?.message ?? null;
}
