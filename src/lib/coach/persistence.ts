import { actionId } from "./action-id";
import { goalPlanWriteSchema } from "@/lib/goal-target-policy";
import { goalWriteError, type GoalWrite } from "@/lib/goal-change-confirmation";
import { createCoachServiceClient } from "./service-client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Buffer } from "buffer";
import type { ArtifactSpec, CoachAttachment } from "./types";
import {
  buildCoachKnowledgeFromProfile,
  type CoachKnowledgeBase,
  type CoachProfileKnowledgeInput,
} from "@/lib/coach/knowledge";
import type { GoalPlan, IntegrationDailySummary } from "@/lib/goal-context";
import { mergeOwnProfilePreferences } from "@/lib/authenticated-storage-repository";

/**
 * Server-side Supabase persistence for signed-in users. Preview users skip
 * all of this (their conversation lives in localStorage on the client; cost
 * and audit fall back to the in-memory stores in cost.ts / audit.ts).
 * All queries run through the user-scoped client, so RLS applies.
 */

export async function ensureConversation(
  supabase: SupabaseClient,
  userId: string,
  conversationId?: string
): Promise<string | null> {
  if (conversationId) {
    const { data, error } = await supabase
      .from("coach_conversations")
      .select("id")
      .eq("id", conversationId)
      .eq("user_id", userId)
      .is("archived_at", null)
      .maybeSingle();
    if (error) throw new Error(`Unable to verify Coach conversation: ${error.message}`);
    return data?.id ?? null;
  }
  const { data, error } = await supabase
    .from("coach_conversations")
    .insert({ user_id: userId })
    .select("id")
    .single();
  if (error) {
    throw new Error(`Unable to create Coach conversation: ${error.message}`);
  }
  return data.id;
}

export async function saveMessages(
  supabase: SupabaseClient,
  conversationId: string,
  rows: Array<{
    role: "user" | "assistant";
    content: string;
    /** The turn came with an image. Kept on the row so the next turn can be told. */
    image?: boolean;
    toolCalls?: unknown[];
    artifacts?: ArtifactSpec[];
    model?: string;
    tokensIn?: number;
    tokensOut?: number;
  }>,
  requestKey: string,
): Promise<void> {
  const { error } = await supabase.from("coach_messages").upsert(
    rows.map((r) => ({
      id: actionId(conversationId, requestKey, r.role),
      conversation_id: conversationId,
      role: r.role,
      content_jsonb: { text: r.content, ...(r.image ? { image: true } : {}) },
      tool_calls_jsonb: r.toolCalls ?? [],
      artifacts_jsonb: r.artifacts ?? [],
      model: r.model,
      tokens_in: r.tokensIn ?? 0,
      tokens_out: r.tokensOut ?? 0,
    })), { onConflict: "id", ignoreDuplicates: true },
  );
  if (error) throw new Error(`Unable to save Coach messages: ${error.message}`);
}

export async function loadRecentMessages(
  supabase: SupabaseClient,
  userId: string,
  options?: { limit?: number; before?: string; conversationId?: string }
): Promise<{
  conversationId: string | null;
  messages: Array<{ role: "user" | "assistant"; content: string; artifacts: ArtifactSpec[]; image?: true }>;
  hasMore: boolean;
  nextBefore: string | null;
}> {
  const limit = Math.min(Math.max(Math.trunc(options?.limit ?? 30), 1), 100);
  let conversationQuery = supabase
    .from("coach_conversations")
    .select("id")
    .eq("user_id", userId)
    .is("archived_at", null);
  if (options?.conversationId) conversationQuery = conversationQuery.eq("id", options.conversationId);
  const { data: convo, error: conversationError } = await conversationQuery
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (conversationError) throw new Error(`Unable to load Coach conversation: ${conversationError.message}`);
  if (!convo) return { conversationId: null, messages: [], hasMore: false, nextBefore: null };

  let query = supabase
    .from("coach_messages")
    .select("role, content_jsonb, artifacts_jsonb, created_at")
    .eq("conversation_id", convo.id);
  if (options?.before) query = query.lt("created_at", options.before);
  // Fetch one extra row so hasMore reflects reality, not a guess.
  const { data: rows, error: messagesError } = await query.order("created_at", { ascending: false }).limit(limit + 1);
  if (messagesError) throw new Error(`Unable to load Coach messages: ${messagesError.message}`);

  const hasMore = (rows ?? []).length > limit;
  const page = (rows ?? []).slice(0, limit);
  const nextBefore = hasMore ? ((page[page.length - 1]?.created_at as string | undefined) ?? null) : null;

  return {
    conversationId: convo.id,
    hasMore,
    nextBefore,
    messages: page
      .reverse()
      .map((r) => ({
        role: r.role as "user" | "assistant",
        content: (r.content_jsonb as { text?: string })?.text ?? "",
        artifacts: (r.artifacts_jsonb as ArtifactSpec[]) ?? [],
        ...((r.content_jsonb as { image?: unknown })?.image === true ? { image: true as const } : {}),
      })),
  };
}

const COACH_ARTIFACT_BUCKET = "coach-artifacts";

function safeFileSegment(input: string): string {
  const cleaned = input
    .normalize("NFKD")
    .replace(/[^\w.\-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 90);

  return cleaned || "attachment";
}

function attachmentBytes(attachment: CoachAttachment): Buffer | null {
  if (attachment.data) return Buffer.from(attachment.data, "base64");
  if (attachment.text) return Buffer.from(attachment.text, "utf8");
  return null;
}

export async function saveCoachUploadedArtifacts(
  supabase: SupabaseClient,
  row: {
    userId: string;
    conversationId: string;
    attachments: CoachAttachment[];
  }
): Promise<void> {
  if (row.attachments.length === 0) return;

  for (const attachment of row.attachments) {
    const safeName = safeFileSegment(attachment.name);
    const storagePath = `${row.userId}/${row.conversationId}/${attachment.id}-${safeName}`;
    const bytes = attachmentBytes(attachment);
    let uploadedPath: string | null = null;

    if (bytes) {
      const { error: uploadError } = await supabase.storage
        .from(COACH_ARTIFACT_BUCKET)
        .upload(storagePath, bytes, {
          contentType: attachment.mediaType,
          upsert: true,
        });

      if (uploadError) {
        throw new Error(`Unable to save Coach attachment: ${uploadError.message}`);
      } else {
        uploadedPath = storagePath;
      }
    }

    const { error } = await supabase.from("coach_uploaded_artifacts").upsert(
      {
        user_id: row.userId,
        conversation_id: row.conversationId,
        attachment_id: attachment.id,
        file_name: attachment.name,
        media_type: attachment.mediaType,
        kind: attachment.kind,
        size_bytes: attachment.size,
        storage_bucket: COACH_ARTIFACT_BUCKET,
        storage_path: uploadedPath,
        text_excerpt: attachment.text?.slice(0, 2000) ?? null,
        metadata_jsonb: {
          hasPayload: Boolean(bytes),
          persistedToStorage: Boolean(uploadedPath),
        },
      },
      { onConflict: "user_id,attachment_id" },
    );

    if (error) throw new Error(`Unable to save Coach attachment metadata: ${error.message}`);
  }
}

export async function loadRecentCoachUploadedArtifacts(
  supabase: SupabaseClient,
  userId: string
): Promise<
  Array<{
    id: string;
    fileName: string;
    mediaType: string;
    kind: CoachAttachment["kind"];
    sizeBytes: number;
    storagePath: string | null;
    createdAt: string;
  }>
> {
  const { data, error } = await supabase
    .from("coach_uploaded_artifacts")
    .select("id, file_name, media_type, kind, size_bytes, storage_path, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    throw new Error(`Unable to load Coach attachments: ${error.message}`);
  }

  return (data ?? []).map((artifact) => ({
    id: artifact.id,
    fileName: artifact.file_name,
    mediaType: artifact.media_type,
    kind: artifact.kind as CoachAttachment["kind"],
    sizeBytes: artifact.size_bytes ?? 0,
    storagePath: artifact.storage_path ?? null,
    createdAt: artifact.created_at,
  }));
}

export async function loadCoachKnowledge(
  supabase: SupabaseClient,
  userId: string,
): Promise<CoachKnowledgeBase | null> {
  const { data, error } = await supabase
    .from("coach_knowledge_bases")
    .select("knowledge_jsonb")
    .eq("source_version", 1)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    throw new Error(`Unable to load Coach knowledge: ${error.message}`);
  }
  const existing = data?.knowledge_jsonb as CoachKnowledgeBase | null;
  if (existing?.userId === userId) return existing;

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select(
      "display_name, goal, activity_level, dietary_preference, weight_kg, height_cm, allergies, meals_per_day, experience_level, preferences_jsonb"
    )
    .eq("id", userId)
    .maybeSingle();

  if (profileError) {
    throw new Error(`Unable to load the profile for Coach: ${profileError.message}`);
  }

  return profile ? buildCoachKnowledgeFromProfile(userId, profile as CoachProfileKnowledgeInput) : null;
}

export async function persistCoachKnowledge(
  knowledge: CoachKnowledgeBase,
): Promise<void> {
  const { error } = await createCoachServiceClient().from("coach_knowledge_bases").upsert(
    {
      user_id: knowledge.userId,
      knowledge_jsonb: knowledge,
      source_version: 1,
      updated_at: knowledge.updatedAt,
    },
    { onConflict: "user_id" },
  );
  if (error) throw new Error(`Unable to save Coach knowledge: ${error.message}`);
}

/**
 * Merge a coach set_preferences patch into profiles.preferences_jsonb so
 * preference changes made in chat survive across devices and sessions.
 * The security-invoker RPC merges against the current authenticated user's
 * row atomically, avoiding lost updates from concurrent tabs or Coach turns.
 */
export async function mergeProfilePreferences(
  supabase: SupabaseClient,
  _userId: string,
  patch: Record<string, unknown>
): Promise<void> {
  await mergeOwnProfilePreferences(supabase, patch);
}

export async function insertSupabaseAudit(
  _supabase: SupabaseClient,
  row: {
    userId: string; tool: string; args: unknown; resultSummary: string; correlationId: string;
    /** Set for a row that records a repeat of one request: the request it repeats. */
    replayOf?: string;
  }
): Promise<void> {
  if (row.tool === "provider_incident") {
    const { error } = await createCoachServiceClient().rpc("queue_coach_incident", {
      p_owner: row.userId, p_trace: row.correlationId, p_incident: row.args,
    });
    if (error) throw new Error("Unable to queue provider telemetry.");
    return;
  }
  const db = createCoachServiceClient();
  const failed = (error: { code?: string }) =>
    Object.assign(new Error("Unable to record Coach activity."), { code: error.code });
  if (row.replayOf) {
    // A client can resend one request without limit and audit rows stay for the life of the
    // account, so one request leaves at most one replay row a minute, as commit_coach_tool does.
    const { data, error } = await db.from("coach_audit").select("id")
      .eq("user_id", row.userId).eq("tool", row.tool).eq("result_summary", row.resultSummary)
      .eq("args_jsonb->>request_id", row.replayOf).gt("ts", new Date(Date.now() - 60_000).toISOString()).limit(1);
    if (error) throw failed(error);
    if (data?.length) return;
  }
  const { error } = await db.from("coach_audit").insert({
    user_id: row.userId,
    correlation_id: row.correlationId,
    tool: row.tool,
    args_jsonb: row.replayOf ? { ...(row.args as Record<string, unknown> | null), request_id: row.replayOf } : row.args ?? {},
    result_summary: row.resultSummary,
  });
  if (error) throw failed(error);
}

// save_goal_with_history may be executed by the service key only (20261203130000).
export async function persistGoalPlan(
  service: SupabaseClient, userId: string, plan: GoalPlan, reason: string, write: GoalWrite,
): Promise<GoalPlan> {
  const { data, error } = await service.rpc("save_goal_with_history", {
    p_owner: userId, p_goal: goalPlanWriteSchema.parse(plan), p_before: write.before, p_confirmed: write.confirmed,
    p_reason: reason, p_key: write.key ?? crypto.randomUUID(),
  });
  if (error || !data) throw goalWriteError(error, "Unable to save the goal and its history.");
  return { ...plan, id: data };
}

export async function persistIntegrationSummary(
  supabase: SupabaseClient, userId: string, summary: IntegrationDailySummary,
): Promise<void> {
  const { error } = await supabase.rpc("save_integration_with_summary", { p_owner: userId, p_summary: summary });
  if (error) throw new Error("Unable to save the connected account and its daily summary.");
}

export type CoachConversationSummary = { id: string; startedAt: string; title: string; active: boolean };

/**
 * The signed-in user's recent chats for the desktop history pane (COA-03), newest first.
 * Both reads filter on `user_id` as well as RLS, and the title is the chat's first user line.
 */
export async function listCoachConversations(
  supabase: SupabaseClient,
  userId: string,
  limit = 20,
): Promise<CoachConversationSummary[]> {
  const { data: rows, error } = await supabase
    .from("coach_conversations")
    .select("id, started_at, archived_at")
    .eq("user_id", userId)
    .order("started_at", { ascending: false })
    .limit(Math.min(Math.max(Math.trunc(limit), 1), 50));
  if (error) throw new Error(`Unable to list Coach conversations: ${error.message}`);
  const conversations = rows ?? [];
  if (conversations.length === 0) return [];
  const { data: firsts, error: messagesError } = await supabase
    .from("coach_messages")
    .select("conversation_id, content_jsonb, created_at")
    .in("conversation_id", conversations.map((row) => row.id as string))
    .eq("role", "user")
    .order("created_at", { ascending: true })
    .limit(500);
  if (messagesError) throw new Error(`Unable to list Coach conversations: ${messagesError.message}`);
  const titles = new Map<string, string>();
  for (const row of firsts ?? []) {
    const id = row.conversation_id as string;
    const text = ((row.content_jsonb as { text?: string })?.text ?? "").trim();
    if (!titles.has(id) && text) titles.set(id, text.replace(/\s+/g, " ").slice(0, 80));
  }
  return conversations
    .map((row) => ({
      id: row.id as string,
      startedAt: row.started_at as string,
      title: titles.get(row.id as string) ?? "",
      active: row.archived_at === null,
    }))
    .filter((row) => row.title || row.active);
}

/** One past chat, read-only, only when it belongs to `userId`. */
export async function loadCoachConversationMessages(
  supabase: SupabaseClient,
  userId: string,
  conversationId: string,
): Promise<Array<{ role: "user" | "assistant"; content: string; artifacts: ArtifactSpec[] }> | null> {
  const { data: owned, error } = await supabase
    .from("coach_conversations")
    .select("id")
    .eq("id", conversationId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`Unable to load Coach conversation: ${error.message}`);
  if (!owned) return null;
  const { data: rows, error: messagesError } = await supabase
    .from("coach_messages")
    .select("role, content_jsonb, artifacts_jsonb, created_at")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true })
    .limit(200);
  if (messagesError) throw new Error(`Unable to load Coach messages: ${messagesError.message}`);
  return (rows ?? []).map((r) => ({
    role: r.role as "user" | "assistant",
    content: (r.content_jsonb as { text?: string })?.text ?? "",
    artifacts: (r.artifacts_jsonb as ArtifactSpec[]) ?? [],
  }));
}
