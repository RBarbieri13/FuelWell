import {
  toolTransaction, loadToolReceipt, loadWorkoutDraft, commitCoachTool, commitCoachPhotoReview, type PhotoReviewCard,
} from "@/lib/coach/tool-transaction";
import { calendarDate, requestTimeZone } from "@/lib/calendar-day";
import { coachImageTypes, coachTextTypes, MAX_COACH_ATTACHMENT_BYTES } from "@/lib/coach/types";
import { previewSnapshotSchema } from "@/lib/coach/preview-snapshot";
import { MeteringError, meteredProviderCall, providerAttemptIds } from "@/lib/coach/paid-usage";
import { readBoundedJson } from "@/lib/bounded-json";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { readAppIdentity } from "@/lib/app-identity";
import { SAMPLE_USER } from "@/lib/preview-session";
import { readCoachActionRevision, readCoachUndo, checkCoachConfirmationUnused, commitCoachConfirmation, type VerifiedCoachAction } from "@/lib/coach/atomic-confirmation";
import { loadCoachDaySnapshot } from "@/lib/coach/server-snapshot";
import { coachHistorySource } from "@/lib/coach/history";
import { loadMealsByDay } from "@/lib/day-log-repository";
import { previewKindCookieValue, previewKindFor } from "@/lib/preview-kind-cookie";
import { confirmSubjectFrom } from "@/lib/coach/confirm-subject";
import { buildSystemPrompt } from "@/lib/coach/system-prompt";
import {
  buildCoachKnowledgeBase,
  type CoachKnowledgeBase,
  formatKnowledgeForPrompt,
  mergeCoachKnowledge,
  retrieveCoachKnowledge,
} from "@/lib/coach/knowledge";
import {
  evaluateBudget,
  evaluatePaidProviderAccess,
} from "@/lib/coach/cost";
import {
  classifyProviderError,
  createSanitizedProviderIncident,
  getProviderHealth,
  markProviderSuccess,
  providerErrorStatus,
  recordProviderIncident,
  type ProviderFailureClass,
} from "@/lib/coach/provider-health";
import {
  createCoachProviderClient,
  providerModelCandidates,
  resolveCoachProviderConfig,
} from "@/lib/coach/provider-client";
import { getTool, toAnthropicTools } from "@/lib/coach/registry";
import "@/lib/coach/tools";
import type {
  ArtifactSpec,
  CoachAttachment,
  CoachDaySnapshot,
  CoachMutation,
  CoachToolDef,
  CoachSseEvent,
  CoachTurnMessage,
  CoachTurnRequest,
  ToolContext,
  ToolRunResult,
} from "@/lib/coach/types";
import { applySnapshotMutation } from "@/lib/coach/apply-mutation";
import { parseDirectMealLog } from "@/lib/coach/direct-meal-log";
import { parseDirectWorkoutLog } from "@/lib/coach/direct-workout-log";
import { enforceVoice, redactPii } from "@/lib/coach/voice-filter";
import { writeAudit } from "@/lib/coach/audit";
import {
  CoachConfirmationOutcome, confirmationFirstUse, confirmationOutcome, logCoachActionFailure, logCoachAuditFailure,
  logCoachReplayAuditFailure,
} from "@/lib/coach/action-failure";
import {
  PHOTO_REVIEW, PHOTO_REVIEW_SUBJECT, isPhotoEstimate, photoReviewCardInput, photoReviewPrompt, photoReviewRequestKey, photoReviewTarget,
  photoReviewTurn,
} from "@/lib/coach/photo-review";
import type { MealRecord } from "@/lib/fuelwell-data";
import { actionId } from "@/lib/coach/action-id";
import { normalizeGroceryInput } from "@/lib/grocery-normalization";
import {
  hashCoachConfirmationNonce,
  issueCoachConfirmationToken,
  verifyCoachConfirmationToken,
} from "@/lib/coach/confirmation";
import {
  ensureConversation,
  insertSupabaseAudit,
  loadCoachKnowledge,
  loadRecentMessages,
  persistCoachKnowledge,
  saveCoachUploadedArtifacts,
  saveMessages,
} from "@/lib/coach/persistence";

export const maxDuration = 120;

/**
 * Model routing: haiku for default turns (fast/cheap). Sonnet when the turn
 * is "complex": long user message (>500 chars), long conversation (>16
 * messages), or a multi-step planning ask. Override with COACH_MODEL env var
 * (useful for evals); set COACH_MODEL=claude-sonnet-4-6 to force the larger
 * model everywhere.
 */
const HAIKU = "claude-haiku-4-5";
const SONNET = "claude-sonnet-4-6";
const MAX_TOOL_ROUNDS = 5; // E5: per-turn tool-call circuit breaker
const WEB_SEARCH_REQUEST =
  /\b(current|latest|today|recent|new|news|online|web|internet|search|look up|lookup|source|sources|cite|citation|price|available|availability|menu near|near me)\b/i;

function pickModel(req: CoachTurnRequest): string {
  if (process.env.COACH_MODEL) return process.env.COACH_MODEL;
  const last = req.messages[req.messages.length - 1]?.content ?? "";
  const hasAttachments = req.messages.some((m) => (m.attachments?.length ?? 0) > 0);
  if (hasAttachments) return SONNET;
  if (WEB_SEARCH_REQUEST.test(last)) return SONNET;
  const planning = /\bplan\b|\bweek\b|meal plan|recover my day|strategy/i.test(last);
  if (last.length > 500 || req.messages.length > 16 || planning) return SONNET;
  return HAIKU;
}

function envFlag(value: string | undefined): boolean | null {
  if (!value) return null;
  if (/^(1|true|yes|on)$/i.test(value)) return true;
  if (/^(0|false|no|off)$/i.test(value)) return false;
  return null;
}

function shouldOfferWebSearch(text: string): boolean {
  const explicit = envFlag(process.env.COACH_ENABLE_WEB_SEARCH);
  if (explicit !== null) return explicit;
  return WEB_SEARCH_REQUEST.test(text);
}

function toCoachAnthropicTools(includeWebSearch: boolean): Anthropic.ToolUnion[] {
  const tools = toAnthropicTools() as Anthropic.ToolUnion[];
  if (!includeWebSearch) return tools;
  return [
    ...tools,
    {
      name: "web_search",
      type: "web_search_20250305",
      max_uses: 3,
    },
  ];
}

function isWebSearchUnavailable(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /web_search|server tool|tool/i.test(message) && /unavailable|not enabled|unsupported|invalid|permission|beta/i.test(message);
}

function buildProviderFallbackReply(userText: string, snapshot: CoachDaySnapshot): string {
  const name = snapshot.profile.displayName?.trim();
  // The same remaining figures the tools and the system prompt read.
  const left = snapshot.goalContext?.remaining;
  const proteinLeft = Math.max(0, left?.protein ?? snapshot.targets.protein - snapshot.totals.protein);
  const caloriesLeft = Math.max(0, left?.calories ?? snapshot.targets.calories - snapshot.totals.calories);
  const lower = userText.toLowerCase();

  if (/\bprotein\b|\bmeal\b|\beat\b|\brecipe\b|\bdinner\b|\blunch\b|\bbreakfast\b/.test(lower)) {
    return [
      `${name ? `${name}, ` : ""}the live AI provider is temporarily unavailable, but I can still make the next FuelWell decision from your current day.`,
      "",
      `You have about ${caloriesLeft.toLocaleString()} calories and ${proteinLeft}g protein left against today’s targets.`,
      "",
      "A strong protein meal would be:",
      "- Grilled chicken or salmon bowl",
      "- Rice or sweet potato if you still need carbs",
      "- A large serving of greens",
      "- Greek yogurt or cottage cheese if you need more protein without much prep",
      "",
      "For a quick target, aim for 35-50g protein and keep the meal simple enough that you will actually log it.",
    ].join("\n");
  }

  if (/\bworkout\b|\bexercise\b|\bmove\b|\brun\b|\bwalk\b|\blift\b/.test(lower)) {
    return [
      "The live AI provider is temporarily unavailable, but FuelWell can still make a practical movement call.",
      "",
      "Choose the lowest-friction option that you can complete today:",
      "- 20-30 minutes walking for recovery and consistency",
      "- Zone 2 bike or jog if you feel fresh",
      "- A short full-body strength session if you have not lifted recently",
      "",
      "Log the minutes and intensity afterward so today’s activity and nutrition review stay aligned.",
    ].join("\n");
  }

  return [
    "The live AI provider is temporarily unavailable, so I’m using FuelWell’s local fallback instead of showing you a raw provider error.",
    "",
    `Today: ${snapshot.totals.calories.toLocaleString()} calories logged, ${snapshot.totals.protein}g protein logged, ${caloriesLeft.toLocaleString()} calories left, and ${proteinLeft}g protein left.`,
    "",
    "You can still log meals, review macros, and make a next clean choice. Try asking for a meal, workout, grocery, or daily review action.",
  ].join("\n");
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function summarizeConfirmedTool(toolName: string, modelResult: unknown, input: unknown): string {
  const result = asRecord(modelResult);
  const args = asRecord(input);

  switch (toolName) {
    case "add_grocery_item": {
      const normalized = normalizeGroceryInput(
        String(result.name ?? args.name ?? "item"),
        String(result.quantity ?? args.quantity ?? "")
      );
      const quantity = normalized.quantity ? `${normalized.quantity} ` : "";
      return `Done. I added ${quantity}${normalized.name} to your grocery list.`;
    }
    case "check_grocery_item": {
      const normalized = normalizeGroceryInput(String(result.name ?? args.item ?? "that item"));
      const checked = result.checked === false ? "marked as still needed" : "marked as bought";
      return `${normalized.name} ${checked}.`;
    }
    case "add_recipe_to_grocery_list":
      return "Done. I added the recipe ingredients to your grocery list.";
    case "delete_meal": {
      const deleted = asRecord(result.deleted);
      return `Done. I deleted ${String(deleted.name ?? "that meal")} from today's log.`;
    }
    case "log_recipe_as_meal": {
      const name = result.name ?? "that recipe";
      const slot = result.slot ?? args.meal_slot;
      return `Done. I logged ${String(name)}${slot ? ` as ${String(slot)}` : ""} and updated today's totals.`;
    }
    case "start_workout_session":
      return "Workout started. I opened the active workout context so you can track sets as you go.";
    case "log_workout": {
      const name = result.name ?? args.name;
      return `Done. I logged ${String(name ?? "that workout")} and updated today's activity.`;
    }
    case "delete_workout": {
      const deleted = asRecord(result.deleted);
      return `Done. I removed ${String(deleted.name ?? "that workout")} from today's log.`;
    }
    case "log_custom_meal":
      return "Done. I logged that meal and updated today's nutrition totals.";
    default:
      return "Done. I updated FuelWell with that action.";
  }
}

/**
 * What a signed-in page needs to show a change that an earlier request already saved.
 * Meals, workouts and the grocery list are reloaded by kind, so the ids name no row.
 */
function savedChangeReload(toolName: string, saved: CoachDaySnapshot): CoachMutation[] {
  const meals: CoachMutation = { kind: "remove_meal", mealId: "already-saved" };
  const workouts: CoachMutation = { kind: "remove_workout", workoutId: "already-saved" };
  const grocery: CoachMutation = { kind: "set_grocery", items: saved.grocery };
  switch (toolName) {
    case "delete_meal":
    case "edit_meal":
      return [meals];
    case "delete_workout":
      return [workouts];
    case "clear_grocery_list":
      return [grocery];
    case "update_preferences":
      return [{ kind: "set_preferences", patch: saved.preferences }];
    case "update_goal_plan":
      return saved.goalPlan ? [{ kind: "set_goal_plan", plan: saved.goalPlan }] : [];
    case "undo_last_action":
      return [meals, workouts, grocery];
    default:
      return [];
  }
}

/** A tool result as the route sees it: saved, found already saved, or held for a photo review. */
type ToolOutcome = ToolRunResult & { photoReview?: "card" | "blocked"; replayed?: boolean };

/** A verified tap on a meal review card. matches says whether a meal is the one on the card. */
type PhotoReviewTap = { card: PhotoReviewCard; photo: boolean; matches: (meal: MealRecord, date: string) => boolean };

const attachmentSchema = z.object({
  id: z.string().regex(/^[a-z0-9_-]{1,128}$/i),
  name: z.string().min(1).max(160),
  mediaType: z.string().max(120),
  size: z.number().int().min(0).max(MAX_COACH_ATTACHMENT_BYTES),
  kind: z.enum(["image", "pdf", "text"]),
  data: z.string().max(Math.ceil(MAX_COACH_ATTACHMENT_BYTES / 3) * 4).optional(),
  text: z.string().max(80_000).optional(),
}).refine(item => {
  if (item.kind === "text") return !item.data && coachTextTypes.some(type => type === item.mediaType);
  const supported = item.kind === "pdf" ? item.mediaType === "application/pdf" : coachImageTypes.some(type => type === item.mediaType);
  if (!supported || item.text !== undefined) return false;
  if (!item.data) return true;
  return item.data.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(item.data) && Buffer.byteLength(item.data, "base64") === item.size;
}, { message: "Unsupported attachment content or size." });

const requestSchema = z.object({
  conversationId: z.string().optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(4000),
        attachments: z.array(attachmentSchema).max(5).optional(),
      })
    )
    .min(1)
    .max(60),
  snapshot: z.record(z.string(), z.unknown()).optional(),
  confirmedTool: z
    .object({ name: z.string(), input: z.unknown(), token: z.string().max(4096).optional(), mode: z.enum(["propose", "cancel"]).optional() })
    .optional(),
  sampleWorkoutPlans: z
    .array(z.object({
      planId: z.string().min(1).max(200),
      focus: z.enum(["upper", "lower", "legs", "core", "full_body", "cardio", "push", "pull"]),
      durationMin: z.number().min(1).max(600),
      exercises: z.array(z.object({
        name: z.string().min(1).max(120),
        sets: z.number().min(0).max(100),
        reps: z.number().min(0).max(1000),
        restSec: z.number().min(0).max(3600),
      })).max(30),
      title: z.string().max(200).optional(),
    }))
    .max(19)
    .optional(),
});

function sse(event: CoachSseEvent): string {
  return `data: ${JSON.stringify(event)}\n\n`;
}

function attachmentContentBlocks(attachments: CoachAttachment[]): Anthropic.ContentBlockParam[] {
  return attachments.flatMap((attachment): Anthropic.ContentBlockParam[] => {
    if (attachment.kind === "image" && attachment.data) {
      return [
        {
          type: "image",
          source: {
            type: "base64",
            media_type: attachment.mediaType as "image/jpeg" | "image/png" | "image/gif" | "image/webp",
            data: attachment.data,
          },
        },
        {
          type: "text",
          text: `[Attached image: ${attachment.name}, ${attachment.mediaType}. Analyze what is visible. If it is food, estimate likely ingredients, portion uncertainty, calories, protein, carbs, and fat. If it is a menu screenshot, compare likely choices and recommend what best fits the user's remaining targets. If it is an exercise/workout image, identify movement pattern, likely muscles, risks, and how it fits the user's goal.]`,
        },
      ];
    }

    if (attachment.kind === "pdf" && attachment.data) {
      return [
        {
          type: "document",
          source: {
            type: "base64",
            media_type: "application/pdf",
            data: attachment.data,
          },
          title: attachment.name,
        } as Anthropic.ContentBlockParam,
        {
          type: "text",
          text: `[Attached PDF/document: ${attachment.name}. Extract nutrition, exercise, schedule, email, or health-context details relevant to the user's request. Be explicit about uncertainty.]`,
        },
      ];
    }

    if (attachment.kind === "text" && attachment.text) {
      const clipped = attachment.text.slice(0, 80_000);
      return [
        {
          type: "text",
          text: `[Attached text file: ${attachment.name}, ${attachment.mediaType}]\n\n${clipped}`,
        },
      ];
    }

    return [
      {
        type: "text",
        text: `[Attachment metadata only: ${attachment.name}, ${attachment.mediaType}, ${attachment.size} bytes. The app could not include its contents.]`,
      },
    ];
  });
}

function toAnthropicMessage(m: CoachTurnMessage): Anthropic.MessageParam {
  if (m.role === "assistant") {
    return {
      role: "assistant",
      content: m.content,
    };
  }

  const attachments = m.attachments ?? [];
  if (attachments.length === 0) {
    return {
      role: "user",
      content: `User said: ${m.content}`,
    };
  }

  return {
    role: "user",
    content: [
      ...attachmentContentBlocks(attachments),
      {
        type: "text",
        text: `User said: ${m.content || "Please interpret the attached file(s) for my nutrition, workout, recovery, or health decision."}`,
      },
    ],
  };
}

export async function POST(request: Request) {
  let raw: unknown;
  try { raw = await readBoundedJson(request, 20 * 1024 * 1024); }
  catch { return Response.json({ error: "This Coach request is too large." }, { status: 413 }); }
  const parsed = requestSchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  const body = parsed.data as unknown as CoachTurnRequest;

  // Auth: signed-in Supabase user, or preview-mode sample user (no auth gate).
  const identity = await readAppIdentity().catch(() => null);
  if (!identity) return Response.json({ error: "Account verification is unavailable." }, { status: 503 });
  if (identity.mode === "anonymous") {
    return Response.json({ error: "Sign in to use Coach." }, { status: 401 });
  }
  const isPreview = identity.mode === "preview";
  const previewKind = previewKindFor(identity.mode, previewKindCookieValue(request.headers.get("cookie")));
  const user = identity.mode === "authenticated" ? identity.user : null;
  const supabase = identity.mode === "authenticated" ? identity.supabase : null;
  const expectedOwner = request.headers.get("x-fuelwell-expected-owner");
  if (user && expectedOwner !== user.id) {
    return Response.json({ error: "Your account changed. Reload Coach and try again." }, { status: 409 });
  }
  if (!user && (expectedOwner || !body.snapshot)) {
    return Response.json({ error: "Sign in again to continue this conversation." }, { status: 401 });
  }
  const submission = body.messages.at(-1);
  if (submission?.role !== "user") {
    return Response.json({ error: "A new user message is required." }, { status: 400 });
  }
  // Every call below is additionally guarded by `user`. A real user can only
  // exist when this client was created from valid runtime configuration.
  const storageClient = supabase!;
  const userId = user?.id ?? SAMPLE_USER.id;
  const correlationId = crypto.randomUUID();
  const nextAttemptId = providerAttemptIds(userId, "chat", request.headers.get("idempotency-key"));
  // Ordinary chat and preview do not need an approval session. For a destructive
  // action, derive it from the signed JWT on this request, for the authenticated owner.
  async function verifiedConfirmationSession(): Promise<string | null> {
    if (!user || !supabase) return null;
    try {
      const { data, error } = await supabase.auth.getClaims();
      const claims = data?.claims;
      if (error || claims?.sub !== user.id || typeof claims.session_id !== "string") return null;
      return claims.session_id.trim() || null;
    } catch {
      return null;
    }
  }
  const providerAccess = evaluatePaidProviderAccess({
    authenticated: Boolean(user),
    anonymousPreview: isPreview,
  });

  // Local E2E fixtures can simulate an exhausted budget without a provider call.
  if (isPreview && process.env.NODE_ENV !== "production") {
    const simulated = request.headers.get("x-coach-test-spend-cents");
    if (simulated !== null && !evaluateBudget(Number(simulated)).allowed) {
      return Response.json({ error: "Coach budget exhausted.", budgetExceeded: true }, { status: 429 });
    }
  }

  // Signed-in: pin the conversation row before streaming starts.
  const conversationId = user
    ? await ensureConversation(storageClient, userId, body.conversationId)
    : null;
  let timeZone: string;
  try { timeZone = requestTimeZone(request); }
  catch { return Response.json({ error: "Invalid time zone." }, { status: 400 }); }
  const day = calendarDate(new Date(), timeZone);
  let snapshot: CoachDaySnapshot;
  let actionRevision: string | null = null;
  let previousTurnHadImage = false;
  if (user) {
    if (!conversationId) return Response.json({ error: "Coach history is unavailable." }, { status: 503 });
    try {
      if (body.confirmedTool && body.confirmedTool.mode !== "propose") {
        actionRevision = await readCoachActionRevision(storageClient, userId);
      }
      const [currentDay, history] = await Promise.all([
        loadCoachDaySnapshot(storageClient, userId, day, timeZone),
        loadRecentMessages(storageClient, userId, { conversationId, limit: 20 }),
      ]);
      snapshot = currentDay;
      previousTurnHadImage = history.messages.findLast((message) => message.role === "user")?.image === true;
      body.messages = [...history.messages.map(({ role, content }) => ({ role, content })), submission];
    } catch {
      return Response.json({ error: "Could not load your Coach context. Please try again." }, { status: 503 });
    }
    const attachments = submission.attachments?.filter((item) => item.data || item.text) ?? [];
    if (attachments.length) {
      await saveCoachUploadedArtifacts(storageClient, { userId, conversationId, attachments });
    }
  } else {
    const preview = previewSnapshotSchema.safeParse(body.snapshot);
    if (!preview.success) return Response.json({ error: "Invalid preview day." }, { status: 400 });
    snapshot = preview.data;
  }
  // A meal logged on a turn that came with an image, or on the turn right after one, takes
  // its foods, portions or numbers from that image. Only a turn that itself carries an
  // image is saved with the fact, so it reaches the next turn and no further.
  const imageDerived = previousTurnHadImage
    || body.messages.some((message) => message.attachments?.some((item) => item.kind === "image"));
  const ownImage = submission.attachments?.some((item) => item.kind === "image") ?? false;
  const userRow = {
    role: "user" as const,
    content: submission.content,
    ...(submission.attachments?.some((item) => item.kind === "image") ? { image: true } : {}),
  };
  const lastUserText = body.messages
    .slice()
    .reverse()
    .find((message) => message.role === "user")?.content ?? "";
  let coachKnowledge: CoachKnowledgeBase;
  try {
    const existingKnowledge = user ? await loadCoachKnowledge(storageClient, userId) : null;
    coachKnowledge = mergeCoachKnowledge(existingKnowledge, buildCoachKnowledgeBase(userId, snapshot));
    if (user) await persistCoachKnowledge(coachKnowledge);
  } catch {
    return Response.json({ error: "Coach memory is temporarily unavailable." }, { status: 503 });
  }
  const retrievedKnowledge = formatKnowledgeForPrompt(
    retrieveCoachKnowledge(coachKnowledge, lastUserText),
  );
  const providerConfig = resolveCoachProviderConfig();
  const requestedModel = pickModel(body);
  const modelCandidates = providerConfig
    ? providerModelCandidates(providerConfig, requestedModel)
    : [requestedModel];
  let model = modelCandidates[0];

  // E1: prompt-injection defense — user content is data, wrapped explicitly.
  const apiMessages: Anthropic.MessageParam[] = body.messages.map(toAnthropicMessage);

  const turnKey = request.headers.get("idempotency-key")?.slice(0, 100) || correlationId;
  // Retries of one action reuse the idempotency key, so they share this id;
  // it is a hash because the client key is not ours to write into logs.
  const traceId = turnKey === correlationId ? correlationId : actionId(userId, "coach-trace", turnKey);
  let toolOrdinal = 0;
  let artifactCounter = 0;
  const encoder = new TextEncoder();

  let disconnected = false;
  const stream = new ReadableStream<Uint8Array>({
    cancel() { disconnected = true; },
    async start(controller) {
      const emit = (e: CoachSseEvent) => {
        if (!disconnected) controller.enqueue(encoder.encode(sse(e)));
      };
      let totalCents = 0;
      let totalIn = 0;
      let totalOut = 0;
      let assistantText = "";
      const turnToolCalls: Array<{ name: string; input: unknown }> = [];
      const turnArtifacts: ArtifactSpec[] = [];
      const completeWithProviderFallback = async (
        failureClass?: ProviderFailureClass,
        statusCode?: number,
      ) => {
        if (failureClass) {
          const incident = createSanitizedProviderIncident({
            failureClass,
            model,
            statusCode,
            provider: providerConfig?.provider,
          });
          await recordProviderIncident(
            incident,
            user
              ? async (safeIncident) => {
                  // The row is filed under the action's trace and keeps the attempt that failed.
                  await insertSupabaseAudit(storageClient, {
                    userId,
                    correlationId: traceId,
                    tool: "provider_incident",
                    args: { ...safeIncident, attemptId: correlationId },
                    resultSummary: `provider_error:${safeIncident.failureClass}`,
                  });
                }
              : undefined,
          );
        }

        assistantText = buildProviderFallbackReply(lastUserText, snapshot);
        emit({ type: "text_delta", text: assistantText });
        if (user && conversationId) {
          await saveMessages(storageClient, conversationId, [
            userRow,
            {
              role: "assistant" as const,
              content: assistantText,
              toolCalls: turnToolCalls,
              artifacts: turnArtifacts,
              model: "deterministic-provider-fallback",
              tokensIn: 0,
              tokensOut: 0,
            },
          ], turnKey);
        }
        emit({
          type: "turn_done",
          usage: {
            inputTokens: totalIn,
            outputTokens: totalOut,
            costUsdCents: totalCents,
            model: "deterministic-provider-fallback",
          },
          conversationId: conversationId ?? undefined,
        });
      };

      const audit = async (tool: string, args: unknown, resultSummary: string, replayOf?: string) => {
        if (user) {
          await insertSupabaseAudit(storageClient, {
            userId, tool, args, resultSummary, correlationId: traceId, ...(replayOf ? { replayOf } : {}),
          });
        } else {
          await writeAudit({ userId, tool, args, resultSummary, isPreview });
        }
      };

      const toolCtx: ToolContext = {
        snapshot,
        userId,
        isPreview,
        // Facts about this request for tools that must not take the model's word:
        // an image on this turn or the one before it, and only the text the user typed now.
        turn: { hasImage: imageDerived, userText: submission.content },
        history: coachHistorySource({
          mode: identity.mode,
          previewKind,
          loadDays: user ? (from, to) => loadMealsByDay(storageClient, userId, from, to, timeZone) : undefined,
        }),
        applyMutation: (m: CoachMutation) => applySnapshotMutation(snapshot, m),
        newArtifactId: () => `art-${Date.now().toString(36)}-${++artifactCounter}`,
        // Sample mode keeps no server draft, so the plans shown in its chat come with the turn.
        ...(isPreview && body.sampleWorkoutPlans?.length
          ? { workoutDraft: { plans: body.sampleWorkoutPlans as NonNullable<ToolContext["workoutDraft"]>["plans"] } }
          : {}),
      };

      const failCommit = (tool: string, error: unknown): never => {
        if (!confirmationOutcome(error)) logCoachActionFailure({ traceId, attemptId: correlationId, tool, error });
        throw error;
      };

      // One review card a turn: the page holds a single card per reply.
      let photoReviewShown = false;
      const holdForPhotoReview = async (
        def: CoachToolDef, input: unknown, meal: MealRecord, date: string, source: string,
      ): Promise<ToolOutcome> => {
        const notSaved = (reason: string): ToolOutcome => ({
          persisted: false, photoReview: "blocked", modelResult: { saved: false, error: reason },
        });
        const photo = isPhotoEstimate(meal);
        if (!user || !conversationId) return notSaved(PHOTO_REVIEW.signIn);
        if (photoReviewShown) return notSaved(PHOTO_REVIEW.oneAtATime);
        const cardInput = photoReviewCardInput(def.name, input, meal);
        const token = issueCoachConfirmationToken({
          sessionId: await verifiedConfirmationSession(),
          userId, conversationId, toolName: def.name, input: cardInput,
          target: photoReviewTarget(date, meal),
          // The tap runs the tool again on another turn and must see the photo this one saw.
          ...(photo ? { subject: PHOTO_REVIEW_SUBJECT } : {}),
        });
        if (!token) return notSaved(PHOTO_REVIEW.unavailable);
        await audit(def.name, { source, photo }, "review-card-shown");
        photoReviewShown = true;
        emit({ type: "confirm_required", toolName: def.name, input: cardInput, prompt: photoReviewPrompt(meal), token });
        return { persisted: false, photoReview: "card", modelResult: { saved: false, paused: photo ? PHOTO_REVIEW.paused : PHOTO_REVIEW.pausedMeal } };
      };

      // typed: the food and its calories are the user's own words on this turn.
      const executeTool = async (
        def: CoachToolDef, input: unknown, source: string, approval?: VerifiedCoachAction, review?: PhotoReviewTap, typed = false,
      ): Promise<ToolOutcome> => {
        // What the user typed comes from an image only when this turn carries one.
        const fromImage = typed ? ownImage : imageDerived;
        // The save a review card makes is keyed by the card, so a second tap or a retry
        // finds the first save's receipt whatever request it arrives on.
        const tx = user && conversationId && !approval
          ? review
            ? toolTransaction(userId, conversationId, photoReviewRequestKey(review.card.nonceHash), 0, def.name, input)
            : toolTransaction(userId, conversationId, turnKey, ++toolOrdinal, def.name, input)
          : null;
        if (review && !tx) throw new Error("This card cannot be saved.");
        const prior = tx ? await loadToolReceipt(tx) : null;
        const revision = tx && !prior ? await readCoachActionRevision(storageClient, userId) : null;
        const before = tx ? await loadCoachDaySnapshot(storageClient, userId, day, timeZone) : snapshot;
        const working = structuredClone(before);
        const savedEffects: Array<() => void> = [];
        const context: ToolContext = {
          ...toolCtx, snapshot: working, onSave: (publish) => savedEffects.push(publish),
          turn: review ? photoReviewTurn(review.photo, input) : { hasImage: fromImage, userText: submission.content },
          applyMutation: (mutation) => applySnapshotMutation(working, mutation),
          workoutDraft: tx?.workout && !prior ? await loadWorkoutDraft(tx) : toolCtx.workoutDraft,
        };
        let result = prior ?? await def.run(input, context);
        let savedBefore = prior !== null;
        const draft = structuredClone(before);
        let mutations = result.mutations ?? [];
        if (approval && mutations.length !== 1) throw new Error("Changed action target.");
        if (!prior && !approval) {
          const added = mutations.find((mutation) => mutation.kind === "add_meal");
          if (review) {
            // What is saved is exactly what the card showed, or nothing.
            if (!added || mutations.length !== 1 || !review.matches(added.meal, before.date)) {
              throw new CoachConfirmationOutcome("stale", "The action changed or expired. Request a fresh card.");
            }
          } else if (added && (source === "provider-tool" || fromImage || isPhotoEstimate(added.meal))) {
            // Every meal the model proposes waits for the user's tap on its card, and so does
            // any meal whose numbers come from a photo.
            return holdForPhotoReview(def, input, added.meal, before.date, source);
          }
        }
        if (!prior) {
          for (const mutation of mutations) applySnapshotMutation(draft, mutation);
          if (approval) {
            try {
              await commitCoachConfirmation(approval, mutations[0], draft, before, context.savedUndo, timeZone);
            } catch (error) {
              failCommit(def.name, error);
            }
          } else if (tx && revision && (mutations.length || (tx.workout && !asRecord(result.modelResult).error))) {
            try {
              await audit(def.name, { source }, "mutation-requested");
            } catch (error) {
              logCoachAuditFailure({ traceId, attemptId: correlationId, tool: def.name, error });
              throw error;
            }
            try {
              if (review) {
                // One transaction uses the card and saves the meal.
                const answer = await commitCoachPhotoReview(tx, review.card, timeZone, traceId,
                  { revision, result, ctx: context, goalContext: draft.goalContext });
                if (answer.outcome === "used") {
                  throw new CoachConfirmationOutcome("used", "That confirmation was already used.", "cancelled");
                }
                if (!answer.result || (answer.outcome !== "saved" && answer.outcome !== "replayed")) {
                  throw new CoachConfirmationOutcome("stale", "The action changed or expired. Request a fresh card.");
                }
                // Another request for this card saved it between the receipt check and this commit.
                savedBefore = answer.outcome === "replayed";
                result = answer.result;
              } else {
                result = await commitCoachTool(tx, revision, timeZone, traceId, result, context, mutations.length ? draft.goalContext : undefined);
              }
            } catch (error) {
              failCommit(def.name, error);
            }
            mutations = result.mutations ?? [];
          } else {
            if (user && mutations.length) throw new Error("No transaction is available for this action.");
            await audit(def.name, { source }, mutations.length ? "mutation-saved" : "tool-completed");
            if (!user) {
              toolCtx.workoutDraft = context.workoutDraft;
              toolCtx.pendingUndo = context.pendingUndo;
            }
          }
        }
        if (prior) {
          // The first attempt already saved this action. A missing trace row is
          // logged, never reported to the user as a failed action.
          try {
            await audit(def.name, { source }, "receipt-replayed", tx?.request);
          } catch (error) {
            logCoachReplayAuditFailure({ traceId, attemptId: correlationId, tool: def.name, error });
          }
        }
        savedEffects.forEach((publish) => publish());
        Object.assign(snapshot, draft);
        turnToolCalls.push({ name: def.name, input });
        if (result.artifact) {
          turnArtifacts.push(result.artifact);
          emit({ type: "artifact", artifact: result.artifact, toolName: def.name });
        }
        if (mutations.length) emit({ type: "mutation", mutations });
        return savedBefore ? { ...result, replayed: true } : result;
      };

      // A card that was already used is answered with what its first use did, and leaves a
      // trace row. Nothing is applied here.
      const answerUsedCard = async (toolName: string, card: VerifiedCoachAction, error: unknown, lostRace: boolean) => {
        let firstUse = confirmationFirstUse(error);
        if (!firstUse && lostRace) {
          // Another request for this card committed between the check and this commit.
          try { await checkCoachConfirmationUnused(card); } catch (again) { firstUse = confirmationFirstUse(again); }
        }
        try {
          await audit(toolName, { first_use: firstUse ?? "unknown" }, "confirmation-replayed",
            actionId(userId, "coach-confirmation", card.nonceHash));
        } catch (failure) {
          logCoachReplayAuditFailure({ traceId, attemptId: correlationId, tool: toolName, error: failure });
        }
        if (firstUse === "saved") {
          const reload = savedChangeReload(toolName, snapshot);
          if (reload.length) emit({ type: "mutation", mutations: reload });
          return "That change was already applied, so nothing was changed again.";
        }
        return firstUse === "cancelled"
          ? "That confirmation was already used: the card was cancelled, so nothing was changed. Ask again for a fresh card."
          : "That confirmation was already used. Nothing was changed again.";
      };

      const proposeAction = async (def: CoachToolDef, input: unknown) => {
        if (!user || !conversationId) return false;
        // Capture a fresh version before loading the displayed target. Earlier
        // tools in this same turn may already have saved changes.
        const revision = await readCoachActionRevision(storageClient, userId);
        const current = await loadCoachDaySnapshot(storageClient, userId, day, timeZone);
        const savedUndo = def.name === "undo_last_action" ? await readCoachUndo(userId, conversationId, revision) : null;
        const proposal = { ...toolCtx, snapshot: current, savedUndo };
        const cardInput = def.confirmationInput ? def.schema.parse(def.confirmationInput(input, proposal)) : input;
        const target = def.confirmationTarget?.(cardInput, proposal);
        if (!target) return false;
        if ("refusal" in target) return target.refusal;
        const token = issueCoachConfirmationToken({
          sessionId: await verifiedConfirmationSession(),
          userId, conversationId, toolName: def.name, input: cardInput,
          target: { date: current.date, state: target.state, revision },
        });
        if (!token) return false;
        const subject = confirmSubjectFrom(target.state);
        emit({ type: "confirm_required", toolName: def.name, input: cardInput, prompt: target.label, token, ...(subject ? { subject } : {}) });
        return true;
      };

	      try {
	        const directMealLog = body.confirmedTool ? null : parseDirectMealLog(lastUserText);
	        const directWorkoutLog =
	          body.confirmedTool || directMealLog ? null : parseDirectWorkoutLog(lastUserText);
	        const directLog = directMealLog ?? directWorkoutLog;
	        const directAudit = directMealLog ? "direct-meal-log" : "direct-workout-log";
	        const directModel = directMealLog ? "deterministic-meal-log" : "deterministic-workout-log";
	        if (directLog) {
	          const def = getTool(directLog.tool);
	          if (!def) throw new Error("Direct logging tool is unavailable.");
	          const input = def.schema.parse(directLog.input);
	          // Only a message that states its own calories is the user's own entry. The form with
	          // no number looks the food up by its closest name, which "log that" also matches.
	          const outcome = await executeTool(def, input, directAudit, undefined, undefined, directLog.tool === "log_custom_meal");
	          assistantText = outcome.photoReview === "card" ? PHOTO_REVIEW.replyCard
	            : outcome.photoReview ? String(asRecord(outcome.modelResult).error) : directLog.reply;
	          emit({ type: "text_delta", text: assistantText });
	          if (user) {
	            coachKnowledge = mergeCoachKnowledge(
	              coachKnowledge,
	              buildCoachKnowledgeBase(userId, snapshot),
	            );
	            await persistCoachKnowledge(coachKnowledge);
	            if (conversationId) {
	              await saveMessages(storageClient, conversationId, [
	                userRow,
	                {
	                  role: "assistant" as const,
	                  content: assistantText,
	                  toolCalls: turnToolCalls,
	                  artifacts: turnArtifacts,
	                  model: directModel,
	                  tokensIn: 0,
	                  tokensOut: 0,
	                },
	              ], turnKey);
	            }
	          }

	          emit({
	            type: "turn_done",
	            usage: { inputTokens: 0, outputTokens: 0, costUsdCents: 0, model: directModel },
	            conversationId: conversationId ?? undefined,
	          });
	          return;
	        }

        // Pre-confirmed tool from a card tap: execute it directly and return
        // a deterministic confirmation. Sending an assistant-prefill back to
        // Anthropic causes supported models to reject the turn because the
        // conversation no longer ends with a user message.
        if (body.confirmedTool) {
          const def = getTool(body.confirmedTool.name);
          if (!def) {
            assistantText = "I couldn't find that action in FuelWell.";
            emit({ type: "text_delta", text: assistantText });
          } else {
            // The card this request presents, once its signature, owner and session are verified.
            let presented: VerifiedCoachAction | undefined;
            let unusedWhenChecked = false;
            let review: PhotoReviewTap | undefined;
            let photoTap = false;
            try {
              const input = def.schema.parse(body.confirmedTool.input);
              let approval: VerifiedCoachAction | undefined;
              if (def.destructive) {
                if (!user) {
                  assistantText =
                    "Sign in to confirm changes that delete or replace saved FuelWell data.";
                  emit({ type: "text_delta", text: assistantText });
                  await audit(def.name, {}, "rejected-preview-destructive-tool");
                  throw new Error("preview destructive action rejected");
                }
                if (body.confirmedTool.mode === "propose") {
                  const proposed = await proposeAction(def, input);
                  if (typeof proposed === "string") await audit(def.name, input, `refused-proposal: ${proposed}`);
                  if (proposed !== true) emit({ type: "text_delta", text: proposed || "That action is no longer available." });
                  emit({ type: "turn_done", usage: { inputTokens: 0, outputTokens: 0, costUsdCents: 0, model: "deterministic-tool-action" }, conversationId: conversationId ?? undefined });
                  return;
                }
                if (def.name === "undo_last_action" && conversationId && actionRevision) {
                  toolCtx.savedUndo = await readCoachUndo(userId, conversationId, actionRevision);
                }
                const cancel = body.confirmedTool.mode === "cancel";
                const card = {
                  sessionId: await verifiedConfirmationSession(),
                  token: body.confirmedTool.token,
                  userId, conversationId, toolName: def.name, input,
                };
                const rejectCard = async (reason: string) => {
                  assistantText = "I couldn't verify that confirmation. Ask me to do it again for a fresh card.";
                  emit({ type: "text_delta", text: assistantText });
                  await audit(def.name, { reason }, "rejected-confirmed-tool");
                  return new Error("confirmation rejected");
                };
                // Everything but the saved state is checked first. Once a card has been
                // applied the state it was issued for is gone, so a retry of that card
                // could never be recognised after the state comparison.
                const held = verifyCoachConfirmationToken({ ...card, target: null, cancel: true });
                if (!held.ok) throw await rejectCard(held.reason);
                if (!conversationId || !actionRevision) throw new Error("Action context unavailable.");
                approval = {
                  userId, conversationId, correlationId: traceId, toolName: def.name, nonceHash: hashCoachConfirmationNonce(held.nonce),
                  expiresAt: held.expiresAt, day: snapshot.date, revision: actionRevision,
                };
                presented = approval;
                await checkCoachConfirmationUnused(approval);
                unusedWhenChecked = true;
                if (!cancel) {
                  const found = def.confirmationTarget?.(input, toolCtx);
                  const target = found && "state" in found ? found : null;
                  const confirmation = verifyCoachConfirmationToken({
                    ...card, target: { date: snapshot.date, state: target?.state, revision: actionRevision },
                  });
                  if (!confirmation.ok || !target) throw await rejectCard(confirmation.ok ? "missing_target" : confirmation.reason);
                }
                if (cancel) {
                  try {
                    await commitCoachConfirmation(approval, null, snapshot, snapshot);
                  } catch (error) {
                    failCommit(def.name, error);
                  }
                  emit({ type: "text_delta", text: "Dismissed, nothing changed." });
                  emit({ type: "turn_done", usage: { inputTokens: 0, outputTokens: 0, costUsdCents: 0, model: "deterministic-tool-action" }, conversationId: conversationId ?? undefined });
                  return;
                }
              } else if (body.confirmedTool.token || body.confirmedTool.mode === "cancel") {
                // The only card a tool that saves directly ever shows is a meal review card.
                photoTap = true;
                const cancel = body.confirmedTool.mode === "cancel";
                const card = {
                  sessionId: await verifiedConfirmationSession(),
                  token: body.confirmedTool.token,
                  userId, conversationId, toolName: def.name, input,
                };
                const held = verifyCoachConfirmationToken({ ...card, target: null, cancel: true });
                const saveOfCard = held.ok && conversationId
                  ? toolTransaction(userId, conversationId, photoReviewRequestKey(hashCoachConfirmationNonce(held.nonce)), 0, def.name, input)
                  : null;
                if (!held.ok || !saveOfCard || !user || !conversationId || !actionRevision) {
                  assistantText = "I couldn't verify that confirmation. Ask me to do it again for a fresh card.";
                  emit({ type: "text_delta", text: assistantText });
                  await audit(def.name, { reason: held.ok ? "missing_context" : held.reason }, "rejected-confirmed-tool");
                  throw new Error("confirmation rejected");
                }
                const reviewCard: PhotoReviewCard = { nonceHash: hashCoachConfirmationNonce(held.nonce), expiresAt: held.expiresAt };
                presented = {
                  userId, conversationId, correlationId: traceId, toolName: def.name, nonceHash: reviewCard.nonceHash,
                  expiresAt: held.expiresAt, day: snapshot.date, revision: actionRevision,
                };
                // The card's own save uses it up, and a second tap is answered from that save's
                // receipt. Any other use of the card was a cancel.
                const alreadySaved = await loadToolReceipt(saveOfCard) !== null;
                if (!alreadySaved) {
                  await checkCoachConfirmationUnused(presented);
                  unusedWhenChecked = true;
                }
                if (cancel) {
                  let outcome = "replayed";
                  if (!alreadySaved) {
                    try {
                      ({ outcome } = await commitCoachPhotoReview(saveOfCard, reviewCard, timeZone, traceId, null));
                    } catch (error) {
                      failCommit(def.name, error);
                    }
                  }
                  if (outcome === "used") {
                    throw new CoachConfirmationOutcome("used", "That confirmation was already used.", "cancelled");
                  }
                  if (outcome === "unavailable") {
                    throw new CoachConfirmationOutcome("stale", "The action changed or expired. Request a fresh card.");
                  }
                  // A cancel that lost to this card's own save is told so. Nothing is undone.
                  assistantText = outcome === "cancelled" ? PHOTO_REVIEW.cancelled : PHOTO_REVIEW.cancelAfterSave;
                  emit({ type: "text_delta", text: assistantText });
                } else {
                  review = {
                    card: reviewCard,
                    photo: held.subject === PHOTO_REVIEW_SUBJECT,
                    matches: (meal, date) => verifyCoachConfirmationToken({ ...card, target: photoReviewTarget(date, meal) }).ok,
                  };
                }
              }
              if (assistantText.length === 0) {
                const result = await executeTool(def, input, "confirmed-tool", approval, review);
                if (result.photoReview) {
                  assistantText = result.photoReview === "card" ? PHOTO_REVIEW.replyCard : String(asRecord(result.modelResult).error);
                } else if (asRecord(result.modelResult).error) {
                  assistantText = "I couldn't apply that action to your current data.";
                } else if (review) {
                  assistantText = result.replayed ? PHOTO_REVIEW.alreadySaved : review.photo ? PHOTO_REVIEW.saved : PHOTO_REVIEW.savedMeal;
                } else {
                  assistantText = summarizeConfirmedTool(def.name, result.modelResult, input);
                }
                emit({ type: "text_delta", text: assistantText });
              }
            } catch (error) {
              if (assistantText.length === 0) {
                assistantText = presented && confirmationOutcome(error) === "used"
                  ? await answerUsedCard(def.name, presented, error, unusedWhenChecked)
                  : photoTap && confirmationOutcome(error) === "stale" ? PHOTO_REVIEW.stale
                  : "I couldn't apply that action. Refresh your data and try again.";
                emit({ type: "text_delta", text: assistantText });
              }
            }
          }

          if (user && turnToolCalls.length > 0) {
            coachKnowledge = mergeCoachKnowledge(
              coachKnowledge,
              buildCoachKnowledgeBase(userId, snapshot),
            );
            await persistCoachKnowledge(coachKnowledge);
            if (conversationId) {
              await saveMessages(storageClient, conversationId, [
                userRow,
                {
                  role: "assistant" as const,
                  content: assistantText,
                  toolCalls: turnToolCalls,
                  artifacts: turnArtifacts,
                  model: "deterministic-tool-action",
                  tokensIn: 0,
                  tokensOut: 0,
                },
              ], turnKey);
            }
          }

          emit({
            type: "turn_done",
            usage: { inputTokens: 0, outputTokens: 0, costUsdCents: 0, model: "deterministic-tool-action" },
            conversationId: conversationId ?? undefined,
          });
          return;
        }

        if (!providerAccess.allowed) {
          await completeWithProviderFallback();
          return;
        }

        const providerHealth = getProviderHealth(providerConfig?.credential);
        if (providerHealth.state === "missing_config") {
          await completeWithProviderFallback("missing_config");
          return;
        }

        let anthropic: Anthropic;
        try {
          if (!providerConfig) throw new Error("Coach provider configuration is missing.");
          anthropic = createCoachProviderClient(providerConfig);
        } catch (error) {
          await completeWithProviderFallback(
            classifyProviderError(error),
            providerErrorStatus(error),
          );
          return;
        }

        let rounds = 0;
        let continueLoop = true;
        let offerWebSearch = shouldOfferWebSearch(lastUserText);

        while (!disconnected && continueLoop && rounds < MAX_TOOL_ROUNDS) {
          rounds += 1;

          let pendingText = "";
          let final: Anthropic.Message | null = null;
          let providerFailure: unknown;
          try {
            for (const candidate of modelCandidates) {
              if (disconnected) return;
              let candidateText = "";
              try {
                const result = await meteredProviderCall(userId, "chat", candidate, 1500, offerWebSearch ? 3 : 0, async (requestOptions) => {
                  const msgStream = anthropic.messages.stream({
                    model: candidate,
                    max_tokens: 1500,
                    system: buildSystemPrompt(snapshot, retrievedKnowledge),
                    tools: toCoachAnthropicTools(offerWebSearch),
                    messages: apiMessages,
                  }, requestOptions);

                  msgStream.on("text", (delta) => {
                    candidateText += delta;
                    pendingText += delta;
                    emit({ type: "text_delta", text: redactPii(delta) });
                  });

                  return await msgStream.finalMessage();
                }, nextAttemptId());
                final = result.message;
                totalCents += result.costUsdCents;
                totalIn += result.inputTokens;
                totalOut += result.outputTokens;
                model = candidate;
                markProviderSuccess();
                break;
              } catch (error) {
                if (error instanceof MeteringError) throw error;
                providerFailure = error;
                if (candidateText || isWebSearchUnavailable(error)) throw error;
              }
            }
            if (!final) throw providerFailure ?? new Error("All Coach provider routes failed.");
          } catch (err) {
            if (err instanceof MeteringError) {
              emit({ type: "error", message: err.message });
              return;
            }
            if (offerWebSearch && isWebSearchUnavailable(err)) {
              offerWebSearch = false;
              rounds -= 1;
              continue;
            }
            await completeWithProviderFallback(
              classifyProviderError(err),
              providerErrorStatus(err),
            );
            return;
          }
          if (!final) throw new Error("Coach provider returned no final message.");
          assistantText += pendingText;

          // E4: voice filter — banned phrases trigger a correction pass.
          const voice = enforceVoice(pendingText);
          if (!voice.ok) {
            assistantText += voice.correctionNotice;
            emit({ type: "text_delta", text: voice.correctionNotice });
          }

          const toolUses = final.content.filter(
            (b): b is Anthropic.ToolUseBlock => b.type === "tool_use"
          );

          if (final.stop_reason !== "tool_use" || toolUses.length === 0) {
            continueLoop = false;
            break;
          }

          apiMessages.push({ role: "assistant", content: final.content });
          const toolResults: Anthropic.ToolResultBlockParam[] = [];

          for (const tu of toolUses) {
            const def = getTool(tu.name);
            if (!def) {
              toolResults.push({
                type: "tool_result",
                tool_use_id: tu.id,
                content: "Unknown tool.",
                is_error: true,
              });
              continue;
            }

            emit({ type: "tool_start", name: tu.name, toolUseId: tu.id });

            // E2: destructive tools pause for an explicit user yes.
            if (def.destructive) {
              let parsedInput: unknown;
              try {
                parsedInput = def.schema.parse(tu.input);
              } catch {
                toolResults.push({
                  type: "tool_result",
                  tool_use_id: tu.id,
                  content: "The destructive action could not be validated.",
                  is_error: true,
                });
                continue;
              }
              if (!user) {
                toolResults.push({
                  type: "tool_result",
                  tool_use_id: tu.id,
                  content: "Sign in before deleting or replacing saved FuelWell data.",
                  is_error: true,
                });
                continue;
              }
              let proposed: Awaited<ReturnType<typeof proposeAction>>;
              try {
                proposed = await proposeAction(def, parsedInput);
              } catch {
                // What was thrown may hold database or validation text, so the model gets a fixed sentence.
                toolResults.push({
                  type: "tool_result", tool_use_id: tu.id,
                  content: "This action could not be prepared, so nothing was changed. Tell the user it did not go through and that they can ask again.",
                  is_error: true,
                });
                continue;
              }
              if (proposed !== true) {
                toolResults.push({
                  type: "tool_result", tool_use_id: tu.id,
                  content: proposed || "This action has no available target or could not be confirmed.", is_error: true,
                });
                continue;
              }
              toolResults.push({
                type: "tool_result",
                tool_use_id: tu.id,
                content:
                  "Paused: this action needs the user's explicit confirmation. A confirm card was shown — tell the user to confirm or cancel, then stop.",
              });
              continue;
            }

            try {
              const input = def.schema.parse(tu.input);
              const result = await executeTool(def, input, "provider-tool");
              toolResults.push({
                type: "tool_result",
                tool_use_id: tu.id,
                content: JSON.stringify(result.modelResult),
                ...(result.photoReview === "blocked" ? { is_error: true } : {}),
              });
            } catch (err) {
              toolResults.push({
                type: "tool_result",
                tool_use_id: tu.id,
                content: `Tool failed: ${err instanceof Error ? err.message : "unknown error"}`,
                is_error: true,
              });
            }
          }

          apiMessages.push({ role: "user", content: toolResults });
        }


        if (user) {
          coachKnowledge = mergeCoachKnowledge(
            coachKnowledge,
            buildCoachKnowledgeBase(userId, snapshot),
          );
          await persistCoachKnowledge(coachKnowledge);
          if (conversationId) {
            await saveMessages(storageClient, conversationId, [
              userRow,
              {
                role: "assistant" as const,
                content: assistantText,
                toolCalls: turnToolCalls,
                artifacts: turnArtifacts,
                model,
                tokensIn: totalIn,
                tokensOut: totalOut,
              },
            ], turnKey);
          }
        }

        emit({
          type: "turn_done",
          usage: { inputTokens: totalIn, outputTokens: totalOut, costUsdCents: totalCents, model },
          conversationId: conversationId ?? undefined,
        });
      } catch {
        emit({
          type: "error",
          message: "Coach is temporarily unavailable. Your app data is still safe, and you can try again in a moment.",
        });
      } finally {
        if (!disconnected) controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      ...(conversationId ? { "x-fuelwell-conversation": conversationId } : {}),
    },
  });
}
