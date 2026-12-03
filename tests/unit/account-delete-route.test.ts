import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  hasSupabaseConfig: true,
  user: null as null | { id: string; email: string },
  rpc: vi.fn(),
  insert: vi.fn(),
  objects: vi.fn(),
  remove: vi.fn(),
}));

vi.mock("@/lib/preview-session", () => ({
  hasSupabaseConfig: () => mocks.hasSupabaseConfig,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: vi.fn(async () => ({ data: { user: mocks.user } })),
    },
    from: vi.fn(() => ({ insert: mocks.insert })),
    rpc: mocks.objects,
    storage: { from: () => ({ remove: mocks.remove }) },
  })),
}));

vi.mock("@/lib/supabase/service", () => ({ createServiceClient: () => ({ rpc: mocks.rpc }) }));

describe("/api/account/delete", () => {
  beforeEach(() => {
    mocks.hasSupabaseConfig = true;
    mocks.user = { id: "user-1", email: "Member@FuelWell.test" };
    mocks.rpc.mockReset();
    mocks.rpc.mockResolvedValue({ data: true, error: null });
    mocks.objects.mockReset().mockResolvedValue({ data: [], error: null });
    mocks.remove.mockReset().mockResolvedValue({ error: null });
    mocks.insert.mockReset();
    mocks.insert.mockResolvedValue({ error: null });
    process.env.ACCOUNT_DELETE_CONFIRMATION_SECRET = "test-delete-confirmation-secret";
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-09T12:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    delete process.env.ACCOUNT_DELETE_CONFIRMATION_SECRET;
  });

  it("issues a fresh destructive confirmation phrase and cookie", async () => {
    const { POST } = await import("@/app/api/account/delete/route");
    const response = await POST();
    const body = (await response.json()) as {
      confirmationPhrase: string;
      expiresAt: string;
    };

    expect(response.status).toBe(200);
    expect(body.confirmationPhrase).toBe("DELETE member@fuelwell.test");
    expect(body.expiresAt).toBe("2026-08-09T12:10:00.000Z");
    expect(response.headers.get("set-cookie")).toContain("fuelwell-delete-confirmation=");
    expect(response.headers.get("set-cookie")).toContain("HttpOnly");
    expect(response.headers.get("set-cookie")).toContain("Secure");
    expect(response.headers.get("set-cookie")).toContain("SameSite=Strict");
  });

  it("rejects replay of a consumed delete confirmation", async () => {
    const route = await import("@/app/api/account/delete/route");
    const challenge = await route.POST();
    const cookie = challenge.headers.get("set-cookie") ?? "";
    mocks.insert
      .mockResolvedValueOnce({ error: null })
      .mockResolvedValueOnce({ error: { code: "23505", message: "duplicate key" } });
    const request = () => new Request("http://fuelwell.test/api/account/delete", {
      method: "DELETE",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({ confirmation: "DELETE member@fuelwell.test" }),
    });

    expect((await route.DELETE(request())).status).toBe(200);
    const replay = await route.DELETE(request());

    expect(replay.status).toBe(409);
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    await expect(replay.json()).resolves.toEqual({
      error: "This delete confirmation was already used. Request a new one.",
    });
  });

  it("rejects an expired confirmation before consuming it", async () => {
    const route = await import("@/app/api/account/delete/route");
    const challenge = await route.POST();
    const cookie = challenge.headers.get("set-cookie") ?? "";
    vi.setSystemTime(new Date("2026-08-09T12:11:00.000Z"));

    const response = await route.DELETE(new Request("http://fuelwell.test/api/account/delete", {
      method: "DELETE",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({ confirmation: "DELETE member@fuelwell.test" }),
    }));

    expect(response.status).toBe(410);
    expect(mocks.insert).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("binds the confirmation to the user who requested it", async () => {
    const route = await import("@/app/api/account/delete/route");
    const challenge = await route.POST();
    const cookie = challenge.headers.get("set-cookie") ?? "";
    mocks.user = { id: "user-2", email: "other@fuelwell.test" };

    const response = await route.DELETE(new Request("http://fuelwell.test/api/account/delete", {
      method: "DELETE",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({ confirmation: "DELETE member@fuelwell.test" }),
    }));

    expect(response.status).toBe(400);
    expect(mocks.insert).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("deletes the authenticated account only after a matching fresh confirmation", async () => {
    const route = await import("@/app/api/account/delete/route");
    const challenge = await route.POST();
    const cookie = challenge.headers.get("set-cookie");

    const response = await route.DELETE(
      new Request("http://fuelwell.test/api/account/delete", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          cookie: cookie ?? "",
        },
        body: JSON.stringify({ confirmation: "DELETE member@fuelwell.test" }),
      }),
    );

    expect(response.status).toBe(200);
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({
      user_id: "user-1",
      nonce_hash: expect.stringMatching(/^[a-f0-9]{64}$/),
    }));
    expect(mocks.rpc).toHaveBeenCalledWith("finish_confirmed_account_deletion", {
      account_id: "user-1", confirmation_hash: expect.stringMatching(/^[a-f0-9]{64}$/),
    });
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(response.headers.get("set-cookie")).toContain("Secure");
    await expect(response.json()).resolves.toEqual({ signedIn: true, deleted: true, deletedUserId: "user-1" });
  });

  it("retains the account on partial object cleanup and resumes with a new confirmation", async () => {
    const route = await import("@/app/api/account/delete/route");
    const remove = async () => {
      const challenge = await route.POST();
      return route.DELETE(new Request("http://fuelwell.test/api/account/delete", {
        method: "DELETE", headers: { cookie: challenge.headers.get("set-cookie")! },
        body: JSON.stringify({ confirmation: "DELETE member@fuelwell.test" }),
      }));
    };
    mocks.objects.mockResolvedValueOnce({ data: [{ path: "user-1/chat/a" }], error: null });
    mocks.remove.mockResolvedValueOnce({ error: { message: "offline" } });
    expect((await remove()).status).toBe(503);
    expect(mocks.rpc).not.toHaveBeenCalled();
    mocks.objects.mockResolvedValueOnce({ data: [{ path: "user-1/chat/a" }], error: null });
    expect((await remove()).status).toBe(200);
    expect(mocks.remove).toHaveBeenCalledWith(["user-1/chat/a"]);
    expect(mocks.rpc).toHaveBeenCalledOnce();
  });

  it("rejects mismatched confirmation text without calling the delete RPC", async () => {
    const route = await import("@/app/api/account/delete/route");
    const challenge = await route.POST();
    const cookie = challenge.headers.get("set-cookie");

    const response = await route.DELETE(
      new Request("http://fuelwell.test/api/account/delete", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          cookie: cookie ?? "",
        },
        body: JSON.stringify({ confirmation: "DELETE something-else" }),
      }),
    );

    expect(response.status).toBe(400);
    expect(mocks.rpc).not.toHaveBeenCalled();
    await expect(response.json()).resolves.toEqual({
      error: "Type the exact confirmation phrase to delete this account.",
    });
  });

  it("rejects a tampered delete confirmation cookie", async () => {
    const route = await import("@/app/api/account/delete/route");
    const challenge = await route.POST();
    const cookie = challenge.headers.get("set-cookie") ?? "";
    const tampered = cookie.replace(
      /(fuelwell-delete-confirmation=[^.;]+)(\.[^;]+)/,
      "$1.invalid-signature",
    );

    const response = await route.DELETE(
      new Request("http://fuelwell.test/api/account/delete", {
        method: "DELETE",
        headers: { "Content-Type": "application/json", cookie: tampered },
        body: JSON.stringify({ confirmation: "DELETE member@fuelwell.test" }),
      }),
    );

    expect(response.status).toBe(400);
    expect(mocks.rpc).not.toHaveBeenCalled();
    await expect(response.json()).resolves.toEqual({
      error: "Start a fresh account deletion confirmation first.",
    });
  });

  it("requires Supabase configuration and a signed-in session", async () => {
    const route = await import("@/app/api/account/delete/route");

    mocks.hasSupabaseConfig = false;
    const missingConfig = await route.POST();
    expect(missingConfig.status).toBe(503);

    mocks.hasSupabaseConfig = true;
    mocks.user = null;
    const signedOut = await route.DELETE(
      new Request("http://fuelwell.test/api/account/delete", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmation: "DELETE member@fuelwell.test" }),
      }),
    );
    expect(signedOut.status).toBe(401);
  });
});
