// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PhotoEstimateReview } from "@/components/log/photo-estimate-review";

const usable = { enabled: true, candidates: [], reviewRequired: true, sourceNote: "AI photo estimate." };
const fallback = { enabled: false, candidates: [], reviewRequired: true, sourceNote: "Photo analysis is temporarily unavailable." };
const json = (status: number, body: object) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let fetchMock: ReturnType<typeof vi.fn>;
const keys = () => fetchMock.mock.calls.map(([, init]) => (init as RequestInit & { headers: Record<string, string> }).headers["idempotency-key"]);

async function estimateTwice(first: Response, second: Response) {
  fetchMock.mockResolvedValueOnce(first).mockResolvedValueOnce(second);
  render(<PhotoEstimateReview mealWord="lunch" leftBefore={null} onAddItems={() => {}} onSearch={() => {}} />);
  fireEvent.change(screen.getByLabelText("Describe visible foods"), { target: { value: "chicken breast" } });
  const button = screen.getByRole("button", { name: /Estimate draft/i });
  fireEvent.click(button);
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
  await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  fireEvent.click(button);
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  return keys();
}

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("SEC-06.02 the photo client starts a new attempt after a response that is not a usable estimate", () => {
  it.each([
    ["a fallback with no photo analysis (202)", json(202, fallback)],
    ["a duplicate refusal (409)", json(409, { error: "This photo was already sent. Choose it again to retry.", budgetExceeded: false })],
    ["a rate refusal (429)", json(429, { error: "Too many Coach requests. Try again in a minute.", budgetExceeded: false })],
    ["a server error (503)", json(503, { error: "Photo analysis is temporarily unavailable. Try again later." })],
  ])("sends a new request key after %s", async (_label, first) => {
    const [a, b] = await estimateTwice(first, json(200, usable));
    expect(a).toMatch(/^[0-9a-f-]{36}$/);
    expect(b).toMatch(/^[0-9a-f-]{36}$/);
    expect(b).not.toBe(a);
  });

  it("keeps the request key after a usable photo estimate, so a repeat tap cannot pay twice", async () => {
    const [a, b] = await estimateTwice(json(200, usable), json(409, { error: "x", budgetExceeded: false }));
    expect(b).toBe(a);
  });
});
