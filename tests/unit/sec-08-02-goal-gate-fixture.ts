import { vi } from "vitest";

type ProfileRow = {
  calorie_target: number; protein_target: number; carbs_target: number; fat_target: number;
  onboarding_complete: boolean;
};
type PlanRow = {
  calorie_floor: number; calorie_ceiling: number;
  macro_targets: { calories: number; protein: number; carbs: number; fat: number };
};
export type Stored = { profile: ProfileRow | null; plan: PlanRow | null };
export type Write = { table: string; op: "insert" | "update" | "delete"; payload?: unknown };

export const onboardedProfile = (calories = 2200, protein = 160, carbs = 220, fat = 70): ProfileRow => ({
  calorie_target: calories, protein_target: protein, carbs_target: carbs, fat_target: fat, onboarding_complete: true,
});

export const goalPlan = (calories: number, protein = 160, carbs = 220, fat = 70, floor = calories - 350, ceiling = calories + 350) => ({
  id: "0b4f8f0e-5a57-4c0f-9d0e-6f1f2f3a4b5c", primaryGoal: "lose", goalReason: "Steady progress.",
  proteinStrategy: "high-protein", trainingPriority: "general", calorieFloor: floor, calorieCeiling: ceiling,
  macroTargets: { calories, protein, carbs, fat }, adaptationPolicy: "conservative", status: "active",
  updatedAt: "2026-12-03T12:00:00.000Z",
});

export const planRow = (plan: ReturnType<typeof goalPlan>): PlanRow => ({
  calorie_floor: plan.calorieFloor, calorie_ceiling: plan.calorieCeiling, macro_targets: { ...plan.macroTargets },
});

// Stands in for the session's Supabase client: reads answer from `stored`, writes are recorded in order.
export function fakeSupabase(userId: string, stored: Stored, options: {
  sessionId?: string; failReads?: boolean; failProfileUpdate?: boolean;
} = {}) {
  const writes: Write[] = [];
  const from = vi.fn((table: string) => {
    let op: "select" | Write["op"] = "select";
    let payload: unknown;
    const run = () => {
      if (op === "select") {
        if (options.failReads) return { data: null, error: { message: "read failed" } };
        return { data: table === "profiles" ? stored.profile : table === "goal_plans" ? stored.plan : null, error: null };
      }
      writes.push({ table, op, payload });
      if (table === "profiles" && op === "update") {
        if (options.failProfileUpdate) return { data: null, error: { message: "write failed" } };
        Object.assign(stored.profile ?? {}, payload);
        return { data: { id: userId }, error: null };
      }
      return { data: null, error: null };
    };
    const builder = {
      select: () => builder,
      eq: () => builder,
      update: (values: unknown) => { op = "update"; payload = values; return builder; },
      insert: (values: unknown) => { op = "insert"; payload = values; return builder; },
      delete: () => { op = "delete"; return builder; },
      maybeSingle: async () => run(),
      then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
        Promise.resolve().then(run).then(resolve, reject),
    };
    return builder;
  });
  const client = {
    auth: {
      getUser: vi.fn(async () => ({ data: { user: { id: userId } } })),
      getClaims: vi.fn(async () => ({
        data: { claims: { sub: userId, session_id: options.sessionId ?? "login-session-1" } }, error: null,
      })),
    },
    from,
  };
  return { client, from, writes };
}

export function putRequest(body: unknown, headers: Record<string, string> = {}) {
  return new Request("https://fuelwell.test/api/user-state/goal-context", {
    method: "PUT",
    headers: { "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}
