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

describe("MKT-01.02 internationalised signup email", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-only");
    capture.mockResolvedValue({ data: { limited: false, delivery_id: null } });
    vi.mocked(createServiceClient).mockReturnValue({ rpc: capture } as unknown as ReturnType<typeof createServiceClient>);
  });
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    "jos\u00e9@example.com", "jose\u0301@example.com", "user@b\u00fccher.de", "\u00fc.ber@b\u00fccher.example",
    "\u7528\u6237@\u4f8b\u5b50.\u5e7f\u544a", "\u0438\u0432\u0430\u043d@\u043f\u0440\u0438\u043c\u0435\u0440.\u0440\u0444",
    "\u00c9MILE@EXAMPLE.COM",
  ])("accepts %j", async email => {
    expect((await withEmail(email)).status).toBe(200);
    expect(capture).toHaveBeenCalledOnce();
  });

  it.each([
    "jos\u00e9@b\u00fccher.de,x@y.co", "jos\u00e9@b\u00fccher.de;x@y.co", "<jos\u00e9@example.com>",
    "\"jos\u00e9\"@example.com", "jos \u00e9@example.com", "jos\u00e9@b\u00fccher..de", "jos\u00e9..x@example.com",
    ".jos\u00e9@example.com", "jos\u00e9.@example.com", "jos\u00e9@.b\u00fccher.de", "jos\u00e9@b\u00fccher.de.",
    "jos\u00e9@@b\u00fccher.de", "jos\u00e9@b\u00fccher@de.de", "jo\u200bs\u00e9@example.com", "jos\u00e9\u0000@example.com",
    "jos\u00e9\r\nbcc@example.com", "jos\u00e9@b\u00fccher\n.de", "jos\u00e9\u2028@example.com", "jos\u00e9\uff0cx@example.com",
    "jos\u00e9\u00ab@example.com", "jos\u00e9@b\u00fccher.d\u00e90", "jos\u00e9@-b\u00fccher.de",
    "a\ufe0f@example.com", "a\u034f@example.com", "jos\u00e9@b\u00fc\u00adcher.de",
  ])("rejects %j with 400 and no service client", async email => {
    expect((await withEmail(email)).status).toBe(400);
    expect(createServiceClient).not.toHaveBeenCalled();
    expect(capture).not.toHaveBeenCalled();
  });

  it("stores the NFD and NFC spellings of one address as one value", async () => {
    expect((await withEmail("jose\u0301@example.com")).status).toBe(200);
    expect((await withEmail("Jos\u00e9@example.com")).status).toBe(200);
    const [first, second] = capture.mock.calls.map(([, args]) => args);
    expect(first.signup_email).toBe("jos\u00e9@example.com");
    expect(second.signup_email).toBe(first.signup_email);
    expect(second.recipient_hash).toBe(first.recipient_hash);
  });

  it.each([
    "\uff41@example.com", "a@\uff45xample.com", "\uff41\uff42\uff43@\uff45\uff58\uff41\uff4d\uff50\uff4c\uff45.\uff43\uff4f\uff4d",
    "\ufb01le@example.com", "a\u00b2@example.com", "\u0301a@example.com", "a.\u0301b@example.com",
  ])("rejects compatibility characters and a leading combining mark in %j with 400", async email => {
    expect((await withEmail(email)).status).toBe(400);
    expect(createServiceClient).not.toHaveBeenCalled();
    expect(capture).not.toHaveBeenCalled();
  });

  it("checks a long adversarial address quickly", async () => {
    const started = performance.now();
    expect((await withEmail(`${"\u00e9.".repeat(30)}@${"b\u00fc-".repeat(800)}`)).status).toBe(400);
    expect(performance.now() - started).toBeLessThan(200);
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
