import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  loadBodyLog: vi.fn(),
  saveBodyLogEntry: vi.fn(),
  clearBodyLogWeight: vi.fn(),
}));

vi.mock("@/lib/api-identity", () => ({
  readApiIdentity: async () => ({ status: "authenticated", supabase: {}, user: { id: "user-a" } }),
  identityUnavailable: () => Response.json({ error: "unavailable" }, { status: 503 }),
}));
vi.mock("@/lib/body-log-repository", () => mocks);

import { DELETE, GET, POST } from "@/app/api/body-log/route";

const RAW = 'duplicate key value violates unique constraint "body_log_entries_user_id_entry_date_key"';
const send = (method: string, body: unknown) => new Request("https://fuelwell.test/api/body-log", {
  method, headers: { "content-type": "application/json" }, body: JSON.stringify(body),
});

let logged: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  const failure = Object.assign(new Error(RAW), { code: "23505" });
  for (const mock of Object.values(mocks)) mock.mockReset().mockRejectedValue(failure);
  logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => logged.mockRestore());

describe("body log route failures", () => {
  it.each([
    ["GET", () => GET(), "Could not load your body log."],
    ["POST", () => POST(send("POST", {
      idempotencyKey: "6f1d2a4e-5b7c-4d8e-9f01-23456789abcd",
      entry: { date: "2026-12-05", weightKg: 80 },
    })), "Could not save that entry."],
    ["DELETE", () => DELETE(send("DELETE", { date: "2026-12-05", field: "weightKg" })), "Could not undo that weigh-in."],
  ])("%s returns fixed copy with status 500 and logs only the error class", async (method, call, copy) => {
    const response = await call();

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: copy });
    expect(logged).toHaveBeenCalledWith("body_log_request_failed", { method, errorClass: "sqlstate_23505" });
    expect(JSON.stringify(logged.mock.calls)).not.toContain("duplicate key");
  });
});
