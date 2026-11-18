import "server-only";
import { createClient } from "@supabase/supabase-js";

/** Use only after the route authenticates the owner with its session client. */
export function createCoachServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Coach server storage is unavailable.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}
