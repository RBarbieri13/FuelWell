import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { IDENTITY_UNAVAILABLE_HEADER } from "@/lib/api-identity";
import { makeSnapshot } from "./helpers";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  requestHeaders: new Headers(),
  providerStream: vi.fn(),
  ensureConversation: vi.fn(),
  loadRecentMessages: vi.fn(),
  loadCoachKnowledge: vi.fn(),
  saveMessages: vi.fn(),
  snapshot: vi.fn(),
  rpc: vi.fn(),
}));

// A preview-enabled host: a failed lookup must not fall through to the sample session there.
vi.mock("@/lib/preview-session", () => ({ hasSupabaseConfig: () => true, isPreviewHost: () => true }));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => mocks.requestHeaders) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getUser: mocks.getUser } }) }));
vi.mock("@anthropic-ai/sdk", () => ({ default: class { messages = { stream: mocks.providerStream }; } }));
vi.mock("@/lib/coach/service-client", () => ({ createCoachServiceClient: () => ({ rpc: mocks.rpc }) }));
vi.mock("@/lib/coach/server-snapshot", () => ({ loadCoachDaySnapshot: mocks.snapshot }));
vi.mock("@/lib/coach/persistence", () => ({
  ensureConversation: mocks.ensureConversation,
  loadRecentMessages: mocks.loadRecentMessages,
  loadCoachKnowledge: mocks.loadCoachKnowledge,
  saveMessages: mocks.saveMessages,
  insertSupabaseAudit: vi.fn(),
  persistCoachKnowledge: vi.fn(),
  saveCoachUploadedArtifacts: vi.fn(),
}));

beforeAll(async () => { await import("@/app/api/coach/turn/route"); }, 60_000);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requestHeaders = new Headers({ host: "preview.fuelwell.test" });
  process.env.ANTHROPIC_API_KEY = "configured-for-test";
});

// A body a preview session would be served from, so falling through to it would stream a reply.
const turn = async () => {
  const { POST } = await import("@/app/api/coach/turn/route");
  return POST(new Request("https://preview.fuelwell.test/api/coach/turn", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: "what should I eat?" }], snapshot: makeSnapshot() }),
  }));
};

describe("DAT-09.01 coach/turn POST when the identity lookup fails", () => {
  it.each([
    ["the auth server fails the lookup", () => mocks.getUser.mockResolvedValue({ data: { user: null }, error: new Error("identity unavailable") })],
    ["the lookup throws", () => mocks.getUser.mockRejectedValue(new TypeError("fetch failed"))],
    ["the proxy marks identity unavailable", () => mocks.requestHeaders.set(IDENTITY_UNAVAILABLE_HEADER, "unavailable")],
  ])("answers 503 and reads nothing when %s", async (_name, arrange) => {
    arrange();
    const response = await turn();

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({ error: "Account verification is unavailable." });
    for (const name of ["ensureConversation", "loadRecentMessages", "loadCoachKnowledge", "saveMessages", "snapshot", "providerStream", "rpc"] as const) {
      expect(mocks[name], name).not.toHaveBeenCalled();
    }
  });
});
