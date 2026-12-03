import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ archiveError: null as null | { code?: string; message: string } }));

vi.mock("@/lib/api-identity", () => ({
  identityUnavailable: () => Response.json({ error: "unavailable" }, { status: 503 }),
  readApiIdentity: vi.fn(async () => ({
    status: "authenticated",
    user: { id: "user-1" },
    supabase: {
      from: () => ({
        update: () => ({ eq: () => ({ is: async () => ({ error: mocks.archiveError }) }) }),
      }),
    },
  })),
}));

const DATABASE_MESSAGE = 'permission denied for table coach_conversations (role "authenticated", row 7f3a)';

async function archive() {
  const { DELETE } = await import("@/app/api/coach/history/route");
  const response = await DELETE(new Request("https://fuelwell.test/api/coach/history", {
    method: "DELETE",
    headers: { "x-fuelwell-expected-owner": "user-1" },
  }));
  return { status: response.status, body: await response.json() as Record<string, unknown> };
}

let logged: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  mocks.archiveError = null;
  logged = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("COACH-HISTORY-ERROR the archive failure never carries the database message", () => {
  it("answers a fixed sentence and logs only the error code", async () => {
    mocks.archiveError = { code: "42501", message: DATABASE_MESSAGE };
    const { status, body } = await archive();

    expect(status).toBe(500);
    expect(body).toEqual({ error: "Could not start a new conversation." });
    expect(JSON.stringify(body)).not.toMatch(/permission|coach_conversations|authenticated|7f3a/);
    expect(logged).toHaveBeenCalledTimes(1);
    expect(logged.mock.calls[0]).toEqual(["coach history archive failed", { errorClass: "sqlstate_42501" }]);
    expect(JSON.stringify(logged.mock.calls)).not.toMatch(/permission|7f3a|user-1/);
  });

  it("logs a fixed class when the error has no SQLSTATE", async () => {
    mocks.archiveError = { code: "PGRST301 token for user-1", message: DATABASE_MESSAGE };
    const { body } = await archive();

    expect(body).toEqual({ error: "Could not start a new conversation." });
    expect(logged.mock.calls[0]).toEqual(["coach history archive failed", { errorClass: "UnknownError" }]);
  });

  it("still archives without a log line when the update succeeds", async () => {
    const { status, body } = await archive();

    expect(status).toBe(200);
    expect(body).toEqual({ signedIn: true, archived: true });
    expect(logged).not.toHaveBeenCalled();
  });
});
