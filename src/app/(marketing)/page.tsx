import { HOME_OFFER_LINE, LAUNCH_STATUS_LINE } from "@/lib/campaign-copy";
import { SITE_LINKS } from "@/components/marketing/public-ui";
import { HomeContent } from "./_components/home-content";

export default function HomePage() {
  return <HomeContent links={SITE_LINKS} offerLine={HOME_OFFER_LINE} statusLine={LAUNCH_STATUS_LINE} />;
}
