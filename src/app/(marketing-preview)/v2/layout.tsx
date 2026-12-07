import type { Metadata, Viewport } from "next";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { V2_SITE_LINKS } from "@/components/marketing/public-ui";

export const viewport: Viewport = { themeColor: "#f1f6f3" };

// The same tab titles as the main site: /v2 keeps its routes but is not a second brand (re-audit B13).
export const metadata: Metadata = {
  title: {
    default: "FuelWell — AI-Powered Nutrition & Fitness Coaching",
    template: "%s | FuelWell",
  },
  description:
    "Your AI-powered wellness coach for smarter food choices, adaptive workouts, real-time progress tracking, and sustainable habits that actually fit your life.",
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
