import { readBoundedJson } from "@/lib/bounded-json";
import { requestLogWrite, readLogRevision, LogConflict } from "@/lib/log-transaction";
import { rejectChangedOwner } from "@/lib/request-owner";
import { z } from "zod";
import type { WorkoutEntry } from "@/lib/coach/types";
import { calendarDate, requestTimeZone } from "@/lib/calendar-day";
import { identityUnavailable, readApiIdentity } from "@/lib/api-identity";
import {
  deleteWorkoutEntry,
  loadWorkoutLog,
  saveWorkoutEntry,
} from "@/lib/workout-log-repository";

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const nonNegativeNumber = z.number().finite().nonnegative();
const exerciseSchema = z.object({
  name: z.string().trim().min(1).max(200),
  sets: nonNegativeNumber.int().optional(),
  reps: nonNegativeNumber.optional(),
  weightKg: nonNegativeNumber.optional(),
});
const workoutSchema = z.object({
  id: z.string().trim().min(1).max(300),
  name: z.string().trim().min(1).max(200),
  category: z.string().trim().min(1).max(100),
  durationMin: nonNegativeNumber.int(),
  loggedAt: z.string().datetime(),
  calories: nonNegativeNumber.optional(),
  distanceMiles: nonNegativeNumber.optional(),
  met: nonNegativeNumber.optional(),
  source: z.enum(["coach", "database", "manual_activity", "manual_edit"]).optional(),
  exercises: z.array(exerciseSchema).max(100).optional(),
  notes: z.string().max(10_000).optional(),
});

async function authenticatedClient() {
  const identity = await readApiIdentity();
  if (identity.status !== "authenticated") return identity.status;
  return { supabase: identity.supabase, userId: identity.user.id };
}

function failure(error: unknown) {
  const message = error instanceof Error ? error.message : "Workout log request failed.";
  return Response.json({ error: message }, { status: error instanceof LogConflict ? 409 : 500 });
}

export async function GET(request: Request) {
  const auth = await authenticatedClient();
  if (auth === "unavailable") return identityUnavailable();
  if (auth === "signed-out") return Response.json({ signedIn: false, workouts: [] });
  let date = new URL(request.url).searchParams.get("date");
  if (date === null) {
    // Resolve the zone only when it decides the day, so a request that names a
    // date is not newly rejected over its zone header.
    try { date = calendarDate(new Date(), requestTimeZone(request)); }
    catch { return Response.json({ error: "Invalid time zone." }, { status: 400 }); }
  }
  const parsedDate = dateSchema.safeParse(date);
  if (!parsedDate.success) {
    return Response.json({ error: "Invalid workout log date." }, { status: 400 });
  }
  try {
    const revision = await readLogRevision(auth.supabase, auth.userId);
    return Response.json({
      signedIn: true, revision,
      userId: auth.userId,
      date: parsedDate.data,
      workouts: await loadWorkoutLog(auth.supabase, auth.userId, parsedDate.data),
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
  const parsed = z.object({ date: dateSchema, workout: workoutSchema }).safeParse(
    await readBoundedJson(request, 128 * 1024).catch(() => null),
  );
  if (!parsed.success) {
    return Response.json({ error: "Invalid workout payload." }, { status: 400 });
  }
  try {
    return Response.json({
      signedIn: true,
      userId: auth.userId,
      date: parsed.data.date,
      workouts: await saveWorkoutEntry(
        auth.supabase,
        auth.userId,
        parsed.data.date,
        parsed.data.workout as WorkoutEntry,
        write,
      ),
      revision: write.committed,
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
  const parsed = z.object({
    date: dateSchema,
    workoutId: z.string().trim().min(1).max(300),
  }).safeParse(await readBoundedJson(request, 8 * 1024).catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid workout delete request." }, { status: 400 });
  }
  try {
    return Response.json({
      signedIn: true,
      userId: auth.userId,
      date: parsed.data.date,
      workouts: await deleteWorkoutEntry(
        auth.supabase,
        auth.userId,
        parsed.data.date,
        parsed.data.workoutId,
        write,
      ),
      revision: write.committed,
    });
  } catch (error) {
    return failure(error);
  }
}
