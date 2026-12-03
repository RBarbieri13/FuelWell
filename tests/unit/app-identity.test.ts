import { beforeEach, describe, expect, it, vi } from "vitest";
import { resolveAppIdentity } from "@/lib/app-identity";
import { updateSession } from "@/lib/supabase/middleware";
import { NextRequest } from "next/server";
import { GET as callback } from "@/app/(auth)/callback/route";
import { GET as getCoachAudit } from "@/app/api/coach/audit/route";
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
    expect((await callback(request)).headers.get("location")).toBe("https://review.example/login?error=recovery_failed");
    for (const route of ["/login?error=recovery_failed", "/forgot-password"]) {
      const retry = new NextRequest(new URL(route, request.url));
      expect((await updateSession(retry)).headers.get("location")).toBeNull();
    }
  });

  it("keeps callback returns on the current origin and retains valid app queries", async () => {
    exchangeCodeForSession.mockResolvedValue({ data: { session: {} }, error: null });
    for (const [next, destination] of [
      ["/app/workouts?body=upper", "/app/workouts?body=upper"],
      ["/settings", "/app/dashboard"],
      ["/app/workouts?q=%", "/app/dashboard"],
    ]) {
      const url = new URL("/callback?code=test", "https://review.example");
      url.searchParams.set("next", next);
      expect((await callback(new Request(url))).headers.get("location")).toBe(url.origin + destination);
    }
  });

  it("respects a validated login return when a session is already active", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "owner" } } });
    const request = new NextRequest("https://review.example/login?redirect=%2Fapp%2Fworkouts%3Fbody%3Dupper");
    expect((await updateSession(request)).headers.get("location")).toBe("https://review.example/app/workouts?body=upper");
  });

  it("keeps the audit read closed when identity verification fails on a preview host", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: new Error("identity unavailable") });
    expect((await getCoachAudit()).status).toBe(503);
    expect(from).not.toHaveBeenCalled();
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
