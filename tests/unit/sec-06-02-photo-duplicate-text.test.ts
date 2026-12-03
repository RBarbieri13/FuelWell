import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  estimateFromImage: vi.fn(),
}));

vi.mock("@/lib/coach/photo-network-limit", () => ({ checkPhotoNetworkLimit: async () => undefined }));
vi.mock("@/lib/food/photo-estimate", () => ({ estimateFromDescription: () => [], estimateFromImage: mocks.estimateFromImage }));
vi.mock("@/lib/preview-session", () => ({ hasSupabaseConfig: () => true }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));

import { MeteringError } from "@/lib/coach/paid-usage";
import { POST } from "@/app/api/food/photo-estimate/route";

const post = () => new Request("https://fuelwell.test/api/food/photo-estimate", {
  method: "POST",
  headers: { "Content-Type": "application/json", "idempotency-key": "0b0e8f3e-6d0f-4c56-9a43-3f6a2d0c1b11" },
  body: JSON.stringify({ imageDataUrl: "data:image/png;base64,aaaa" }),
});

beforeEach(() => {
  vi.stubEnv("PHOTO_LOGGING_ENABLED", "true");
  mocks.createClient.mockResolvedValue({ auth: { getUser: async () => ({ data: { user: { id: "user-1" } }, error: null }) } });
});
afterEach(() => vi.unstubAllEnvs());

describe("SEC-06.02 the photo route explains a reused request key in its own words", () => {
  it("tells the member to choose the photo again, not to check a saved history the photo route does not have", async () => {
    mocks.estimateFromImage.mockRejectedValue(new MeteringError("duplicate"));
    const response = await POST(post());
    expect(response.status).toBe(409);
    const body = await response.json() as { error: string; budgetExceeded: boolean };
    expect(body).toEqual({ error: "This photo was already sent. Choose it again to retry.", budgetExceeded: false });
    expect(body.error).not.toMatch(/saved history/i);
  });

  it.each(["rate", "budget", "ineligible", "unavailable"] as const)("keeps the shared wording for %s", async (reason) => {
    const error = new MeteringError(reason);
    mocks.estimateFromImage.mockRejectedValue(error);
    const response = await POST(post());
    expect(response.status).toBe(error.status);
    expect(await response.json()).toEqual({ error: error.message, budgetExceeded: reason === "budget" });
  });
});
