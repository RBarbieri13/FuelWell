import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hasSupabaseConfig } from "@/lib/preview-session";
import { createClient } from "@/lib/supabase/server";
import { persistGoalPlan, persistIntegrationSummary } from "@/lib/coach/persistence";
import { readBoundedJson } from "@/lib/bounded-json";
import { buildDefaultGoalPlan } from "@/lib/goal-context";
import { goalPlanWriteSchema, targetSchemas } from "@/lib/goal-target-policy";
import { integrationSummarySchema } from "@/lib/goal-integration-schema";
import { assessGoalChange, dailyTargets, planTargets, type GoalTargets } from "@/lib/goal-change-impact";
import {
  goalChangeApprovalReason,
  goalChangeSession,
  hasGoalChangeSecret,
  issueGoalChangeConfirmation,
  loadStoredGoalTargets,
  saveProfileTargets,
  verifyGoalChangeConfirmation,
  type GoalChangeScope,
} from "@/lib/goal-change-confirmation";

// A goal plan or an integration summary is under 2 KB.
const MAX_BODY_BYTES = 64 * 1024;

const profileTargetsSchema = z.strictObject(targetSchemas).superRefine((targets, context) => {
  const plan = goalPlanWriteSchema.safeParse(buildDefaultGoalPlan({ targets }));
  if (!plan.success) plan.error.issues.forEach((issue) => context.addIssue({ code: "custom", message: issue.message }));
});

// A null response means the change may be written: it is not high-impact, or the
// request carries a confirmation the server issued for exactly this change.
async function gateGoalChange(
  supabase: SupabaseClient, userId: string, scope: GoalChangeScope,
  previous: GoalTargets | null, proposed: GoalTargets, token: unknown,
): Promise<{ confirmed: boolean; response: Response | null }> {
  const impact = assessGoalChange(previous, proposed);
  if (!impact.requiresConfirmation) return { confirmed: false, response: null };
  const unavailable = (error: string) => ({ confirmed: false, response: Response.json({ error }, { status: 503 }) });
  if (!hasGoalChangeSecret()) {
    return unavailable("Goal change confirmation is not configured on the server, so this change was not saved.");
  }
  const bindings = { userId, sessionId: await goalChangeSession(supabase, userId), scope, current: previous, proposed };
  if (typeof token === "string" && verifyGoalChangeConfirmation({ ...bindings, token })) {
    return { confirmed: true, response: null };
  }
  const issued = issueGoalChangeConfirmation(bindings);
  if (!issued) return unavailable("This change needs a confirmation that could not be prepared. Sign in again and retry.");
  return {
    confirmed: false,
    response: Response.json({
      error: "This is a large change to your daily targets. Confirm it to save it.",
      confirmationRequired: true, confirmationToken: issued.token, expiresAt: issued.expiresAt,
      summary: impact.summary, changes: impact.changes,
    }, { status: 409 }),
  };
}

export async function PUT(request: Request) {
  if (!hasSupabaseConfig()) return Response.json({ error: "Sign in to save goal context." }, { status: 401 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Sign in to save goal context." }, { status: 401 });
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
      const goalPlan = goalPlanWriteSchema.parse(body.goalPlan);
      const stored = await loadStoredGoalTargets(supabase, user.id);
      const previous = stored.plan ?? stored.profile;
      const gate = await gateGoalChange(supabase, user.id, "goal-plan", previous, planTargets(goalPlan), body.confirmationToken);
      if (gate.response) return gate.response;
      const saved = await persistGoalPlan(supabase, user.id, goalPlan,
        gate.confirmed ? goalChangeApprovalReason("goal-plan", previous) : "User goal context update",
        request.headers.get("idempotency-key") ?? undefined);
      return Response.json({ goalPlan: saved, userId: user.id });
    }
    if (body.profileTargets !== undefined) {
      const profileTargets = profileTargetsSchema.parse(body.profileTargets);
      const previous = (await loadStoredGoalTargets(supabase, user.id)).profile;
      const gate = await gateGoalChange(supabase, user.id, "profile-targets", previous, dailyTargets(profileTargets), body.confirmationToken);
      if (gate.response) return gate.response;
      await saveProfileTargets(supabase, user.id, profileTargets, gate.confirmed ? { previous } : undefined);
      return Response.json({ profileTargets, userId: user.id });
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
