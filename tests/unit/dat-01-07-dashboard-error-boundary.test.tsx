// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh, push: vi.fn(), replace: vi.fn() }),
}));

const { default: DashboardError } = await import("@/app/app/dashboard/error");

afterEach(() => {
  cleanup();
  refresh.mockClear();
});

describe("dashboard segment error boundary", () => {
  it("shows the unavailable card instead of the default error page, with no numbers", () => {
    render(<DashboardError error={new Error("meals read failed")} retry={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Today is unavailable" })).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("could not load your targets and totals");
    expect(document.body.textContent).not.toMatch(/\d/);
    expect(document.body.textContent).not.toContain("meals read failed");
  });

  it("Try again calls the boundary retry, which re-fetches and clears the boundary", async () => {
    const retry = vi.fn();
    render(<DashboardError error={new Error("meals read failed")} retry={retry} />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Try again" })); });
    expect(retry).toHaveBeenCalledTimes(1);
    expect(refresh).not.toHaveBeenCalled();
  });
});
