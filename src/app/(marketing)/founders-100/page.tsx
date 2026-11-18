import type { Metadata } from "next";
import { Founders100Content } from "./founders-100-content";
import { getSupabaseMarketingClient } from "@/lib/supabase-marketing";

export const metadata: Metadata = {
  title: "Founders 100",
  description:
    "Become one of the first 100 members shaping FuelWell. Lifetime pricing, early access, and direct feedback with the founders.",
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
