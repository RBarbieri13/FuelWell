import { vi } from "vitest";
import type { StoredGoalState } from "@/lib/goal-change-confirmation";

type ProfileRow = {
  calorie_target: number; protein_target: number; carbs_target: number; fat_target: number;
  onboarding_complete: boolean;
};
type PlanJson = Omit<ReturnType<typeof goalPlan>, "updatedAt">;
type PlanRow = {
  calorie_floor: number; calorie_ceiling: number;
  macro_targets: { calories: number; protein: number; carbs: number; fat: number };
  // The stored plan as public.goal_plan_as_json returns it.
  json: PlanJson;
};
export type GoalEvent = {
  id: string; planId: string | null; reason: string; before: unknown; after: unknown; approval: "user-confirmed" | null;
};
// `plan` is the active plan. `events` and `hadPlan` stand for goal_events and for any goal_plans row.
export type Stored = { profile: ProfileRow | null; plan: PlanRow | null; events?: GoalEvent[]; hadPlan?: boolean };
export type Write = { table: string; op: "insert" | "update" | "delete"; payload?: unknown };
export type StorageCall = { rpc: string; args: Record<string, unknown> };

export const onboardedProfile = (calories = 2200, protein = 160, carbs = 220, fat = 70): ProfileRow => ({
  calorie_target: calories, protein_target: protein, carbs_target: carbs, fat_target: fat, onboarding_complete: true,
});

// A new account: the column defaults and an unfinished onboarding.
export const newProfile = (): ProfileRow => ({ ...onboardedProfile(2000, 150, 250, 65), onboarding_complete: false });

export const goalPlan = (calories: number, protein = 160, carbs = 220, fat = 70, floor = calories - 350, ceiling = calories + 350) => ({
  id: "0b4f8f0e-5a57-4c0f-9d0e-6f1f2f3a4b5c", primaryGoal: "lose", goalReason: "Steady progress.",
  proteinStrategy: "high-protein", trainingPriority: "general", calorieFloor: floor, calorieCeiling: ceiling,
  macroTargets: { calories, protein, carbs, fat }, adaptationPolicy: "conservative", status: "active",
  updatedAt: "2026-12-03T12:00:00.000Z",
});

// What a confirmation is bound to on the proposed side: the plan as written, without its timestamp.
export function planInput<Plan extends { updatedAt: string }>(plan: Plan): Omit<Plan, "updatedAt"> {
  const { updatedAt: _written, ...input } = plan;
  void _written;
  return input;
}

export const planRow = (plan: ReturnType<typeof goalPlan>): PlanRow => ({
  calorie_floor: plan.calorieFloor, calorie_ceiling: plan.calorieCeiling, macro_targets: { ...plan.macroTargets },
  json: planInput(plan),
});

// Mirrors public.goal_target_state of 20261203130000; tests/database/goal-writes-through-the-server.sql
// proves the real function.
export function goalState(stored: Stored): StoredGoalState | null {
  const row = stored.profile;
  if (!row) return null;
  const defaults = row.calorie_target === 2000 && row.protein_target === 150 && row.carbs_target === 250 && row.fat_target === 65;
  return {
    profile: { calories: row.calorie_target, protein: row.protein_target, carbs: row.carbs_target, fat: row.fat_target },
    onboardingComplete: row.onboarding_complete,
    plan: stored.plan ? { ...stored.plan.json } : null,
    firstTargetWrite: !row.onboarding_complete && defaults && !stored.plan && !stored.hadPlan && (stored.events ?? []).length === 0,
  };
}

// Stands in for the session's Supabase client: reads answer from `stored`, writes are recorded in order.
// Goal targets are written with the service key, so a goal save must leave `writes` empty.
export function fakeSupabase(userId: string, stored: Stored, options: {
  sessionId?: string; failReads?: boolean; failProfileUpdate?: boolean; failWrites?: boolean;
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
  // The member's role may not execute the goal write functions; the integration save is still its own.
  const rpc = vi.fn(async (name: string) => name === "save_integration_with_summary"
    ? { data: null, error: null } : { data: null, error: { code: "42501", message: "permission denied for function " + name } });
  const client = {
    auth: {
      getUser: vi.fn(async () => ({ data: { user: { id: userId } } })),
      getClaims: vi.fn(async () => ({
        data: { claims: { sub: userId, session_id: options.sessionId ?? "login-session-1" } }, error: null,
      })),
    },
    from,
    rpc,
  };
  return { client, from, rpc, writes, storage: fakeGoalStorage(stored, options) };
}

// Stands in for the service-key client. Its three functions follow the contract of
// 20261203130000: a write is refused with FWG01 when the stored state is not the state it
// was decided on and with FWG02 when its confirmation was used before; otherwise the
// change and its history row are stored together.
export function fakeGoalStorage(stored: Stored, options: { failReads?: boolean; failWrites?: boolean } = {}) {
  const writes: StorageCall[] = [];
  const refused = (code: string) => ({ data: null, error: { code, message: code } });
  const same = (before: unknown) => JSON.stringify(before) === JSON.stringify(goalState(stored));
  const rpc = vi.fn(async (name: string, args: Record<string, unknown>) => {
    if (name === "goal_target_state") {
      return options.failReads ? { data: null, error: { message: "read failed" } } : { data: goalState(stored), error: null };
    }
    writes.push({ rpc: name, args });
    if (options.failWrites) return { data: null, error: { message: "write failed" } };
    const events = stored.events ??= [];
    const key = String(args.p_key);
    const prior = events.find((event) => event.id === key);
    const approval = args.p_confirmed === true ? "user-confirmed" as const : null;
    if (name === "save_goal_with_history") {
      if (prior) return args.p_confirmed === true || prior.approval ? refused("FWG02") : { data: prior.planId, error: null };
      if (!same(args.p_before)) return refused("FWG01");
      const goal = args.p_goal as ReturnType<typeof goalPlan>;
      const id = goal.id.startsWith("goal-default") ? stored.plan?.json.id ?? "3c9d1a52-7b7e-4f0a-8a11-2d6f0b9c4e77" : goal.id;
      if (goal.status === "active") stored.plan = planRow({ ...goal, id });
      else if (stored.plan?.json.id === id) stored.plan = null;
      stored.hadPlan = true;
      events.push({ id: key, planId: id, reason: String(args.p_reason), before: args.p_before, after: goal, approval });
      return { data: id, error: null };
    }
    if (name === "save_profile_targets_with_history") {
      if (approval && prior) return refused("FWG02");
      if (!same(args.p_before) || !stored.profile) return refused("FWG01");
      const targets = args.p_targets as { calories: number; protein: number; carbs: number; fat: number };
      const completes = args.p_complete_onboarding === true && !stored.profile.onboarding_complete;
      const row = stored.profile;
      const unchanged = row.calorie_target === targets.calories && row.protein_target === targets.protein
        && row.carbs_target === targets.carbs && row.fat_target === targets.fat;
      if (unchanged && !completes) return { data: null, error: null };
      Object.assign(row, {
        calorie_target: targets.calories, protein_target: targets.protein, carbs_target: targets.carbs, fat_target: targets.fat,
        onboarding_complete: row.onboarding_complete || args.p_complete_onboarding === true,
      });
      events.push({ id: key, planId: null, reason: String(args.p_reason), before: args.p_before, after: targets, approval });
      return { data: null, error: null };
    }
    return { data: null, error: { message: "unknown function " + name } };
  });
  return { client: { rpc }, rpc, writes };
}

export function putRequest(body: unknown, headers: Record<string, string> = {}) {
  return new Request("https://fuelwell.test/api/user-state/goal-context", {
    method: "PUT",
    headers: { "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}
