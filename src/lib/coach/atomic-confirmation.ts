import type { SupabaseClient } from "@supabase/supabase-js";
import type { CoachDaySnapshot, CoachMutation, GroceryItem, SavedCoachUndo } from "./types";
import { quantityParts } from "@/lib/grocery-repository";
import { createCoachServiceClient } from "./service-client";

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
  expiresAt: number;
  day: string;
  revision: string;
};

export async function checkCoachConfirmationUnused(action: VerifiedCoachAction) {
  const { data, error } = await createCoachServiceClient().from("coach_confirmation_uses")
    .select("nonce_hash").eq("user_id", action.userId).eq("nonce_hash", action.nonceHash).maybeSingle();
  if (error) throw new Error("Unable to check this action.");
  if (data) throw new Error("That confirmation was already used.");
}

export async function readCoachUndo(userId: string, conversationId: string, revision: string): Promise<SavedCoachUndo | null> {
  const { data, error } = await createCoachServiceClient().rpc("read_coach_undo", {
    p_owner: userId, p_conversation: conversationId, p_revision: revision,
  });
  if (error) throw new Error("Unable to load the saved undo action.");
  return data as SavedCoachUndo | null;
}

export async function saveCoachGroceryChange(
  userId: string, conversationId: string, revision: string, tool: string,
  before: CoachDaySnapshot, items: GroceryItem[],
) {
  const { error } = await createCoachServiceClient().rpc("save_coach_grocery_change", {
    p_owner: userId, p_conversation: conversationId, p_revision: revision, p_day: before.date, p_tool: tool,
    p_items: items.map((item) => ({ ...item, ...quantityParts(item.quantity ?? "1 item") })),
    p_inverse: { kind: "set_grocery", items: before.grocery }, p_label: "the grocery list change",
  });
  if (error) throw new Error("Could not save the grocery change. Refresh the list and try again.");
}

function confirmationChange(action: VerifiedCoachAction, mutation: CoachMutation, before: CoachDaySnapshot, receipt?: SavedCoachUndo | null) {
  if (action.toolName === "undo_last_action" && receipt) return { ...mutation, receiptId: receipt.id };
  if (mutation.kind === "remove_workout") {
    const workout = before.workouts.find((entry) => entry.id === mutation.workoutId);
    if (!workout) throw new Error("Workout is no longer available.");
    return { ...mutation, source: workout.source, inverse: { kind: "add_workout", workout }, label: `deleting ${workout.name}` };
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
) {
  const { data, error } = await createCoachServiceClient().rpc("commit_coach_confirmation", {
    p_owner: action.userId, p_conversation: action.conversationId, p_tool: action.toolName,
    p_nonce: action.nonceHash, p_expires: new Date(action.expiresAt).toISOString(), p_day: action.day,
    p_revision: action.revision, p_cancel: mutation === null,
    p_mutation: mutation ? confirmationChange(action, mutation, before, receipt) : null,
    p_context: mutation ? snapshot.goalContext ?? null : null,
  });
  if (error) throw new Error("Could not commit this change. Refresh Coach and check the saved data.");
  if (data === "used") throw new Error("That confirmation was already used.");
  if (data !== (mutation ? "saved" : "cancelled")) throw new Error("The action changed or expired. Request a fresh card.");
}
