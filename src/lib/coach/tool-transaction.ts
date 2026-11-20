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
  const id = hash(JSON.stringify([owner, turnKey, ordinal]));
  const request = `${id.slice(0, 8)}-${id.slice(8, 12)}-4${id.slice(13, 16)}-8${id.slice(17, 20)}-${id.slice(20, 32)}`;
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

export async function commitCoachTool(tx: Transaction, revision: string, zone: string, correlation: string,
  result: ToolRunResult, ctx: ToolContext, goalContext?: DailyGoalContext): Promise<ToolRunResult> {
  const grocery = result.mutations?.find((m) => m.kind === "set_grocery");
  const { data, error } = await createCoachServiceClient().rpc("commit_coach_tool", {
    p_owner: tx.owner, p_conversation: tx.conversation, p_request: tx.request, p_tool: tx.tool, p_hash: tx.hash,
    p_revision: revision, p_day: ctx.snapshot.date, p_zone: zone, p_result: result, p_context: goalContext ?? null,
    p_workout: tx.workout ? ctx.workoutDraft : null, p_undo: ctx.pendingUndo ?? null,
    p_grocery: grocery?.items.map((item) => ({ ...item, ...quantityParts(item.quantity ?? "1 item") })) ?? null,
  }).setHeader("x-fuelwell-correlation-id", correlation);
  if (error) throw new Error("Could not commit this action. Refresh Coach and try again.");
  return data as ToolRunResult;
}
