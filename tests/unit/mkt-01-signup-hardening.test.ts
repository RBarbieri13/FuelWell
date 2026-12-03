import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/signup/route";
import { sendFoundersWelcomeEmail } from "@/lib/email";
import { createServiceClient } from "@/lib/supabase/service";

vi.mock("@/lib/email", () => ({ sendFoundersWelcomeEmail: vi.fn() }));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: vi.fn() }));

const capture = vi.fn();
const post = (body: BodyInit | null, headers: Record<string, string>) =>
  POST(new Request("http://localhost/api/signup", { method: "POST", body, headers, duplex: "half" } as RequestInit));
const json = { "content-type": "application/json" };
const withEmail = (email: string) => post(JSON.stringify({ email }), json);

describe("MKT-01.02 signup email shape", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-only");
    capture.mockResolvedValue({ data: { limited: false, delivery_id: null } });
    vi.mocked(createServiceClient).mockReturnValue({ rpc: capture } as unknown as ReturnType<typeof createServiceClient>);
  });
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    "a@b.co,c.d", "a@b.co;c@d.co", "<a@b.co>", "a@b..c", "a..b@c.co", ".a@b.co", "a.@b.co",
    "\"a\"@b.co", "a b@c.co", "a@b.co c@d.co", "Name <a@b.co>", "a@@b.co", "a@b", "a@b.c",
    "a@-b.co", "a@b-.co", "a@.b.co", "a@b.co.", "a@b.c0", `${"x".repeat(65)}@b.co`, "@b.co", "a@",
  ])("rejects %j with 400 and no service client", async email => {
    expect((await withEmail(email)).status).toBe(400);
    expect(createServiceClient).not.toHaveBeenCalled();
    expect(capture).not.toHaveBeenCalled();
  });

  it.each([
    "a@b.co", "first.last+tag@mail.example.com", "o'brien@example.org", "user_1@my-host.example.travel",
    "x@sub.domain.example.technology", "a@xn--bcher-kva.example", `${"x".repeat(64)}@example.com`,
  ])("still accepts %j", async email => {
    expect((await withEmail(email)).status).toBe(200);
    expect(capture).toHaveBeenCalledOnce();
  });
});

describe("MKT-01.04 signup content type and body bounds", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-only");
    vi.mocked(createServiceClient).mockReturnValue({ rpc: capture } as unknown as ReturnType<typeof createServiceClient>);
  });
  afterEach(() => vi.unstubAllEnvs());

  const valid = JSON.stringify({ email: "a@example.com" });
  const noDatabase = () => {
    expect(createServiceClient).not.toHaveBeenCalled();
    expect(capture).not.toHaveBeenCalled();
    expect(sendFoundersWelcomeEmail).not.toHaveBeenCalled();
  };

  it("rejects a text/plain simple cross-origin POST with 415", async () => {
    expect((await post(valid, { "content-type": "text/plain;charset=UTF-8" })).status).toBe(415);
    noDatabase();
  });

  it("rejects a missing content-type with 415", async () => {
    const response = await POST(new Request("http://localhost/api/signup", { method: "POST", body: new Blob([valid]) }));
    expect(response.status).toBe(415);
    noDatabase();
  });

  it("rejects form-encoded and near-miss types", async () => {
    for (const type of ["application/x-www-form-urlencoded", "application/jsonp", "multipart/form-data"]) {
      expect((await post(valid, { "content-type": type })).status).toBe(415);
    }
    noDatabase();
  });

  it("accepts application/json with a charset parameter", async () => {
    capture.mockResolvedValue({ data: { limited: false, delivery_id: null } });
    expect((await post(valid, { "content-type": "Application/JSON; charset=utf-8" })).status).toBe(200);
  });

  // Valid JSON and a schema-valid email, so the byte bound is the only reason to reject.
  const padded = (bytes: number) => valid + " ".repeat(bytes - valid.length);
  const chunked = (body: string) => new ReadableStream({
    start(controller) {
      const bytes = new TextEncoder().encode(body);
      for (let i = 0; i < bytes.length; i += 1024) controller.enqueue(bytes.slice(i, i + 1024));
      controller.close();
    },
  });

  it("accepts a padded body of exactly 4096 bytes", async () => {
    capture.mockResolvedValue({ data: { limited: false, delivery_id: null } });
    expect((await post(padded(4096), { ...json, "content-length": "4096" })).status).toBe(200);
    expect((await post(chunked(padded(4096)), json)).status).toBe(200);
    expect(capture).toHaveBeenCalledTimes(2);
  });

  describe("rejects a valid body that is one byte over the limit", () => {
    beforeEach(() => capture.mockResolvedValue({ data: { limited: false, delivery_id: null } }));

    it("with an honest content-length", async () => {
      const request = new Request("http://localhost/api/signup", {
        method: "POST", body: padded(4097), headers: { ...json, "content-length": "4097" },
      });
      expect(request.headers.get("content-length")).toBe("4097");
      expect((await POST(request)).status).toBe(400);
      noDatabase();
    });

    it("with a lying small content-length", async () => {
      expect((await post(padded(4097), { ...json, "content-length": "20" })).status).toBe(400);
      noDatabase();
    });

    it("chunked with no content-length", async () => {
      expect((await post(chunked(padded(4097)), json)).status).toBe(400);
      noDatabase();
    });
  });

  it.each([
    "null", "[]", "[{\"email\":\"a@example.com\"}]", "\"a@example.com\"", "12345", "\"12345\"", "true",
    "{}", "{\"unexpected\":1}", "{\"email\":\"a@example.com\",\"__proto__\":{\"x\":1}}",
    "{\"email\":[\"a@example.com\"]}", "{\"email\":{\"a\":1}}", "",
  ])("keeps %j a controlled 400", async raw => {
    expect((await post(raw, json)).status).toBe(400);
    noDatabase();
  });
});
