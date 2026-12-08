// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));
vi.mock("next/image", () => ({
  default: ({ alt }: { alt: string }) => <span role="img" aria-label={alt} />,
}));

import { AuthShell } from "@/components/auth/auth-shell";

const SAFARI_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const IOS_APP_UA = `${SAFARI_UA} FuelWell-iOS-App`;

function renderShell(userAgent: string) {
  vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue(userAgent);
  return render(
    <AuthShell title="Welcome back" subtitle="Sign in." panelTitle="Your nutrition, simplified.">
      <p>form</p>
    </AuthShell>,
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("AuthShell inside the iPhone app", () => {
  it("renders no link to the marketing home", () => {
    const { container, queryAllByText } = renderShell(IOS_APP_UA);
    expect(container.querySelectorAll('a[href="/"]')).toHaveLength(0);
    expect(queryAllByText("Home")).toHaveLength(0);
    expect(container.querySelector('a[aria-label="FuelWell home"]')).toBeNull();
  });

  it("keeps the Home links and the logo link in a normal browser", () => {
    const { container, getAllByText } = renderShell(SAFARI_UA);
    expect(getAllByText("Home").length).toBeGreaterThan(0);
    expect(container.querySelectorAll('a[href="/"]').length).toBeGreaterThan(0);
    expect(container.querySelector('a[aria-label="FuelWell home"]')).not.toBeNull();
  });
});
