import { readBoundedJson } from "@/lib/bounded-json";
import { rejectChangedOwner } from "@/lib/request-owner";
import { z } from "zod";
import { loadWeeklyMealPlan, replaceWeeklyMealPlan } from "@/lib/meal-plan-repository";
import { planDaysSchema, weekStartSchema } from "@/lib/meal-plan-types";
import { identityUnavailable, readApiIdentity } from "@/lib/api-identity";

async function authenticatedClient() {
  const identity = await readApiIdentity();
  if (identity.status !== "authenticated") return identity.status;
  return { supabase: identity.supabase, userId: identity.user.id };
}

function failure(error: unknown) {
  const message = error instanceof Error ? error.message : "Meal plan request failed.";
  return Response.json({ error: message }, { status: 500 });
}

export async function GET(request: Request) {
  const auth = await authenticatedClient();
  if (auth === "unavailable") return identityUnavailable();
  if (auth === "signed-out") return Response.json({ signedIn: false, days: [] });

  const parsedWeek = weekStartSchema.safeParse(
    new URL(request.url).searchParams.get("weekStart"),
  );
  if (!parsedWeek.success) {
    return Response.json({ error: "Invalid meal plan week." }, { status: 400 });
  }

  try {
    const days = await loadWeeklyMealPlan(auth.supabase, auth.userId, parsedWeek.data);
    return Response.json({
      signedIn: true,
      userId: auth.userId,
      weekStart: parsedWeek.data,
      days,
    });
  } catch (error) {
    return failure(error);
  }
}

export async function PUT(request: Request) {
  const auth = await authenticatedClient();
  if (auth === "unavailable") return identityUnavailable();
  if (auth === "signed-out") return Response.json({ error: "Authentication required." }, { status: 401 });
  const conflict = rejectChangedOwner(request, auth.userId);
  if (conflict) return conflict;

  const parsed = z.object({
    weekStart: weekStartSchema,
    days: planDaysSchema,
  }).safeParse(await readBoundedJson(request, 128 * 1024).catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid meal plan payload." }, { status: 400 });
  }

  try {
    const days = await replaceWeeklyMealPlan(
      auth.supabase,
      auth.userId,
      parsed.data.weekStart,
      parsed.data.days,
    );
    return Response.json({
      signedIn: true,
      userId: auth.userId,
      weekStart: parsed.data.weekStart,
      days,
    });
  } catch (error) {
    return failure(error);
  }
}
