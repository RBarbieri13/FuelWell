import { afterEach, describe, expect, it, vi } from "vitest";

// Re-audit B6: the Health Score server frame follows the preview-kind cookie.
const cookieStore = { get: vi.fn() };
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => cookieStore) }));
vi.mock("@/lib/app-identity", () => ({ resolveAppIdentity: async () => ({ mode: "preview" }) }));

const { default: ScoreDetailPage } = await import("@/app/app/dashboard/score/page");
const { SAMPLE_TARGETS, DEFAULT_TARGETS } = await import("@/lib/fuelwell-data");

type ScoreProps = { serverMeals: unknown[]; targets: unknown };

afterEach(() => cookieStore.get.mockReset());

describe("Health Score server frame follows the preview kind", () => {
  it("gives a new preview user no sample meal or target", async () => {
    cookieStore.get.mockReturnValue({ value: "new-user" });
    const { serverMeals, targets } = (await ScoreDetailPage()).props as ScoreProps;
    expect(serverMeals).toEqual([]);
    expect(targets).toEqual(DEFAULT_TARGETS);
  });

  it("keeps the sample day for the default sample user", async () => {
    cookieStore.get.mockReturnValue(undefined);
    const { serverMeals, targets } = (await ScoreDetailPage()).props as ScoreProps;
    expect(serverMeals.length).toBeGreaterThan(0);
    expect(targets).toEqual(SAMPLE_TARGETS);
  });
});
