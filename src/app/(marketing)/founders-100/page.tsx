import type { Metadata } from "next";
import { Founders100Content } from "./founders-100-content";
import { getSupabaseMarketingClient } from "@/lib/supabase-marketing";
import { FOUNDERS_META_DESCRIPTION } from "@/lib/campaign-copy";

export const metadata: Metadata = {
  title: "Founders 100",
  description: FOUNDERS_META_DESCRIPTION,
};

export const dynamic = "force-dynamic";

async function getSpotsClaimed(): Promise<number | null> {
  try {
    const { data, error } = await getSupabaseMarketingClient().rpc("founders_claimed_count");
    if (!error && Number.isSafeInteger(data) && data >= 0) return data;
  } catch {
    // The public page remains available when the database is unconfigured.
  }
  return null;
}

export default async function Founders100Page() {
  const spotsClaimed = await getSpotsClaimed();
  return <Founders100Content spotsClaimed={spotsClaimed} />;
}
