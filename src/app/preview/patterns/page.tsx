import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { isPreviewHost } from "@/lib/preview-session";
import { PatternsGallery } from "./patterns-gallery";

export const metadata: Metadata = {
  title: "Pattern gallery",
  robots: { index: false, follow: false },
};

export default async function PatternsPage() {
  const host = (await headers()).get("host");
  if (!isPreviewHost(host)) notFound();
  return <PatternsGallery />;
}
