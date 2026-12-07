import type { Metadata } from "next";
import { Founders100Content } from "./founders-100-content";
import { getSpotsClaimed } from "./spots-claimed";
import { FOUNDERS_META_DESCRIPTION } from "@/lib/campaign-copy";

export const metadata: Metadata = {
  title: "Founders 100",
  description: FOUNDERS_META_DESCRIPTION,
};

export const dynamic = "force-dynamic";

export default async function Founders100Page() {
  const spotsClaimed = await getSpotsClaimed();
  return <Founders100Content spotsClaimed={spotsClaimed} />;
}
