import { actionId } from "./action-id";
import { createHash } from "node:crypto";
import { quantityParts } from "@/lib/grocery-repository";
import type { DailyGoalContext } from "@/lib/goal-context";
import type { ToolContext, ToolRunResult } from "./types";
import type { WorkoutDraft } from "./tools/workout-tools";
import { createCoachServiceClient } from "./service-client";

const workoutTools = new Set(["plan_workout", "start_workout_session", "log_set", "end_workout_session"]);
const writeTools = new Set(["log_meal", "log_custom_meal", "log_recipe_as_meal", "log_workout", "log_weight", "log_mood",
  "log_water", "add_grocery_item", "check_grocery_item", "add_recipe_to_grocery_list"]);

export function toolTransaction(owner: string, conversation: string, turnKey: string, ordinal: number, tool: string, input: unknown) {
  if (!workoutTools.has(tool) && !writeTools.has(tool)) return null;
  const hash = (value: string) => createHash("sha256").update(value).digest("hex");
  const request = actionId(owner, turnKey, ordinal);
  return { owner, conversation, request, tool, hash: hash(JSON.stringify(input)), workout: workoutTools.has(tool) };
}
type Transaction = NonNullable<ReturnType<typeof toolTransaction>>;

export async function loadToolReceipt(tx: Transaction): Promise<ToolRunResult | null> {
  const { data, error } = await createCoachServiceClient().from("coach_tool_receipts")
    .select("conversation_id,tool,input_hash,result").eq("user_id", tx.owner).eq("request_id", tx.request)
    .gt("expires_at", new Date().toISOString()).maybeSingle();
  if (error) throw new Error("Unable to check the previous action.");
  if (data && (data.conversation_id !== tx.conversation || data.tool !== tx.tool || data.input_hash !== tx.hash)) {
    throw new Error("The retried action changed. Start a new request.");
  }
  return data?.result as ToolRunResult | null ?? null;
}

export async function loadWorkoutDraft(tx: Transaction): Promise<WorkoutDraft> {
  const { data, error } = await createCoachServiceClient().from("coach_workout_drafts")
    .select("state").eq("user_id", tx.owner).eq("conversation_id", tx.conversation)
    .gt("expires_at", new Date().toISOString()).maybeSingle();
  if (error) throw new Error("Unable to load this workout session. Retry in a moment.");
  return data?.state ?? { plans: [] };
}

/** photoId: the photo the card belongs to, or for a save the use of one meal from it (photoMealUse). */
export type PhotoReviewCard = { nonceHash: string; expiresAt: number; photoId: string };

/**
 * The save or the cancel of a photo review card. One database transaction uses the card
 * and saves the meal, so Yes and Cancel arriving together cannot both take effect, and a
 * second card for the same photo cannot save a second copy.
 *   saved: this call saved the meal.            replayed: this card had already saved it.
 *   cancelled: this call cancelled the card.    used: the card was cancelled before.
 *   other_card: another card for the photo saved first.   unavailable: expired or archived.
 */
export async function commitCoachPhotoReview(tx: Transaction, card: PhotoReviewCard, zone: string, correlation: string,
  save: { revision: string; result: ToolRunResult; ctx: ToolContext; goalContext?: DailyGoalContext } | null,
): Promise<{ outcome: "saved" | "replayed" | "cancelled" | "used" | "other_card" | "unavailable"; result?: ToolRunResult }> {
  const { data, error } = await createCoachServiceClient().rpc("commit_coach_photo_review", {
    p_owner: tx.owner, p_conversation: tx.conversation, p_request: tx.request, p_tool: tx.tool, p_hash: tx.hash,
    p_nonce: card.nonceHash, p_expires: new Date(card.expiresAt).toISOString(), p_photo: card.photoId, p_cancel: save === null,
    p_revision: save?.revision ?? null, p_day: save?.ctx.snapshot.date ?? null, p_zone: zone, p_result: save?.result ?? null,
    p_context: save?.goalContext ?? null, p_undo: save?.ctx.pendingUndo ?? null,
  }).setHeader("x-fuelwell-correlation-id", correlation);
  if (error) throw Object.assign(new Error("Could not commit this action. Refresh Coach and try again."), { code: error.code });
  return data as Awaited<ReturnType<typeof commitCoachPhotoReview>>;
}

export async function commitCoachTool(tx: Transaction, revision: string, zone: string, correlation: string,
  result: ToolRunResult, ctx: ToolContext, goalContext?: DailyGoalContext): Promise<ToolRunResult> {
  const grocery = result.mutations?.find((m) => m.kind === "set_grocery");
  const { data, error } = await createCoachServiceClient().rpc("commit_coach_tool", {
    p_owner: tx.owner, p_conversation: tx.conversation, p_request: tx.request, p_tool: tx.tool, p_hash: tx.hash,
    p_revision: revision, p_day: ctx.snapshot.date, p_zone: zone, p_result: result, p_context: goalContext ?? null,
    p_workout: tx.workout ? ctx.workoutDraft : null, p_undo: ctx.pendingUndo ?? null,
    p_grocery: grocery?.items.map((item) => ({ ...item, ...quantityParts(item.quantity ?? "1 item") })) ?? null,
  }).setHeader("x-fuelwell-correlation-id", correlation);
  if (error) throw Object.assign(new Error("Could not commit this action. Refresh Coach and try again."), { code: error.code });
  return data as ToolRunResult;
}
