import type { Metadata, Viewport } from "next";
import { FileText } from "lucide-react";
import { PublicInfoPage, PublicInfoSection } from "@/components/marketing/public-info-page";
import { TERMS_FOUNDERS_PRICING_SENTENCE } from "@/lib/campaign-copy";

export const metadata: Metadata = {
  title: "Terms of Service | FuelWell",
  description: "FuelWell Terms of Service.",
};

export const viewport: Viewport = { themeColor: "#f1f6f3" };

const sections = [
  {
    title: "Acceptance of Terms",
    content:
      "By accessing or using FuelWell, you agree to be bound by these Terms of Service. If you do not agree to these terms, please do not use our service.",
  },
  {
    title: "Description of Service",
    content:
      "FuelWell provides AI-powered nutrition coaching, meal planning, fitness programming, and progress tracking. The service is intended for informational and educational purposes and does not constitute medical advice.",
  },
  {
    title: "Account Registration",
    content:
      "You must provide accurate and complete information when creating an account. You are responsible for maintaining the security of your account credentials and for all activity that occurs under your account.",
  },
  {
    title: "Subscription & Billing",
    content:
      `FuelWell offers paid subscription plans. ${TERMS_FOUNDERS_PRICING_SENTENCE} Subscriptions auto-renew unless cancelled. You may cancel your subscription at any time from your account settings.`,
  },
  {
    title: "Health Disclaimer",
    content:
      "FuelWell is not a substitute for professional medical advice, diagnosis, or treatment. Always consult your physician or qualified health provider before starting any new diet, exercise program, or wellness regimen. FuelWell is designed to complement, not replace, professional guidance.",
  },
  {
    title: "Intellectual Property",
    content:
      "All content, features, and functionality of FuelWell are owned by FuelWell Health, Inc. and are protected by copyright, trademark, and other intellectual property laws.",
  },
  {
    title: "Limitation of Liability",
    content:
      'FuelWell is provided "as is" without warranties of any kind. We are not liable for any damages arising from your use of the service, including but not limited to health outcomes, data loss, or service interruptions.',
  },
  {
    title: "Changes to Terms",
    content:
      "We reserve the right to modify these terms at any time. Material changes will be communicated via email or in-app notification at least 30 days before taking effect.",
  },
];

export default function TermsPage() {
  return (
    <PublicInfoPage eyebrow="Terms" title="Terms of Service" description="Last updated: March 2026" icon={FileText}>
      {sections.map((section) => (
        <PublicInfoSection key={section.title} title={section.title}>
          <p>{section.content}</p>
        </PublicInfoSection>
      ))}
      <PublicInfoSection title="Questions">
        <p>
          Questions? Contact us at{" "}
          <a href="mailto:legal@fuelwellhealth.com" className="font-semibold text-primary-700 underline underline-offset-2 hover:text-primary-800">
            legal@fuelwellhealth.com
          </a>
        </p>
      </PublicInfoSection>
    </PublicInfoPage>
  );
}
