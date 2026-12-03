import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/signup/route";
import { sendFoundersWelcomeEmail } from "@/lib/email";
import { createServiceClient } from "@/lib/supabase/service";

vi.mock("@/lib/email", () => ({ sendFoundersWelcomeEmail: vi.fn() }));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: vi.fn() }));

const capture = vi.fn();
const saveOutcome = vi.fn();
const submit = (body: string) => POST(new Request("http://localhost/api/signup", {
  method: "POST", body, headers: { "content-type": "application/json" },
}));
const signup = (email: string, source = "founders-100") => submit(JSON.stringify({ email, source, firstName: "Taylor" }));

describe("marketing signup", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-only");
    vi.mocked(createServiceClient).mockReturnValue({
      rpc: capture,
      from: () => ({ update: (outcome: unknown) => ({ eq: () => saveOutcome(outcome) }) }),
    } as unknown as ReturnType<typeof createServiceClient>);
    saveOutcome.mockResolvedValue({ error: null });
  });
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    "null", "[]", "123", "\"numeric\"", "{",
    JSON.stringify({ email: 42 }), JSON.stringify({ email: "abc" }),
    JSON.stringify({ email: "a@b.co", firstName: "x".repeat(101) }),
    JSON.stringify({ email: "a@b.co", lastName: {} }),
    JSON.stringify({ email: "a@b.co", source: "unknown" }),
    JSON.stringify({ email: "a@b.co", extra: true }), " ".repeat(4097),
  ])("rejects malformed input before creating clients (%#)", async raw => {
    expect((await submit(raw)).status).toBe(400);
    expect(createServiceClient).not.toHaveBeenCalled();
  });

  it("sends only for the transaction that inserted the new founder", async () => {
    capture.mockResolvedValueOnce({ data: { limited: false, delivery_id: "job1" } })
      .mockResolvedValueOnce({ data: { limited: false, delivery_id: null } });
    const results = await Promise.all([signup(" Taylor@example.com "), signup("TAYLOR@example.com")]);
    for (const response of results) expect(await response.json()).toEqual({ success: true });
    expect(capture).toHaveBeenCalledWith("capture_marketing_signup", expect.objectContaining({
      signup_email: "taylor@example.com", signup_name: "Taylor", signup_source: "founders-100",
      caller_hash: expect.stringMatching(/^[a-f0-9]{64}$/), recipient_hash: expect.stringMatching(/^[a-f0-9]{64}$/),
    }));
    expect(sendFoundersWelcomeEmail).toHaveBeenCalledExactlyOnceWith({ email: "taylor@example.com", deliveryId: "job1" });
    expect(saveOutcome).toHaveBeenCalledWith(expect.objectContaining({ state: "accepted" }));
  });

  it("keeps delivery failure separate from an accepted signup", async () => {
    capture.mockResolvedValue({ data: { limited: false, delivery_id: "job1" } });
    vi.mocked(sendFoundersWelcomeEmail).mockRejectedValue(new Error("offline"));
    expect((await signup("test@example.invalid")).status).toBe(200);
    expect(saveOutcome).toHaveBeenCalledWith(expect.objectContaining({ state: "failed" }));
  });

  it("returns retry timing when the shared quota is full", async () => {
    capture.mockResolvedValue({ data: { limited: true } });
    const response = await signup("test@example.invalid");
    expect(response.status).toBe(429);
    expect(Number(response.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(sendFoundersWelcomeEmail).not.toHaveBeenCalled();
  });

  it("continues to accept general signups", async () => {
    capture.mockResolvedValue({ data: { limited: false, delivery_id: null } });
    expect((await signup("test@example.invalid", "signup")).status).toBe(200);
    expect(sendFoundersWelcomeEmail).not.toHaveBeenCalled();
  });
});
