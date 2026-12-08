import type { Metadata } from "next";
import { V2_SITE_LINKS } from "@/components/marketing/public-ui";
import { Founders100Content } from "@/app/(marketing)/founders-100/founders-100-content";
import { getSpotsClaimed } from "@/app/(marketing)/founders-100/spots-claimed";
import { FOUNDERS_META_DESCRIPTION } from "@/lib/campaign-copy";

export const metadata: Metadata = {
  title: "Founders 100",
  description: FOUNDERS_META_DESCRIPTION,
};

export const dynamic = "force-dynamic";

export default async function V2Founders100Page() {
  const spotsClaimed = await getSpotsClaimed();
  return <Founders100Content spotsClaimed={spotsClaimed} links={V2_SITE_LINKS} />;
}
