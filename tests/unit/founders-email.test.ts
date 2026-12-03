import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FOUNDERS_ACCESS_NOTICE, LAUNCH_STATUS_LINE } from "@/lib/campaign-copy";
import { buildFoundersWelcomeEmail, sendFoundersWelcomeEmail } from "@/lib/email";

const { send } = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("resend", () => ({ Resend: class { emails = { send }; } }));

describe("Founders welcome email", () => {
  beforeEach(() => {
    send.mockReset().mockResolvedValue({ error: null });
    vi.stubEnv("RESEND_API_KEY", "local-fixture");
    vi.stubEnv("FOUNDERS_EMAIL_FROM", "Team <team@example.invalid>");
    vi.stubEnv("FOUNDERS_EMAIL_REPLY_TO", "");
    vi.stubEnv("FOUNDERS_EMAIL_CC", "");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("renders an undated opening notice in both formats", () => {
    const { html, text, subject } = buildFoundersWelcomeEmail();
    expect({ subject, html, text }).toMatchSnapshot();
    for (const body of [html, text]) {
      expect(body).toContain("when Founders 100 access opens");
      expect(body).not.toMatch(/early May|June 30/i);
    }
  });

  it("pins the shared campaign copy that the pages and email read", () => {
    expect({ LAUNCH_STATUS_LINE, FOUNDERS_ACCESS_NOTICE }).toMatchInlineSnapshot(`
      {
        "FOUNDERS_ACCESS_NOTICE": "We’ll email you when Founders 100 access opens.",
        "LAUNCH_STATUS_LINE": "Founders 100 spots are open — lock in your spot now",
      }
    `);
  });

  it("only addresses the signup recipient by default", async () => {
    await sendFoundersWelcomeEmail({ email: "member@example.invalid", deliveryId: "job" });
    expect(send).toHaveBeenCalledWith(expect.objectContaining({
      from: "Team <team@example.invalid>", to: "member@example.invalid", cc: undefined, replyTo: undefined,
    }), { idempotencyKey: "founders-welcome/job" });
  });

  it("honors configured reply-to and deduplicates the recipient and CCs", async () => {
    vi.stubEnv("FOUNDERS_EMAIL_REPLY_TO", "help@example.invalid");
    vi.stubEnv("FOUNDERS_EMAIL_CC", "One@example.invalid, member@example.invalid,one@example.invalid");
    await sendFoundersWelcomeEmail({ email: "member@example.invalid", deliveryId: "job" });
    expect(send.mock.calls[0][0]).toMatchObject({ cc: ["one@example.invalid"], replyTo: "help@example.invalid" });
  });

  it("requires a configured sender", async () => {
    vi.stubEnv("FOUNDERS_EMAIL_FROM", "");
    await expect(sendFoundersWelcomeEmail({ email: "member@example.invalid", deliveryId: "job" })).rejects.toThrow();
    expect(send).not.toHaveBeenCalled();
  });
});
