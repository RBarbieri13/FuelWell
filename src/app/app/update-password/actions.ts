"use server";

import { createClient } from "@/lib/supabase/server";

export async function savePassword(expectedOwner: string, password: string) {
  if (typeof password !== "string" || password.length < 8) return "Enter a password with at least eight characters.";
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || user.id !== expectedOwner) return "Your session changed. Open a fresh password reset link.";
  const { error } = await supabase.auth.updateUser({ password });
  return error?.message ?? null;
}
