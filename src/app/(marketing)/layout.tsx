import type { Metadata, Viewport } from "next";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";

export const viewport: Viewport = { themeColor: "#f1f6f3" };

export const metadata: Metadata = {
  metadataBase: new URL("https://fuelwellhealth.com"),
  title: {
    default: "FuelWell — AI-Powered Nutrition & Fitness Coaching",
    template: "%s | FuelWell",
  },
  description:
    "Your AI-powered wellness coach for smarter food choices, adaptive workouts, real-time progress tracking, and sustainable habits that actually fit your life.",
  keywords: [
    "AI fitness coach",
    "nutrition coaching",
    "macro tracking",
    "meal planning",
    "adaptive workouts",
    "FuelWell",
  ],
  openGraph: {
    title: "FuelWell — Fuel Well, Feel Well",
    description:
      "AI-powered nutrition and fitness coaching that adapts to your life.",
    type: "website",
    images: [{ url: "/brand/fuelwell-social-card.png", width: 1200, height: 630, alt: "FuelWell Health" }],
  },
};

export default function MarketingLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="flex min-h-screen flex-col bg-page text-ink antialiased">
      <Navbar />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );
}
