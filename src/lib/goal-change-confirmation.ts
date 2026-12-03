import type { SupabaseClient } from "@supabase/supabase-js";
import {
  issueCoachConfirmationToken,
  resolveCoachConfirmationSecret,
  verifyCoachConfirmationToken,
} from "@/lib/coach/confirmation";
import { DEFAULT_TARGETS, type MacroTargets } from "@/lib/fuelwell-data";
import { dailyTargets, type GoalTargets } from "@/lib/goal-change-impact";

export type GoalChangeScope = "goal-plan" | "profile-targets";
type Env = Record<string, string | undefined>;

// The Coach token helper scopes a token to a conversation; this fixed value keeps
// goal-context tokens apart from every Coach conversation and from preview.
const TOKEN_CONVERSATION = "goal-context";
export const GOAL_CHANGE_APPROVAL_PREFIX = "User-confirmed high-impact goal change";

function tokenBindings(scope: GoalChangeScope, current: GoalTargets | null, proposed: GoalTargets) {
  return { conversationId: TOKEN_CONVERSATION, toolName: "goal-context:" + scope, target: current, input: proposed };
}

export function hasGoalChangeSecret(env?: Env): boolean {
  return resolveCoachConfirmationSecret(env) !== null;
}

// The token is the Coach confirmation token: an HMAC over the user, the login
// session, the stored targets, the proposed targets and a 10 minute expiry.
export function issueGoalChangeConfirmation(params: {
  userId: string; sessionId: string | null; scope: GoalChangeScope;
  current: GoalTargets | null; proposed: GoalTargets; now?: number; env?: Env;
}): { token: string; expiresAt: string } | null {
  const token = issueCoachConfirmationToken({
    userId: params.userId, sessionId: params.sessionId, now: params.now, env: params.env,
    ...tokenBindings(params.scope, params.current, params.proposed),
  });
  if (!token) return null;
  const { exp } = JSON.parse(Buffer.from(token.split(".")[0], "base64url").toString("utf8")) as { exp: number };
  return { token, expiresAt: new Date(exp).toISOString() };
}

export function verifyGoalChangeConfirmation(params: {
  token: string; userId: string; sessionId: string | null; scope: GoalChangeScope;
  current: GoalTargets | null; proposed: GoalTargets; now?: number; env?: Env;
}): boolean {
  return verifyCoachConfirmationToken({
    token: params.token, userId: params.userId, sessionId: params.sessionId, now: params.now, env: params.env,
    ...tokenBindings(params.scope, params.current, params.proposed),
  }).ok;
}

export async function goalChangeSession(supabase: SupabaseClient, userId: string): Promise<string | null> {
  try {
    const { data, error } = await supabase.auth.getClaims();
    const claims = data?.claims;
    if (error || claims?.sub !== userId || typeof claims.session_id !== "string") return null;
    return claims.session_id.trim() || null;
  } catch {
    return null;
  }
}

// A read that fails must stop the write: treating it as "no stored targets"
// would let any change through as a first plan.
export async function loadStoredGoalTargets(
  supabase: SupabaseClient, userId: string,
): Promise<{ plan: GoalTargets | null; profile: GoalTargets | null }> {
  const [profileResult, planResult] = await Promise.all([
    supabase.from("profiles")
      .select("calorie_target, protein_target, carbs_target, fat_target, onboarding_complete")
      .eq("id", userId).maybeSingle(),
    supabase.from("goal_plans").select("calorie_floor, calorie_ceiling, macro_targets")
      .eq("user_id", userId).eq("status", "active").maybeSingle(),
  ]);
  if (profileResult.error || planResult.error) throw new Error("Unable to read the stored goal targets.");
  const row = profileResult.data;
  const profileTargets: MacroTargets = {
    calories: row?.calorie_target ?? DEFAULT_TARGETS.calories,
    protein: row?.protein_target ?? DEFAULT_TARGETS.protein,
    carbs: row?.carbs_target ?? DEFAULT_TARGETS.carbs,
    fat: row?.fat_target ?? DEFAULT_TARGETS.fat,
  };
  const plan = planResult.data;
  const macros = (plan?.macro_targets ?? {}) as Partial<MacroTargets>;
  return {
    // The target columns have defaults, so only a finished onboarding marks them as the user's own.
    profile: row?.onboarding_complete === true ? dailyTargets(profileTargets) : null,
    plan: plan ? {
      calories: Number(macros.calories ?? profileTargets.calories),
      protein: Number(macros.protein ?? profileTargets.protein),
      carbs: Number(macros.carbs ?? profileTargets.carbs),
      fat: Number(macros.fat ?? profileTargets.fat),
      calorieFloor: plan.calorie_floor,
      calorieCeiling: plan.calorie_ceiling,
    } : null,
  };
}

export function goalChangeApprovalReason(scope: GoalChangeScope, previous: GoalTargets | null): string {
  const what = scope === "goal-plan" ? "goal plan" : "profile daily targets";
  return `${GOAL_CHANGE_APPROVAL_PREFIX} (${what}). Before: ${JSON.stringify(previous)}`;
}

// profiles has no history function, so a confirmed change is two statements.
// The approval goes first: a record with no change behind it is withdrawn
// below, while a change with no record could not be detected afterwards.
export async function saveProfileTargets(
  supabase: SupabaseClient, userId: string, targets: MacroTargets, approval?: { previous: GoalTargets | null },
): Promise<void> {
  const eventId = crypto.randomUUID();
  if (approval) {
    const before = approval.previous;
    const { error } = await supabase.from("goal_events").insert({
      id: eventId, user_id: userId, goal_plan_id: null, event_type: "updated",
      reason: goalChangeApprovalReason("profile-targets", before),
      before_jsonb: before
        ? { calories: before.calories, protein: before.protein, carbs: before.carbs, fat: before.fat }
        : {},
      after_jsonb: targets,
    });
    if (error) throw new Error("Unable to record the approval for this target change.");
  }
  const { data, error } = await supabase.from("profiles").update({
    calorie_target: targets.calories, protein_target: targets.protein,
    carbs_target: targets.carbs, fat_target: targets.fat,
  }).eq("id", userId).select("id").maybeSingle();
  if (error || !data) {
    if (approval) await supabase.from("goal_events").delete().eq("id", eventId).eq("user_id", userId);
    throw new Error("Unable to save the daily targets.");
  }
}
