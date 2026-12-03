import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { providerAttemptIds } from "@/lib/coach/paid-usage";

// tests/database/coach-detached-hold-id.sql proves that a hold retained after an account
// deletion no longer carries the id the application derived. That proof only means
// something while the ids in the fixture are the ones this code produces.
describe("hold ids used by the detached hold fixture", () => {
  const fixture = readFileSync(resolve("tests/database/coach-detached-hold-id.sql"), "utf8");
  const cases = [
    { user: "00000000-0000-4000-8000-000000000071", key: "11111111-1111-4111-8111-111111111111",
      ids: ["6cf66db2-12af-8bfe-b6bd-eace474e3744", "594d9ee1-d333-809c-b6c0-a58ad14085ff"] },
    { user: "00000000-0000-4000-8000-000000000072", key: "22222222-2222-4222-8222-222222222222",
      ids: ["91b20ec5-7568-8ac0-b088-b16759c3b2d8", "0a1bcb01-dfd4-8aab-b2b4-63b0f2ec289d"] },
  ];

  it.each(cases)("are what the application derives for $user", ({ user, key, ids }) => {
    const next = providerAttemptIds(user, "chat", key);
    expect([next(), next()]).toEqual(ids);
  });

  it("are the ids the fixture reserves under and looks for afterwards", () => {
    for (const { user, ids } of cases) {
      expect(fixture).toContain(`'${user}'`);
      for (const id of ids) {
        expect(fixture).toContain(`public.coach_reserve_usage('${id}'`);
        expect(fixture.match(new RegExp(`\\('${id}'\\)`, "g"))).toHaveLength(1);
      }
    }
  });
});
