import type { SupabaseClient } from "@supabase/supabase-js";
import type { CoachDaySnapshot, CoachMutation, SavedCoachUndo } from "./types";
import { createCoachServiceClient } from "./service-client";
import { CoachConfirmationOutcome } from "./action-failure";

export async function readCoachActionRevision(db: SupabaseClient, userId: string): Promise<string> {
  const { data, error } = await db.from("coach_action_revisions")
    .select("revision").eq("user_id", userId).single();
  if (error || !data?.revision) throw new Error("Unable to read Coach action revision.");
  return data.revision;
}

export type VerifiedCoachAction = {
  userId: string;
  conversationId: string;
  toolName: string;
  nonceHash: string;
  correlationId: string;
  expiresAt: number;
  day: string;
  revision: string;
};

export async function checkCoachConfirmationUnused(action: VerifiedCoachAction) {
  const db = createCoachServiceClient();
  const { data, error } = await db.from("coach_confirmation_uses")
    .select("consumed_at").eq("user_id", action.userId).eq("nonce_hash", action.nonceHash).maybeSingle();
  if (error) throw new Error("Unable to check this action.");
  if (!data) return;
  // commit_coach_confirmation writes the use and its audit row in one transaction, so both
  // carry that transaction's timestamp. Anything other than exactly one match stays unknown.
  const { data: rows } = await db.from("coach_audit").select("result_summary")
    .eq("user_id", action.userId).eq("tool", action.toolName).eq("ts", data.consumed_at)
    .in("result_summary", ["mutation-saved", "cancelled-confirmation"]).limit(2);
  const firstUse = rows?.length !== 1 ? undefined
    : rows[0].result_summary === "mutation-saved" ? "saved" as const : "cancelled" as const;
  throw new CoachConfirmationOutcome("used", "That confirmation was already used.", firstUse);
}

export async function readCoachUndo(userId: string, conversationId: string, revision: string): Promise<SavedCoachUndo | null> {
  const { data, error } = await createCoachServiceClient().rpc("read_coach_undo", {
    p_owner: userId, p_conversation: conversationId, p_revision: revision,
  });
  if (error) throw new Error("Unable to load the saved undo action.");
  return data as SavedCoachUndo | null;
}

function confirmationChange(action: VerifiedCoachAction, mutation: CoachMutation, before: CoachDaySnapshot, receipt?: SavedCoachUndo | null) {
  if (action.toolName === "undo_last_action" && receipt) {
    // Restoring deleted rows requires their private SQL snapshot. Undoing a
    // newly added entry uses the normal guarded deletion on the same revision.
    return ["add_meal", "add_workout", "set_grocery"].includes(mutation.kind)
      ? { ...mutation, receiptId: receipt.id } : mutation;
  }
  if (mutation.kind === "remove_workout") {
    const workout = before.workouts.find((entry) => entry.id === mutation.workoutId);
    if (!workout) throw new Error("Workout is no longer available.");
    return { ...mutation, source: workout.source, inverse: { kind: "add_workout", workout }, label: `deleting ${workout.name}` };
  }
  if (mutation.kind === "update_meal") {
    const original = before.meals.find((meal) => meal.id === mutation.mealId);
    if (!original) throw new Error("Meal is no longer available.");
    return { ...mutation, inverse: { kind: "update_meal", mealId: original.id, meal: original }, label: "editing the meal" };
  }
  if (mutation.kind === "remove_meal") {
    const meal = before.meals.find((entry) => entry.id === mutation.mealId);
    if (!meal) throw new Error("Meal is no longer available.");
    return { ...mutation, inverse: { kind: "add_meal", meal }, label: `deleting ${meal.name}` };
  }
  if (mutation.kind === "set_grocery") {
    return { ...mutation, inverse: { kind: "set_grocery", items: before.grocery }, label: "clearing the grocery list" };
  }
  return mutation;
}

export async function commitCoachConfirmation(
  action: VerifiedCoachAction,
  mutation: CoachMutation | null,
  snapshot: CoachDaySnapshot,
  before: CoachDaySnapshot,
  receipt?: SavedCoachUndo | null,
  timeZone = "UTC",
) {
  const { data, error } = await createCoachServiceClient().rpc("commit_coach_confirmation_in_zone", {
    p_zone: timeZone,
    p_owner: action.userId, p_conversation: action.conversationId, p_tool: action.toolName,
    p_nonce: action.nonceHash, p_expires: new Date(action.expiresAt).toISOString(), p_day: action.day,
    p_revision: action.revision, p_cancel: mutation === null,
    p_mutation: mutation ? confirmationChange(action, mutation, before, receipt) : null,
    p_context: mutation ? snapshot.goalContext ?? null : null,
  }).setHeader("x-fuelwell-correlation-id", action.correlationId);
  if (error) {
    throw Object.assign(new Error("Could not commit this change. Refresh Coach and check the saved data."), { code: error.code });
  }
  if (data === "used") throw new CoachConfirmationOutcome("used", "That confirmation was already used.");
  if (data !== (mutation ? "saved" : "cancelled")) {
    throw new CoachConfirmationOutcome("stale", "The action changed or expired. Request a fresh card.");
  }
}
