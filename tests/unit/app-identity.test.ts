import { beforeEach, describe, expect, it, vi } from "vitest";
import { resolveAppIdentity } from "@/lib/app-identity";
import { updateSession } from "@/lib/supabase/middleware";
import { NextRequest } from "next/server";
import { GET as callback } from "@/app/(auth)/callback/route";
import { savePassword } from "@/app/app/update-password/actions";
import { PUT as savePlan } from "@/app/api/meal-plan/route";
import { EXPECTED_OWNER_HEADER } from "@/lib/request-owner";

const { getUser, exchangeCodeForSession, from, updateUser } = vi.hoisted(() => ({
  getUser: vi.fn(), exchangeCodeForSession: vi.fn(), from: vi.fn(), updateUser: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: () => ({ from, auth: { getUser, exchangeCodeForSession, updateUser } }) }));
vi.mock("@supabase/ssr", () => ({ createServerClient: () => ({ auth: { getUser } }) }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "localhost:3000" }) }));
vi.mock("@/lib/preview-session", () => ({ hasSupabaseConfig: () => true, isPreviewHost: () => true }));

beforeEach(() => { vi.resetAllMocks(); });

describe("app identity", () => {
  it("selects an authenticated user on a preview-enabled host", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "owner" } } });
    expect(await resolveAppIdentity()).toMatchObject({ mode: "authenticated", user: { id: "owner" } });
  });

  it("allows a signed-out preview and propagates identity lookup failures", async () => {
    getUser.mockResolvedValueOnce({ data: { user: null }, error: { name: "AuthSessionMissingError" } });
    expect(await resolveAppIdentity()).toEqual({ mode: "preview" });
    getUser.mockResolvedValueOnce({ data: { user: null }, error: new Error("identity unavailable") });
    await expect(resolveAppIdentity()).rejects.toThrow("identity unavailable");
  });

  it("allows a callback with an existing session and follows a verified reset link", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "owner" } } });
    const request = new NextRequest("https://review.example/callback?code=test&next=/app/update-password");
    expect((await updateSession(request)).headers.get("location")).toBeNull();
    exchangeCodeForSession.mockResolvedValue({ data: { session: {} }, error: null });
    expect((await callback(request)).headers.get("location")).toBe("https://review.example/app/update-password");
    exchangeCodeForSession.mockResolvedValue({ data: { session: null }, error: { message: "expired" } });
    expect((await callback(request)).headers.get("location")).toBe("https://review.example/login?error=auth_failed");
  });

  it("updates the password only for the account that opened the form", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "owner" } } });
    expect(await savePassword("old-owner", "unit-test-password")).toMatch(/session changed/);
    expect(updateUser).not.toHaveBeenCalled();
    updateUser.mockResolvedValue({ error: null });
    expect(await savePassword("owner", "unit-test-password")).toBeNull();
    expect(updateUser).toHaveBeenCalledWith({ password: "unit-test-password" });
  });

  it("rejects a browser plan write when the session has changed before persistence", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "b" } } });
    const result = await savePlan(new Request("https://review.example/api/meal-plan", {
      method: "PUT", headers: { [EXPECTED_OWNER_HEADER]: "a" },
    }));
    expect(result.status).toBe(409);
    expect(from).not.toHaveBeenCalled();
  });
});
