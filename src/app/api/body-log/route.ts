import { readBoundedJson } from "@/lib/bounded-json";
import { rejectChangedOwner } from "@/lib/request-owner";
import { z } from "zod";
import { identityUnavailable, readApiIdentity } from "@/lib/api-identity";
import { clearBodyLogWeight, loadBodyLog, saveBodyLogEntry } from "@/lib/body-log-repository";
import { coachErrorClass } from "@/lib/coach/action-failure";

const bodyLogEntrySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  weightKg: z.number().finite().min(20).max(350).optional(),
  mood: z.number().int().min(1).max(5).optional(),
  waterMl: z.number().int().min(0).max(50000).optional(),
}).refine(
  (entry) => entry.weightKg !== undefined || entry.mood !== undefined || entry.waterMl !== undefined,
  "A body log needs weight, mood, or water.",
);

async function authenticatedClient() {
  const identity = await readApiIdentity();
  if (identity.status !== "authenticated") return identity.status;
  return { supabase: identity.supabase, userId: identity.user.id };
}

const FAILURE_COPY = {
  GET: "Could not load your body log.",
  POST: "Could not save that entry.",
  DELETE: "Could not undo that weigh-in.",
} as const;

function failure(method: keyof typeof FAILURE_COPY, error: unknown) {
  console.error("body_log_request_failed", { method, errorClass: coachErrorClass(error) });
  return Response.json({ error: FAILURE_COPY[method] }, { status: 500 });
}

export async function GET() {
  const auth = await authenticatedClient();
  if (auth === "unavailable") return identityUnavailable();
  if (auth === "signed-out") return Response.json({ signedIn: false, entries: [] });
  try {
    return Response.json({
      signedIn: true,
      userId: auth.userId,
      entries: await loadBodyLog(auth.supabase, auth.userId),
    });
  } catch (error) {
    return failure("GET", error);
  }
}

export async function POST(request: Request) {
  const auth = await authenticatedClient();
  if (auth === "unavailable") return identityUnavailable();
  if (auth === "signed-out") return Response.json({ error: "Authentication required." }, { status: 401 });
  const conflict = rejectChangedOwner(request, auth.userId);
  if (conflict) return conflict;
  const parsed = z.object({
    idempotencyKey: z.string().uuid(),
    entry: bodyLogEntrySchema,
  }).safeParse(await readBoundedJson(request, 8 * 1024).catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid body log payload." }, { status: 400 });
  }
  try {
    return Response.json({
      signedIn: true,
      userId: auth.userId,
      entries: await saveBodyLogEntry(
        auth.supabase,
        auth.userId,
        parsed.data.idempotencyKey,
        parsed.data.entry,
      ),
    });
  } catch (error) {
    return failure("POST", error);
  }
}

/** Undo of a weigh-in on a day that had none: clears that day's weight only. */
export async function DELETE(request: Request) {
  const auth = await authenticatedClient();
  if (auth === "unavailable") return identityUnavailable();
  if (auth === "signed-out") return Response.json({ error: "Authentication required." }, { status: 401 });
  const conflict = rejectChangedOwner(request, auth.userId);
  if (conflict) return conflict;
  const parsed = z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    field: z.literal("weightKg"),
  }).safeParse(await readBoundedJson(request, 1024).catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid body log payload." }, { status: 400 });
  }
  try {
    return Response.json({
      signedIn: true,
      userId: auth.userId,
      entries: await clearBodyLogWeight(auth.supabase, auth.userId, parsed.data.date),
    });
  } catch (error) {
    return failure("DELETE", error);
  }
}
