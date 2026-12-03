import type { SupabaseClient } from "@supabase/supabase-js";
import {
  hashCoachConfirmationNonce,
  issueCoachConfirmationToken,
  resolveCoachConfirmationSecret,
  verifyCoachConfirmationToken,
} from "@/lib/coach/confirmation";
import { DEFAULT_TARGETS, type MacroTargets } from "@/lib/fuelwell-data";
import { dailyTargets, planTargets, type GoalTargets } from "@/lib/goal-change-impact";

export type GoalChangeScope = "goal-plan" | "profile-targets";
type Env = Record<string, string | undefined>;

// The Coach token helper scopes a token to a conversation; this fixed value keeps
// goal-context tokens apart from every Coach conversation and from preview.
const TOKEN_CONVERSATION = "goal-context";
export const GOAL_CHANGE_APPROVAL_PREFIX = "User-confirmed high-impact goal change";

// What public.goal_target_state returns: everything the server decides a goal change on,
// read with the service key from columns the member's role cannot write.
export type StoredGoalState = {
  profile: { calories: number | null; protein: number | null; carbs: number | null; fat: number | null };
  onboardingComplete: boolean;
  plan: { id: string; macroTargets?: Partial<MacroTargets>; calorieFloor: number; calorieCeiling: number } | null;
  // True only while the account has default targets, no plan, no goal history and an unfinished onboarding.
  firstTargetWrite: boolean;
};

// `proposed` is the whole change as it will be written, not only its numbers: a token
// issued for one plan must not confirm another plan with the same six targets.
function tokenBindings(scope: GoalChangeScope, current: StoredGoalState, proposed: unknown) {
  return { conversationId: TOKEN_CONVERSATION, toolName: "goal-context:" + scope, target: current, input: proposed };
}

export function hasGoalChangeSecret(env?: Env): boolean {
  return resolveCoachConfirmationSecret(env) !== null;
}

// The token is the Coach confirmation token: an HMAC over the user, the login
// session, the stored goal state, the proposed change and a 10 minute expiry.
export function issueGoalChangeConfirmation(params: {
  userId: string; sessionId: string | null; scope: GoalChangeScope;
  current: StoredGoalState; proposed: unknown; now?: number; env?: Env;
}): { token: string; expiresAt: string } | null {
  const token = issueCoachConfirmationToken({
    userId: params.userId, sessionId: params.sessionId, now: params.now, env: params.env,
    ...tokenBindings(params.scope, params.current, params.proposed),
  });
  if (!token) return null;
  const { exp } = JSON.parse(Buffer.from(token.split(".")[0], "base64url").toString("utf8")) as { exp: number };
  return { token, expiresAt: new Date(exp).toISOString() };
}

// Returns the key the confirmed write is stored under, or null for a token that does not
// confirm this change. The key is derived from the token's nonce, so the database refuses
// a second write made with the same confirmation.
export function verifyGoalChangeConfirmation(params: {
  token: string; userId: string; sessionId: string | null; scope: GoalChangeScope;
  current: StoredGoalState; proposed: unknown; now?: number; env?: Env;
}): string | null {
  const verified = verifyCoachConfirmationToken({
    token: params.token, userId: params.userId, sessionId: params.sessionId, now: params.now, env: params.env,
    ...tokenBindings(params.scope, params.current, params.proposed),
  });
  if (!verified.ok) return null;
  const hex = hashCoachConfirmationNonce(verified.nonce);
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20, 32)].join("-");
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
export async function loadGoalTargetState(service: SupabaseClient, userId: string): Promise<StoredGoalState> {
  const { data, error } = await service.rpc("goal_target_state", { p_owner: userId });
  if (error || !data) throw new Error("Unable to read the stored goal targets.");
  return data as StoredGoalState;
}

// The targets a change is measured against. Only a true first write has none: the stored
// profile targets count as soon as anything was saved, whether or not onboarding finished.
export function storedGoalTargets(state: StoredGoalState): { plan: GoalTargets | null; profile: GoalTargets; previous: GoalTargets | null } {
  const profile = dailyTargets({
    calories: state.profile.calories ?? DEFAULT_TARGETS.calories,
    protein: state.profile.protein ?? DEFAULT_TARGETS.protein,
    carbs: state.profile.carbs ?? DEFAULT_TARGETS.carbs,
    fat: state.profile.fat ?? DEFAULT_TARGETS.fat,
  });
  // A plan stored before the limit rule can lack a macro; the profile's value stands in, as it does when the plan is read.
  const plan = state.plan ? planTargets({
    ...state.plan, macroTargets: { ...profile, ...state.plan.macroTargets },
  }) : null;
  return { plan, profile, previous: plan ?? (state.firstTargetWrite ? null : profile) };
}

export function goalChangeApprovalReason(scope: GoalChangeScope, previous: GoalTargets | null): string {
  const what = scope === "goal-plan" ? "goal plan" : "profile daily targets";
  return `${GOAL_CHANGE_APPROVAL_PREFIX} (${what}). Before: ${JSON.stringify(previous)}`;
}

export class GoalWriteRefusedError extends Error {
  constructor(readonly refusal: "changed" | "used") {
    super(refusal === "changed"
      ? "Your stored targets changed while this was being saved, so nothing was saved. Review the change and try again."
      : "This confirmation was already used.");
    this.name = "GoalWriteRefusedError";
  }
}

// FWG01 and FWG02 are raised by the goal write functions of 20261203130000.
export function goalWriteError(error: { code?: string } | null, fallback: string): Error {
  if (error?.code === "FWG01") return new GoalWriteRefusedError("changed");
  if (error?.code === "FWG02") return new GoalWriteRefusedError("used");
  return new Error(fallback);
}

export type GoalWrite = { before: StoredGoalState; confirmed: boolean; key?: string };

// One database transaction: the targets, onboarding_complete when asked for, and the
// history row are written together or not at all.
export async function saveProfileTargets(
  service: SupabaseClient, userId: string, targets: MacroTargets, reason: string,
  write: GoalWrite & { completeOnboarding: boolean },
): Promise<void> {
  const { error } = await service.rpc("save_profile_targets_with_history", {
    p_owner: userId, p_targets: targets, p_before: write.before, p_confirmed: write.confirmed,
    p_complete_onboarding: write.completeOnboarding, p_reason: reason, p_key: write.key ?? crypto.randomUUID(),
  });
  if (error) throw goalWriteError(error, "Unable to save the daily targets.");
}
