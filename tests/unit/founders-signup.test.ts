import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/signup/route";
import { buildFoundersWelcomeEmail, sendFoundersWelcomeEmail } from "@/lib/email";
import { getSupabaseMarketingClient } from "@/lib/supabase-marketing";

vi.mock("@/lib/email", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/email")>()),
  sendFoundersWelcomeEmail: vi.fn(),
}));
vi.mock("@/lib/supabase-marketing", () => ({ getSupabaseMarketingClient: vi.fn() }));

const submit = (email: string, source = "founders-100") =>
  POST(new NextRequest("http://localhost/api/signup", {
    method: "POST",
    body: JSON.stringify({ email, firstName: "Taylor", source }),
  }));

function mockInserts(insert: (table: string, row: { email: string }) =>
  { error: { code: string } | null }) {
  vi.mocked(getSupabaseMarketingClient).mockReturnValue({
    from: (table: string) => ({ insert: (row: { email: string }) => insert(table, row) }),
  } as unknown as ReturnType<typeof getSupabaseMarketingClient>);
}

describe("Founders signup", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sends one welcome for concurrent submissions for the same normalized address", async () => {
    const rows = new Set<string>();
    mockInserts((table, row) => {
      const key = `${table}/${row.email}`;
      if (rows.has(key)) return { error: { code: "23505" } };
      rows.add(key);
      return { error: null };
    });
    const results = await Promise.all([submit(" Taylor@example.com "), submit("taylor@EXAMPLE.COM")]);
    for (const response of results) expect(await response.json()).toEqual({ success: true });
    expect(sendFoundersWelcomeEmail).toHaveBeenCalledTimes(1);
    expect(sendFoundersWelcomeEmail).toHaveBeenCalledWith({ email: "taylor@example.com" });
  });

  it("welcomes an existing general signup when they first join Founders", async () => {
    mockInserts(table => ({ error: table === "signups" ? { code: "23505" } : null }));
    expect((await submit("taylor@example.com")).status).toBe(200);
    expect(sendFoundersWelcomeEmail).toHaveBeenCalledOnce();
  });

  it("rejects malformed signup fields before writing to the database", async () => {
    const response = await POST(new NextRequest("http://localhost/api/signup", {
      method: "POST",
      body: JSON.stringify({ email: "taylor@example.com", firstName: {} }),
    }));
    expect(response.status).toBe(400);
    expect(getSupabaseMarketingClient).not.toHaveBeenCalled();
  });

  it("does not send a Founders welcome for a general signup", async () => {
    mockInserts(() => ({ error: null }));
    expect((await submit("taylor@example.com", "signup")).status).toBe(200);
    expect(sendFoundersWelcomeEmail).not.toHaveBeenCalled();
  });

  it("confirms the signup without promising an expired opening date in either email format", () => {
    const { html, text } = buildFoundersWelcomeEmail();
    for (const body of [html, text]) {
      expect(body).toContain("when Founders 100 access opens");
      expect(body).not.toMatch(/early May|June 30/i);
    }
  });
});
