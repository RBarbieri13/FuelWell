import { requestLogWrite, readLogRevision, LogConflict } from "@/lib/log-transaction";
import { requestTimeZone, calendarDate } from "@/lib/calendar-day";
import { readBoundedJson } from "@/lib/bounded-json";
import { rejectChangedOwner } from "@/lib/request-owner";
import { z } from "zod";
import {
  deleteDayMeal,
  loadDayMeals,
  saveMeal,
  updateDayMealItem,
} from "@/lib/day-log-repository";
import { nutritionSources } from "@/lib/fuelwell-data";
import { identityUnavailable, readApiIdentity } from "@/lib/api-identity";

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const uuidSchema = z.string().uuid();
const nonNegativeNumber = z.number().finite().nonnegative();
const mealItemSchema = z.object({
  id: uuidSchema,
  nutritionSource: z.enum(nutritionSources).optional(),
  name: z.string().trim().min(1).max(200),
  servings: nonNegativeNumber,
  calories: nonNegativeNumber,
  protein: nonNegativeNumber,
  carbs: nonNegativeNumber,
  fat: nonNegativeNumber,
});
const mealSchema = z.object({
  id: uuidSchema,
  mealType: z.enum(["breakfast", "lunch", "dinner", "snack"]),
  name: z.string().trim().min(1).max(200),
  loggedAt: z.string().datetime(),
  items: z.array(mealItemSchema).max(100),
});
const itemPatchSchema = mealItemSchema.omit({ id: true }).partial().refine(
  (patch) => Object.keys(patch).length > 0,
  "At least one item field is required.",
);

async function authenticatedClient() {
  const identity = await readApiIdentity();
  if (identity.status !== "authenticated") return identity.status;
  return { supabase: identity.supabase, userId: identity.user.id };
}

function failure(error: unknown) {
  const message = error instanceof Error ? error.message : "Day log request failed.";
  return Response.json({ error: message }, { status: error instanceof LogConflict ? 409 : 500 });
}

export async function GET(request: Request) {
  const auth = await authenticatedClient();
  if (auth === "unavailable") return identityUnavailable();
  if (auth === "signed-out") return Response.json({ signedIn: false, meals: [] });

  const url = new URL(request.url);
  let timeZone: string;
  try { timeZone = requestTimeZone(request); }
  catch { return Response.json({ error: "Invalid time zone." }, { status: 400 }); }
  const parsedDate = dateSchema.safeParse(url.searchParams.get("date") ?? calendarDate(new Date(), timeZone));
  if (!parsedDate.success) {
    return Response.json({ error: "Invalid day log date." }, { status: 400 });
  }

  try {
    const revision = await readLogRevision(auth.supabase, auth.userId);
    const meals = await loadDayMeals(auth.supabase, auth.userId, parsedDate.data, timeZone);
    return Response.json({
      signedIn: true, revision,
      userId: auth.userId,
      date: parsedDate.data,
      meals,
    });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  const auth = await authenticatedClient();
  if (auth === "unavailable") return identityUnavailable();
  if (auth === "signed-out") return Response.json({ error: "Authentication required." }, { status: 401 });
  const write = requestLogWrite(request);
  const conflict = rejectChangedOwner(request, auth.userId);
  if (conflict) return conflict;

  const parsed = z.object({ date: dateSchema, meal: mealSchema }).safeParse(await readBoundedJson(request, 128 * 1024).catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid meal payload." }, { status: 400 });
  }

  try {
    const meals = await saveMeal(auth.supabase, auth.userId, parsed.data.date, parsed.data.meal, requestTimeZone(request), write);
    return Response.json({
      signedIn: true, revision: write.committed,
      userId: auth.userId,
      date: parsed.data.date,
      meals,
    });
  } catch (error) {
    return failure(error);
  }
}

export async function PATCH(request: Request) {
  const auth = await authenticatedClient();
  if (auth === "unavailable") return identityUnavailable();
  if (auth === "signed-out") return Response.json({ error: "Authentication required." }, { status: 401 });
  const write = requestLogWrite(request);
  const conflict = rejectChangedOwner(request, auth.userId);
  if (conflict) return conflict;

  const parsed = z.object({
    date: dateSchema,
    mealId: uuidSchema,
    itemId: uuidSchema,
    patch: itemPatchSchema,
  }).safeParse(await readBoundedJson(request, 128 * 1024).catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid meal item update." }, { status: 400 });
  }

  try {
    const meals = await updateDayMealItem(
      auth.supabase,
      auth.userId,
      parsed.data.date,
      parsed.data.mealId,
      parsed.data.itemId,
      parsed.data.patch,
      requestTimeZone(request),
      write,
    );
    return Response.json({
      signedIn: true, revision: write.committed,
      userId: auth.userId,
      date: parsed.data.date,
      meals,
    });
  } catch (error) {
    return failure(error);
  }
}

export async function DELETE(request: Request) {
  const auth = await authenticatedClient();
  if (auth === "unavailable") return identityUnavailable();
  if (auth === "signed-out") return Response.json({ error: "Authentication required." }, { status: 401 });
  const write = requestLogWrite(request);
  const conflict = rejectChangedOwner(request, auth.userId);
  if (conflict) return conflict;

  const parsed = z.object({ date: dateSchema, mealId: uuidSchema }).safeParse(await readBoundedJson(request, 128 * 1024).catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid meal delete request." }, { status: 400 });
  }

  try {
    const meals = await deleteDayMeal(
      auth.supabase,
      auth.userId,
      parsed.data.date,
      parsed.data.mealId,
      requestTimeZone(request),
      write,
    );
    return Response.json({
      signedIn: true, revision: write.committed,
      userId: auth.userId,
      date: parsed.data.date,
      meals,
    });
  } catch (error) {
    return failure(error);
  }
}
