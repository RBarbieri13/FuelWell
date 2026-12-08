import { getSupabaseMarketingClient } from "@/lib/supabase-marketing";

export async function getSpotsClaimed(): Promise<number | null> {
  try {
    const { data, error } = await getSupabaseMarketingClient().rpc("founders_claimed_count");
    if (!error && Number.isSafeInteger(data) && data >= 0) return data;
  } catch {
    // The public page remains available when the database is unconfigured.
  }
  return null;
}
