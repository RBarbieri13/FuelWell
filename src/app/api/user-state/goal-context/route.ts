import { z } from "zod";
import { hasSupabaseConfig } from "@/lib/preview-session";
import { createClient } from "@/lib/supabase/server";
import { persistGoalPlan, persistIntegrationSummary } from "@/lib/coach/persistence";
import { goalPlanSchema } from "@/lib/goal-target-policy";
import { integrationSummarySchema } from "@/lib/goal-integration-schema";

export async function PUT(request: Request) {
  if (!hasSupabaseConfig()) return Response.json({ error: "Sign in to save goal context." }, { status: 401 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Sign in to save goal context." }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (typeof body?.expectedUserId !== "string" || !body.expectedUserId) {
    return Response.json({ error: "The expected account is required to save goal context." }, { status: 400 });
  }
  if (body.expectedUserId !== user.id) {
    return Response.json({ error: "Your account changed before this goal update completed." }, { status: 409 });
  }
  try {
    if (body?.goalPlan !== undefined) {
      const goalPlan = goalPlanSchema.parse(body.goalPlan);
      const saved = await persistGoalPlan(supabase, user.id, goalPlan, "User goal context update",
        request.headers.get("idempotency-key") ?? undefined);
      return Response.json({ goalPlan: saved, userId: user.id });
    }
    if (body?.integrationSummary !== undefined) {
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
