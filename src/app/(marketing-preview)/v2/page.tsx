import { HOME_OFFER_LINE, LAUNCH_STATUS_LINE } from "@/lib/campaign-copy";
import { V2_SITE_LINKS } from "@/components/marketing/public-ui";
import { HomeContent } from "@/app/(marketing)/_components/home-content";

export default function V2HomePage() {
  return <HomeContent links={V2_SITE_LINKS} offerLine={HOME_OFFER_LINE} statusLine={LAUNCH_STATUS_LINE} />;
}
