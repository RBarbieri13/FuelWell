import { beforeEach, describe, expect, it, vi } from "vitest";
import { IDENTITY_UNAVAILABLE_HEADER } from "@/lib/api-identity";
import { savePassword } from "@/app/app/update-password/actions";

const { getUser, updateUser, requestHeaders } = vi.hoisted(() => ({
  getUser: vi.fn(),
  updateUser: vi.fn(),
  requestHeaders: { current: new Headers() },
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: () => ({ auth: { getUser, updateUser } }) }));
vi.mock("next/headers", () => ({ headers: async () => requestHeaders.current }));
vi.mock("@/lib/preview-session", () => ({ hasSupabaseConfig: () => true, isPreviewHost: () => true }));

const PASSWORD = "unit-test-password";
const UNCONFIRMED = /could not confirm your account.*not changed.*Try again/;

beforeEach(() => {
  vi.resetAllMocks();
  requestHeaders.current = new Headers({ host: "localhost:3000" });
  updateUser.mockResolvedValue({ error: null });
});

describe("DAT-09.01 password change action", () => {
  it.each([
    ["a network failure", Object.assign(new Error("fetch failed"), { name: "AuthRetryableFetchError", status: 0 })],
    ["an auth server 500", Object.assign(new Error("boom"), { name: "AuthApiError", status: 500 })],
    ["a rate limit", Object.assign(new Error("slow down"), { name: "AuthApiError", status: 429 })],
  ])("changes nothing and asks for a retry when the lookup fails with %s", async (_label, error) => {
    getUser.mockResolvedValue({ data: { user: null }, error });
    expect(await savePassword("owner", PASSWORD)).toMatch(UNCONFIRMED);
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("changes nothing when the lookup throws", async () => {
    getUser.mockRejectedValue(new TypeError("fetch failed"));
    expect(await savePassword("owner", PASSWORD)).toMatch(UNCONFIRMED);
    expect(updateUser).not.toHaveBeenCalled();
  });

  // After a failed refresh the proxy hides the session cookie from the action
  // and marks the request. Without the mark this would read as signed out.
  it("changes nothing when the proxy marked identity as unavailable, without a second lookup", async () => {
    requestHeaders.current.set(IDENTITY_UNAVAILABLE_HEADER, "1");
    getUser.mockResolvedValue({ data: { user: null }, error: { name: "AuthSessionMissingError" } });
    const message = await savePassword("owner", PASSWORD);
    expect(message).toMatch(UNCONFIRMED);
    expect(message).not.toMatch(/session changed/);
    expect(getUser).not.toHaveBeenCalled();
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("tells a signed-out caller and another account that the session changed", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { name: "AuthSessionMissingError" } });
    expect(await savePassword("owner", PASSWORD)).toMatch(/session changed/);
    getUser.mockResolvedValue({ data: { user: { id: "someone-else" } }, error: null });
    expect(await savePassword("owner", PASSWORD)).toMatch(/session changed/);
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("changes the password for the account that opened the form", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "owner" } }, error: null });
    expect(await savePassword("owner", PASSWORD)).toBeNull();
    expect(updateUser).toHaveBeenCalledWith({ password: PASSWORD });
  });
});
