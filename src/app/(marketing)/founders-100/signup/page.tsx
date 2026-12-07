import type { Metadata } from "next";
import { PageIntro, Section } from "@/components/marketing/public-ui";
import { SignupForm } from "@/components/signup-form";
import { FOUNDERS_SIGNUP_OFFER_LINE, FOUNDERS_SIGNUP_SUCCESS_MESSAGE } from "@/lib/campaign-copy";

export const metadata: Metadata = {
  title: "Sign Up",
  description:
    "Join FuelWell and start building a healthier lifestyle with AI-powered nutrition and fitness coaching.",
};

export default function SignupPage() {
  const heading = "Claim Your Founders 100 Spot";
  const subheading = FOUNDERS_SIGNUP_OFFER_LINE;
  const submitLabel = "Claim My Spot";
  const successTitle = "Your Founders 100 spot is secured!";
  const successMessage = FOUNDERS_SIGNUP_SUCCESS_MESSAGE;

  return (
    <>
      <PageIntro align="center" title={heading} lede={subheading} />

      <Section className="pt-0 sm:pt-0">
        <SignupForm
          source="founders-100"
          submitLabel={submitLabel}
          successTitle={successTitle}
          successMessage={successMessage}
          showFoundersPricing
        />
        <p className="mx-auto mt-6 max-w-lg text-center text-[13px] text-ink-muted">
          By signing up, you agree to our Terms of Service and Privacy Policy.
        </p>
      </Section>
    </>
  );
}
