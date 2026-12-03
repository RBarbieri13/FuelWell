import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthSessionMissingError } from "@supabase/supabase-js";

const page = vi.hoisted(() => ({ headers: new Headers(), getUser: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => page.headers }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getUser: page.getUser } }) }));

import { IDENTITY_UNAVAILABLE_HEADER } from "@/lib/api-identity";
import { readAppIdentity, resolveAppIdentity } from "@/lib/app-identity";

// After a failed refresh the proxy hides the session from the page, so a page
// that looked the session up itself would see none. The lookup here answers
// exactly that: only the forwarded header stands between the visitor and the
// sample session or a redirect to /login.
const hosts: Array<[string, Record<string, string>, string, string]> = [
  ["a preview deployment", { VERCEL_ENV: "preview", FUELWELL_PREVIEW_MODE: "1" }, "fuelwell-preview.vercel.app", "preview"],
  ["a local preview host", { VERCEL_ENV: "" }, "localhost:3000", "preview"],
  ["a production host", { VERCEL_ENV: "production" }, "fuelwell.app", "anonymous"],
];

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://localhost:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
  page.getUser.mockReset();
  page.getUser.mockResolvedValue({ data: { user: null }, error: new AuthSessionMissingError() });
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe.each(hosts)("a page on %s", (_name, env, host, modeWithNoSession) => {
  beforeEach(() => {
    Object.entries(env).forEach(([name, value]) => vi.stubEnv(name, value));
  });

  it("resolves a visitor with no session as usual when the proxy sent no header", async () => {
    page.headers = new Headers({ host });
    await expect(readAppIdentity()).resolves.toEqual({ mode: modeWithNoSession });
  });

  it.each(["1", "", "true", "SIGN-IN"])("throws when the proxy forwarded the unavailable header as %j", async (value) => {
    page.headers = new Headers({ host, [IDENTITY_UNAVAILABLE_HEADER]: value });
    const outcome = await readAppIdentity().then((identity) => identity.mode, (error: unknown) => error);
    expect(outcome).toBeInstanceOf(Error);
    expect((outcome as Error).message).toMatch(/identity is unavailable/i);
    // The proxy's lookup just failed: the page does not repeat it.
    expect(page.getUser).not.toHaveBeenCalled();
  });

  it("does not send the visitor to /login or into the sample session", async () => {
    page.headers = new Headers({ host, [IDENTITY_UNAVAILABLE_HEADER]: "1" });
    await expect(resolveAppIdentity()).rejects.toThrow(/identity is unavailable/i);
  });
});
