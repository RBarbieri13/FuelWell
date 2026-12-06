import type { Metadata, Viewport } from "next";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { V2_SITE_LINKS } from "@/components/marketing/public-ui";

export const viewport: Viewport = { themeColor: "#f1f6f3" };

export const metadata: Metadata = {
  title: {
    default: "FuelWell V2 — AI-Powered Nutrition & Fitness Coaching",
    template: "%s | FuelWell V2",
  },
  description:
    "Your AI-powered wellness coach — redesigned with a fresh visual language.",
};

export default function V2Layout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="flex min-h-screen flex-col bg-page text-ink antialiased">
      <Navbar links={V2_SITE_LINKS} />
      <main className="flex-1">{children}</main>
      <Footer links={V2_SITE_LINKS} />
    </div>
  );
}
