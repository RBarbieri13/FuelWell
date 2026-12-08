// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

// The release gate signs in by label. A reset link labelled "Forgot? Reset it by email" made
// "Email" match two controls and stopped the TestFlight run (2026-12-07). Nothing else on the
// sign-in page may carry the word in its label.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));
vi.mock("next/image", () => ({
  default: ({ alt }: { alt: string }) => <span role="img" aria-label={alt} />,
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));
vi.mock("@/components/auth/preview-identity", () => ({ usePreviewIdentity: () => false }));

import LoginPage from "@/app/(auth)/login/page";

afterEach(cleanup);

describe("sign-in page labels the release gate selects", () => {
  it("has one control whose label contains Email, and it is the email field", () => {
    render(<LoginPage />);
    const matches = screen.getAllByLabelText(/email/i);
    expect(matches).toHaveLength(1);
    expect(matches[0].getAttribute("type")).toBe("email");
  });

  it("has one control labelled exactly Password, and one Sign in button", () => {
    render(<LoginPage />);
    expect(screen.getAllByLabelText("Password", { exact: true, selector: "input" })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: /sign in/i })).toHaveLength(1);
  });
});
