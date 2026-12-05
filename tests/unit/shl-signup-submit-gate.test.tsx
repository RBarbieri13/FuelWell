// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { signUp: async () => ({ data: {}, error: null }) } }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {}, replace: () => {} }),
  usePathname: () => "/signup",
  useSearchParams: () => new URLSearchParams(""),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));
vi.mock("@/components/auth/preview-identity", () => ({ usePreviewIdentity: () => false }));
vi.mock("@/components/auth/oauth-buttons", () => ({ OAuthButtons: () => null }));

import SignupPage from "@/app/(auth)/signup/page";

afterEach(() => cleanup());

describe("SHL-12 signup submit gate", () => {
  it("keeps Create account disabled until the email check and the length rule pass", () => {
    render(<SignupPage />);
    const submit = () => screen.getByRole("button", { name: "Create account" }) as HTMLButtonElement;
    expect(submit().disabled).toBe(true);

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "sam@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "seven77" } });
    expect(submit().disabled).toBe(true);

    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "eight888" } });
    expect(submit().disabled).toBe(false);

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "sam@" } });
    expect(submit().disabled).toBe(true);
  });
});
