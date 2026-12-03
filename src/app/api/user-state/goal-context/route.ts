import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { identityUnavailable, readApiIdentity } from "@/lib/api-identity";
import { persistGoalPlan, persistIntegrationSummary } from "@/lib/coach/persistence";
import { readBoundedJson } from "@/lib/bounded-json";
import { buildDefaultGoalPlan } from "@/lib/goal-context";
import { goalPlanWriteSchema, targetSchemas } from "@/lib/goal-target-policy";
import { integrationSummarySchema } from "@/lib/goal-integration-schema";
import { assessGoalChange, dailyTargets, planTargets, type GoalTargets } from "@/lib/goal-change-impact";
import {
  goalChangeApprovalReason,
  goalChangeSession,
  GoalWriteRefusedError,
  hasGoalChangeSecret,
  issueGoalChangeConfirmation,
  loadGoalTargetState,
  saveProfileTargets,
  storedGoalTargets,
  verifyGoalChangeConfirmation,
  type GoalChangeScope,
  type StoredGoalState,
} from "@/lib/goal-change-confirmation";
import { createServiceClient } from "@/lib/supabase/service";

// A goal plan or an integration summary is under 2 KB.
const MAX_BODY_BYTES = 64 * 1024;

// The database casts a plan id to uuid, which takes many spellings of one id; only the
// spelling it stores is accepted, so the text comparison with the active plan's id holds.
const goalPlanBodySchema = goalPlanWriteSchema.refine(
  (plan) => plan.id.startsWith("goal-default") || /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(plan.id),
  { message: "The goal plan id is not valid.", path: ["id"] },
);

const profileTargetsSchema = z.strictObject(targetSchemas).superRefine((targets, context) => {
  const plan = goalPlanWriteSchema.safeParse(buildDefaultGoalPlan({ targets }));
  if (!plan.success) plan.error.issues.forEach((issue) => context.addIssue({ code: "custom", message: issue.message }));
});

type Change = {
  scope: GoalChangeScope; state: StoredGoalState; previous: GoalTargets | null; proposed: GoalTargets;
  // The whole change as it will be written; the confirmation is bound to all of it.
  input: unknown;
};

// A null response means the change may be written: it is not high-impact, or the
// request carries a confirmation the server issued for exactly this change from
// exactly this stored state. `key` is set for a confirmed change.
async function gateGoalChange(
  supabase: SupabaseClient, userId: string, change: Change, token: unknown,
): Promise<{ key: string | null; response: Response | null }> {
  const impact = assessGoalChange(change.previous, change.proposed);
  if (!impact.requiresConfirmation) return { key: null, response: null };
  const unavailable = (error: string) => ({ key: null, response: Response.json({ error }, { status: 503 }) });
  if (!hasGoalChangeSecret()) {
    return unavailable("Goal change confirmation is not configured on the server, so this change was not saved.");
  }
  const bindings = {
    userId, sessionId: await goalChangeSession(supabase, userId), scope: change.scope, current: change.state, proposed: change.input,
  };
  const key = typeof token === "string" ? verifyGoalChangeConfirmation({ ...bindings, token }) : null;
  if (key) return { key, response: null };
  const issued = issueGoalChangeConfirmation(bindings);
  if (!issued) return unavailable("This change needs a confirmation that could not be prepared. Sign in again and retry.");
  return {
    key: null,
    response: Response.json({
      error: "This is a large change to your daily targets. Confirm it to save it.",
      confirmationRequired: true, confirmationToken: issued.token, expiresAt: issued.expiresAt,
      summary: impact.summary, changes: impact.changes,
    }, { status: 409 }),
  };
}

// Goal targets are written with the service key only. Without it nothing is read or written.
function goalStorage(): SupabaseClient | null {
  try { return createServiceClient(); } catch { return null; }
}

const storageUnavailable = () =>
  Response.json({ error: "Goal storage is unavailable right now, so this change was not saved." }, { status: 503 });

// The database refused the write. A change of the stored state since it was read is told
// plainly; a confirmation that was already used is answered like a missing one.
async function refusedWrite(error: unknown, supabase: SupabaseClient, userId: string, change: Change): Promise<Response | null> {
  if (!(error instanceof GoalWriteRefusedError)) return null;
  if (error.refusal === "changed") return Response.json({ error: error.message }, { status: 409 });
  return (await gateGoalChange(supabase, userId, change, undefined)).response;
}

export async function PUT(request: Request) {
  const identity = await readApiIdentity();
  if (identity.status === "unavailable") return identityUnavailable();
  if (identity.status === "signed-out") return Response.json({ error: "Sign in to save goal context." }, { status: 401 });
  const { supabase, user } = identity;
  let raw: unknown;
  try { raw = await readBoundedJson(request, MAX_BODY_BYTES); }
  catch { return Response.json({ error: "This goal update is too large." }, { status: 413 }); }
  const body = (raw !== null && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (typeof body.expectedUserId !== "string" || !body.expectedUserId) {
    return Response.json({ error: "The expected account is required to save goal context." }, { status: 400 });
  }
  if (body.expectedUserId !== user.id) {
    return Response.json({ error: "Your account changed before this goal update completed." }, { status: 409 });
  }
  try {
    if (body.goalPlan !== undefined) {
      const goalPlan = goalPlanBodySchema.parse(body.goalPlan);
      const service = goalStorage();
      if (!service) return storageUnavailable();
      const state = await loadGoalTargetState(service, user.id);
      const stored = storedGoalTargets(state);
      // What counts is the targets in force after the write. A plan that is not active
      // has none of its own: taking the active plan out of force leaves the profile's
      // daily targets, and writing any other plan leaves things as they are.
      const leavesActivePlan = state.plan !== null && (goalPlan.id === state.plan.id || goalPlan.id.startsWith("goal-default"));
      const proposed = goalPlan.status === "active" ? planTargets(goalPlan)
        : leavesActivePlan ? stored.profile : stored.previous ?? stored.profile;
      const input = Object.fromEntries(Object.entries(goalPlan).filter(([field]) => field !== "updatedAt"));
      const change: Change = { scope: "goal-plan", state, previous: stored.previous, proposed, input };
      const gate = await gateGoalChange(supabase, user.id, change, body.confirmationToken);
      if (gate.response) return gate.response;
      try {
        const saved = await persistGoalPlan(service, user.id, goalPlan,
          gate.key ? goalChangeApprovalReason("goal-plan", stored.previous) : "User goal context update",
          { before: state, confirmed: gate.key !== null, key: gate.key ?? request.headers.get("idempotency-key") ?? undefined });
        return Response.json({ goalPlan: saved, userId: user.id });
      } catch (error) {
        const refused = await refusedWrite(error, supabase, user.id, change);
        if (refused) return refused;
        throw error;
      }
    }
    if (body.profileTargets !== undefined) {
      const profileTargets = profileTargetsSchema.parse(body.profileTargets);
      const completeOnboarding = body.completeOnboarding === true;
      const service = goalStorage();
      if (!service) return storageUnavailable();
      const state = await loadGoalTargetState(service, user.id);
      // An active plan's targets are the ones in force, but these columns are what is
      // changed here, so they are what the change is measured against.
      const previous = state.firstTargetWrite ? null : storedGoalTargets(state).profile;
      const change: Change = {
        scope: "profile-targets", state, previous, proposed: dailyTargets(profileTargets),
        input: { targets: profileTargets, completeOnboarding },
      };
      const gate = await gateGoalChange(supabase, user.id, change, body.confirmationToken);
      if (gate.response) return gate.response;
      try {
        await saveProfileTargets(service, user.id, profileTargets,
          gate.key ? goalChangeApprovalReason("profile-targets", previous) : "User daily targets update",
          { before: state, confirmed: gate.key !== null, key: gate.key ?? undefined, completeOnboarding });
        return Response.json({ profileTargets, userId: user.id });
      } catch (error) {
        const refused = await refusedWrite(error, supabase, user.id, change);
        if (refused) return refused;
        throw error;
      }
    }
    if (body.integrationSummary !== undefined) {
      const integrationSummary = integrationSummarySchema.parse(body.integrationSummary);
      await persistIntegrationSummary(supabase, user.id, integrationSummary);
      return Response.json({ integrationSummary, userId: user.id });
    }
    return Response.json({ error: "No goal-context change was provided." }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to save goal context.";
    const status = error instanceof z.ZodError ? 400 : 500;
    return Response.json({ error: message }, { status });
  }
}
