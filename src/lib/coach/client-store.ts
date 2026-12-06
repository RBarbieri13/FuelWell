"use client";

/**
 * Coach chat client store.
 *
 * Owns the conversation (optimistic user append, streamed assistant deltas,
 * artifacts as they materialize), builds the day snapshot from the shared
 * client stores, and applies server mutations BACK to those same stores —
 * which is exactly why a meal logged in chat shows up on Log/Dashboard.
 *
 * Card taps arrive as CoachCardAction and are translated into explicit
 * structured user messages (e.g. "Log it: food_id=…"), keeping a single
 * model-mediated path for every action.
 */

import { noteCoachMessageSent } from "@/lib/coach-activity";
import { deviceTimeZone, TIME_ZONE_HEADER } from "@/lib/calendar-day";
import { EXPECTED_OWNER_HEADER } from "@/lib/request-owner";
import { usePreviewIdentity } from "@/components/auth/preview-identity";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  useDayLog,
  initializeDayLog,
  getDayLogSnapshot,
  computeDayBudget,
  addMealRecord,
  replaceMeal,
  removeMeal as storeRemoveMeal,
} from "@/lib/use-day-log";
import { acknowledgePreferencePatch, usePreferences, type PreferenceState } from "@/lib/use-preferences";
import { useWorkoutLog, initializeWorkoutLog, getWorkoutLogSnapshot, addWorkout, removeWorkout } from "@/lib/use-workout-log";
import { useGroceryList, initializeGroceryList, getGrocerySnapshot, applyCoachGrocery, toCoachGrocery } from "@/lib/use-grocery-list";
import { useBodyLog, initializeBodyLog, getBodyLogSnapshot, addBodyLogEntry } from "@/lib/use-body-log";
import { sumMeals, todayIsoDate } from "@/lib/fuelwell-data";
import type { DailyGoalContext } from "@/lib/goal-context";
import { readPreviewOnboardingOverride } from "@/lib/preview-onboarding";
import { normalizeGroceryInput } from "@/lib/grocery-normalization";
import {
  acknowledgeGoalPlanFromServer,
  acknowledgeIntegrationSummaryFromServer,
  getGoalContextSnapshot,
  useGoalContextStore,
} from "@/lib/use-goal-context";
import type {
  ArtifactSpec,
  CoachAttachment,
  CoachDaySnapshot,
  CoachCardToolRequest,
  SampleWorkoutPlan,
  CoachConfirmSubject,
  CoachMutation,
  CoachSseEvent,
  CoachTurnMessage,
} from "@/lib/coach/types";
import type { CoachCardAction } from "@/components/coach/artifacts/contract";
import { describeProviderHealthForUser } from "@/lib/coach/provider-health";
import { BUDGET_EXCEEDED_MESSAGE } from "@/lib/coach/cost";
import {
  clearCoachChatScope,
  coachChatStorageKey,
  onCoachChatCleared,
  PREVIEW_COACH_CHAT_SCOPE,
  setCoachChatScope,
  SIGNED_OUT_COACH_CHAT_SCOPE,
} from "@/lib/coach/chat-storage";
import { createClient } from "@/lib/supabase/client";
import { hasSupabaseConfig } from "@/lib/preview-session";
import { subscribeAuthenticatedUserIds } from "@/lib/preferences-sync";
import { resolveStorageAuthorityMode } from "@/lib/authenticated-storage-types";
import { cardUndoTarget, latestUndoableArtifactId } from "@/lib/coach/card-undo";

export type ChatItem = {
  id: string;
  role: "user" | "assistant";
  text: string;
  attachments?: Array<Pick<CoachAttachment, "id" | "name" | "mediaType" | "size" | "kind">>;
  artifacts: ArtifactSpec[];
  confirm?: { toolName: string; input: unknown; prompt: string; token: string; subject?: CoachConfirmSubject; replaces?: string } | null;
  streaming?: boolean;
  error?: boolean;
  /** Tool names in the order Coach started them this turn, for the named progress steps. */
  tools?: string[];
  /** A saved change was acknowledged during this turn, so an error must not say nothing changed. */
  changed?: boolean;
  /** A card's one-tap Undo runs as a turn the member does not see unless it fails or is refused. */
  hidden?: boolean;
};

export type CoachProfile = {
  displayName?: string;
  goal?: string;
  activityLevel?: string;
  dietaryPreference?: string;
  weightKg?: number;
  heightCm?: number;
};

// Abort a turn when the SSE stream goes silent for this long. The server's
// maxDuration is 120s; a stalled reader would otherwise leave the composer
// disabled and the typing indicator spinning forever.
const STREAM_IDLE_TIMEOUT_MS = 90_000;

type StoredChat = { date: string; items: ChatItem[]; conversationId?: string };

type HistoryResponse = {
  signedIn: boolean;
  userId: string | null;
  conversationId: string | null;
  messages: Array<{ role: "user" | "assistant"; content: string; artifacts: ArtifactSpec[] }>;
  hasMore?: boolean;
  nextBefore?: string | null;
};

/**
 * Fetch the current provider-health state and translate it into a one-line,
 * human-readable notice. Best-effort: any failure returns null so error
 * bubbles never block on this.
 */
async function fetchProviderHealthNotice(): Promise<string | null> {
  try {
    const res = await fetch("/api/coach/provider-health");
    if (!res.ok) return null;
    const health = (await res.json()) as Parameters<typeof describeProviderHealthForUser>[0];
    return describeProviderHealthForUser(health);
  } catch {
    return null;
  }
}

type QuietUndo = { artifactId: string };

/** The workout plans shown in a sample chat, newest last, so a plan card's Start can act on a later turn. */
export function sampleWorkoutPlans(items: ChatItem[]): SampleWorkoutPlan[] {
  return items
    .flatMap((item) => item.artifacts)
    .filter((artifact) => artifact.type === "workout_plan" && typeof artifact.planId === "string" && Array.isArray(artifact.exercises))
    .slice(-19)
    .map((artifact) => ({
      planId: artifact.planId as string,
      focus: String(artifact.focus),
      durationMin: Number(artifact.durationMin),
      exercises: artifact.exercises as SampleWorkoutPlan["exercises"],
      ...(typeof artifact.title === "string" ? { title: artifact.title } : {}),
    }));
}

type TranscriptWriter = {
  write: (identity: CoachTurnIdentity, update: (current: { items: ChatItem[] }) => { items: ChatItem[] }) => unknown;
};

export function markArtifactUndone(transcript: TranscriptWriter, identity: CoachTurnIdentity, artifactId: string) {
  transcript.write(identity, (current) => ({
    items: current.items.map((item) =>
      item.artifacts.some((artifact) => artifact.id === artifactId)
        ? { ...item, artifacts: item.artifacts.map((artifact) => (artifact.id === artifactId ? { ...artifact, undone: true } : artifact)) }
        : item
    ),
  }));
}

const PLAIN_TURN_ERROR = "Coach couldn't answer just now.";
const MEMBER_FACING_ERRORS = new Set([
  BUDGET_EXCEEDED_MESSAGE,
  "Too many Coach requests. Try again in a minute.",
  "Coach is temporarily unavailable. Your app data is still safe, and you can try again in a moment.",
  "This Coach request is too large.",
]);

/**
 * What an error card may say. Only copy FuelWell wrote for members is shown; any other server or
 * provider text goes to the console for debugging and the card says what happened in plain words.
 */
export function plainTurnError(raw: unknown, budgetExceeded = false): string {
  if (budgetExceeded) return BUDGET_EXCEEDED_MESSAGE;
  if (typeof raw === "string" && MEMBER_FACING_ERRORS.has(raw)) return raw;
  if (raw) console.warn("[coach] turn failed:", raw);
  return PLAIN_TURN_ERROR;
}

let itemIdCounter = 0;
function nextItemId() {
  itemIdCounter += 1;
  return `chat-${Date.now().toString(36)}-${itemIdCounter}`;
}

function loadStoredChat(): StoredChat | null {
  if (typeof window === "undefined") return null;
  try {
    window.localStorage.removeItem(coachChatStorageKey(PREVIEW_COACH_CHAT_SCOPE));
    window.localStorage.removeItem("fuelwell-coach-chat-v1");
    const raw = window.sessionStorage.getItem(coachChatStorageKey(PREVIEW_COACH_CHAT_SCOPE));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredChat;
    if (parsed.date === todayIsoDate() && Array.isArray(parsed.items)) return parsed;
  } catch {
    // ignore
  }
  return null;
}

export function resolveCoachHistoryHydration(
  history: HistoryResponse | null,
  stored: StoredChat | null,
  authenticatedUserId?: string | null,
): {
  scope: string;
  items: ChatItem[];
  conversationId?: string;
  hasEarlier: boolean;
  nextBefore: string | null;
  source: "server" | "local" | "empty" | "error";
} {
  if (history?.signedIn && history.userId && (!authenticatedUserId || history.userId === authenticatedUserId)) {
    return {
      scope: history.userId,
      items: history.messages.map((message) => ({
        id: nextItemId(),
        role: message.role,
        text: message.content,
        artifacts: message.artifacts ?? [],
        streaming: false,
      })),
      conversationId: history.conversationId ?? undefined,
      hasEarlier: Boolean(history.hasMore && history.nextBefore),
      nextBefore: history.nextBefore ?? null,
      source: "server",
    };
  }

  if (authenticatedUserId) {
    return {
      scope: authenticatedUserId,
      items: [{
        id: nextItemId(),
        role: "assistant",
        text: "Coach history could not be loaded from the server. Refresh to retry; local browser history was not substituted.",
        artifacts: [],
        error: true,
        streaming: false,
      }],
      conversationId: undefined,
      hasEarlier: false,
      nextBefore: null,
      source: "error",
    };
  }

  if (stored?.items?.length) {
    return {
      scope: PREVIEW_COACH_CHAT_SCOPE,
      items: stored.items.map((item) => ({ ...item, streaming: false })),
      conversationId: stored.conversationId,
      hasEarlier: false,
      nextBefore: null,
      source: "local",
    };
  }

  return {
    scope: PREVIEW_COACH_CHAT_SCOPE,
    items: [],
    conversationId: undefined,
    hasEarlier: false,
    nextBefore: null,
    source: "empty",
  };
}

/** Replace coach mutations into the real client stores. */
function applyMutationToStores(m: CoachMutation) {
  switch (m.kind) {
    case "add_meal":
      addMealRecord(m.meal);
      break;
    case "update_meal":
      replaceMeal(m.mealId, m.meal);
      break;
    case "remove_meal":
      storeRemoveMeal(m.mealId);
      break;
    case "add_workout":
      addWorkout(m.workout);
      break;
    case "remove_workout":
      removeWorkout(m.workoutId);
      break;
    case "set_grocery":
      applyCoachGrocery(m.items);
      break;
    case "add_body_log":
      addBodyLogEntry(m.entry);
      break;
    case "set_preferences":
      // Preferences mutations are applied via usePreferences toggles on next
      // render; the snapshot patch keeps the server consistent within a turn.
      applyPreferencePatch(m.patch);
      break;
    case "set_goal_plan":
      acknowledgeGoalPlanFromServer(m.plan);
      break;
    case "set_integration_summary":
      acknowledgeIntegrationSummaryFromServer(m.summary);
      break;
  }
}

function applyPreferencePatch(patch: Partial<CoachDaySnapshot["preferences"]>) {
  // turn_done means the server already persisted this patch. Hydrate the
  // acknowledged snapshot without issuing a second write.
  acknowledgePreferencePatch({
    ...(patch.diets ? { diets: patch.diets } : {}),
    ...(patch.allergies ? { allergies: patch.allergies } : {}),
    ...(patch.likes ? { likes: patch.likes } : {}),
    ...(patch.dislikes ? { dislikes: patch.dislikes } : {}),
  } as Partial<PreferenceState>);
}

export function createCoachMutationAckBuffer(apply: (mutation: CoachMutation) => void) {
  let pending: CoachMutation[] = [];
  return {
    stage(mutations: CoachMutation[]) {
      pending.push(...mutations);
    },
    acknowledge() {
      const accepted = pending;
      pending = [];
      accepted.forEach(apply);
    },
    discard() {
      pending = [];
    },
    size() {
      return pending.length;
    },
  };
}

export type CoachTurnIdentity = { scope: string; generation: number };

export function createCoachTurnIdentityGuard(initialScope = "signed-out") {
  let scope = initialScope;
  let generation = 0;
  let activeController: AbortController | null = null;
  const isCurrent = (identity: CoachTurnIdentity) =>
    identity.scope === scope && identity.generation === generation;
  return {
    capture(): CoachTurnIdentity {
      return { scope, generation };
    },
    isCurrent,
    attach(identity: CoachTurnIdentity, controller: AbortController) {
      if (!isCurrent(identity)) {
        controller.abort();
        return false;
      }
      activeController?.abort();
      activeController = controller;
      return true;
    },
    changeScope(nextScope: string) {
      if (nextScope === scope) return false;
      scope = nextScope;
      generation += 1;
      activeController?.abort();
      activeController = null;
      return true;
    },
    invalidate() {
      generation += 1;
      activeController?.abort();
      activeController = null;
    },
    release(identity: CoachTurnIdentity) {
      if (isCurrent(identity)) activeController = null;
    },
  };
}

export type CoachChatSession = {
  items: ChatItem[];
  conversationId: string | undefined;
  historyCursor: string | null;
  hasEarlier: boolean;
  hydrated: boolean;
};

export const EMPTY_COACH_CHAT_SESSION: CoachChatSession = {
  items: [],
  conversationId: undefined,
  historyCursor: null,
  hasEarlier: false,
  hydrated: false,
};

/**
 * Only the preview scope is ever written to browser storage; signed-in
 * history is server-authoritative. Returns the storage key to write, or null.
 */
export function coachChatPersistKey(scope: string, hydrated: boolean): string | null {
  return hydrated && scope === PREVIEW_COACH_CHAT_SCOPE ? coachChatStorageKey(scope) : null;
}

// The most recent turn request plus the transcript items it created, so a
// failed turn can be retried without duplicating the user message.
type CoachLastTurn = {
  userText: string;
  attachments?: CoachAttachment[];
  confirmedTool?: CoachCardToolRequest;
  requestKey: string;
  userItemId: string;
  assistantItemId: string;
};

export type CoachChatTranscriptState = CoachChatSession & {
  /** The identity scope every other field belongs to. */
  scope: string;
  lastTurn: CoachLastTurn | null;
};

/**
 * Everything the chat holds for one identity. It is replaced as a whole when
 * the identity changes, and a write is dropped unless the identity captured
 * when its request started is still current. A reply that finishes late can
 * therefore neither reach another account's memory nor be stored under
 * another scope's key. Free of React so that sequence runs in a unit test.
 */
export function createCoachChatTranscript(
  guard: ReturnType<typeof createCoachTurnIdentityGuard>,
  initial: { items?: ChatItem[]; conversationId?: string } = {},
) {
  let state: CoachChatTranscriptState = {
    ...EMPTY_COACH_CHAT_SESSION,
    items: initial.items ?? [],
    conversationId: initial.conversationId,
    scope: guard.capture().scope,
    lastTurn: null,
  };
  const listeners = new Set<(state: CoachChatTranscriptState) => void>();
  const publish = () => listeners.forEach((listener) => listener(state));
  return {
    read: () => state,
    subscribe(listener: (state: CoachChatTranscriptState) => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    open(session: CoachChatSession) {
      state = { ...session, scope: guard.capture().scope, lastTurn: null };
      publish();
    },
    write(
      identity: CoachTurnIdentity,
      change: (current: CoachChatTranscriptState) => Partial<Omit<CoachChatTranscriptState, "scope">>,
    ) {
      if (!guard.isCurrent(identity) || identity.scope !== state.scope) return false;
      state = { ...state, ...change(state) };
      publish();
      return true;
    },
    /** The only browser write of Coach chat. The key comes from the scope that owns the items. */
    persist() {
      const key = coachChatPersistKey(state.scope, state.hydrated);
      if (!key || guard.capture().scope !== state.scope) return false;
      try {
        window.sessionStorage.setItem(
          key,
          JSON.stringify({
            date: todayIsoDate(),
            items: state.items.slice(-60),
            conversationId: state.conversationId,
          } satisfies StoredChat)
        );
        return true;
      } catch {
        return false;
      }
    },
  };
}

/**
 * The identity-change transition of useCoachChat, kept free of React so the
 * account A to signed-out (or expired) to account B sequence can be driven in
 * a unit test. The hook supplies fetchHistory; each session replaces the
 * transcript here, before the hook hears about it.
 */
export function createCoachIdentityController(options: {
  guard: ReturnType<typeof createCoachTurnIdentityGuard>;
  transcript: ReturnType<typeof createCoachChatTranscript>;
  fetchHistory: (signal: AbortSignal) => Promise<HistoryResponse>;
  onReset: () => void;
  onSession?: (session: CoachChatSession) => void;
  setScope: (scope: string) => void;
}) {
  const { guard, transcript } = options;
  let cancelled = false;
  let authGeneration = 0;
  let activeUserId: string | null | undefined;

  function publish(session: CoachChatSession) {
    transcript.open(session);
    options.onSession?.(session);
  }

  function reset(scope: string) {
    if (!guard.changeScope(scope)) return;
    transcript.open(EMPTY_COACH_CHAT_SESSION);
    options.onReset();
    options.onSession?.(EMPTY_COACH_CHAT_SESSION);
  }

  /** Preview and storage-unavailable chats have no auth stream; they enter through the same reset. */
  function openLocal(scope: string, session: CoachChatSession) {
    reset(scope);
    options.setScope(scope);
    publish(session);
  }

  // Sign-out clears this account's caches before the auth event arrives. Leave
  // the account at that moment, so nothing still streaming for it is kept.
  const stopClearedSignal = onCoachChatCleared((userId) => {
    if (cancelled || guard.capture().scope !== userId) return;
    authGeneration += 1;
    // If the sign-out then fails, the same user must be able to hydrate again.
    activeUserId = undefined;
    reset(SIGNED_OUT_COACH_CHAT_SCOPE);
  });

  async function hydrateUser(userId: string | null) {
    if (userId === activeUserId) return;
    activeUserId = userId;
    const generation = ++authGeneration;
    const scope = userId ?? SIGNED_OUT_COACH_CHAT_SCOPE;
    reset(scope);
    options.setScope(scope);
    if (!userId) {
      if (!cancelled && generation === authGeneration) publish({ ...EMPTY_COACH_CHAT_SESSION, hydrated: true });
      return;
    }
    const identity = guard.capture();
    const controller = new AbortController();
    if (!guard.attach(identity, controller)) return;
    let session: CoachChatSession;
    try {
      const history = await options.fetchHistory(controller.signal);
      if (
        cancelled ||
        generation !== authGeneration ||
        !guard.isCurrent(identity)
      ) return;
      if (!history.signedIn || history.userId !== userId) throw new Error("Coach history owner mismatch");
      const hydration = resolveCoachHistoryHydration(history, null, userId);
      session = {
        items: hydration.items,
        conversationId: hydration.conversationId,
        historyCursor: hydration.nextBefore,
        hasEarlier: hydration.hasEarlier,
        hydrated: false,
      };
    } catch {
      if (cancelled || generation !== authGeneration || !guard.isCurrent(identity)) return;
      const hydration = resolveCoachHistoryHydration(null, null, userId);
      session = { ...EMPTY_COACH_CHAT_SESSION, items: hydration.items };
    } finally {
      guard.release(identity);
    }
    publish(session);
    if (!cancelled && generation === authGeneration && guard.isCurrent(identity)) {
      publish({ ...session, hydrated: true });
    }
  }

  return {
    hydrateUser,
    openLocal,
    reset,
    dispose() {
      cancelled = true;
      authGeneration += 1;
      stopClearedSignal();
    },
  };
}

function toToolActionLabel(name: string, input: unknown): string {
  const args =
    input && typeof input === "object" && !Array.isArray(input)
      ? (input as Record<string, unknown>)
      : {};

  switch (name) {
    case "add_grocery_item": {
      const normalized = normalizeGroceryInput(
        String(args.name ?? "item"),
        String(args.quantity ?? "")
      );
      const quantity = normalized.quantity ? `${normalized.quantity} ` : "";
      return `Add ${quantity}${normalized.name} to groceries`;
    }
    case "check_grocery_item":
      return "Update grocery item";
    case "add_recipe_to_grocery_list":
      return "Add recipe ingredients to groceries";
    case "start_workout_session":
      return "Start workout";
    case "log_custom_meal":
      return "Log meal";
    default:
      return name.replaceAll("_", " ");
  }
}

export function formatActionAsMessage(action: CoachCardAction): string | null {
  switch (action.kind) {
    case "send_message":
      return action.text;
    case "invoke_tool":
      return toToolActionLabel(action.name, action.input);
    default:
      return null;
  }
}

/**
 * The day budget a preview turn sends, from the same `computeDayBudget` the Coach welcome and
 * Log read through `useDayBudget`. The server derives its context again from `goalPlan`, so a
 * setup override is written into the plan too, or the reply and the screen would disagree.
 */
export function previewDayGoalContext(
  input: Parameters<typeof computeDayBudget>[0],
): DailyGoalContext {
  const context = computeDayBudget(input);
  if (!input.overrideMacros) return context;
  return { ...context, goalPlan: { ...context.goalPlan, macroTargets: context.targets } };
}

export function useCoachChat(profile: CoachProfile, initialItems?: ChatItem[], initialConversationId?: string) {
  const preview = usePreviewIdentity();
  const { targets } = useDayLog();
  const prefs = usePreferences();
  useWorkoutLog();
  useGroceryList();
  useBodyLog();
  useGoalContextStore();

  // Start from the SSR-safe empty state and hydrate the stored chat after
  // mount — reading localStorage in the initializer causes a hydration
  // mismatch (server renders empty, client renders the replay).
  const [items, setItems] = useState<ChatItem[]>(initialItems ?? []);
  const [busy, setBusy] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [hasEarlier, setHasEarlier] = useState(false);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const mutationAckBufferRef = useRef(createCoachMutationAckBuffer(applyMutationToStores));
  const [chat] = useState(() => {
    const guard = createCoachTurnIdentityGuard();
    return {
      guard,
      transcript: createCoachChatTranscript(guard, { items: initialItems, conversationId: initialConversationId }),
    };
  });
  const identityGuardRef = useRef(chat.guard);
  const transcriptRef = useRef(chat.transcript);
  const busyRef = useRef(false);
  const queuedTurnRef = useRef<{
    userText: string;
    attachments?: CoachAttachment[];
    confirmedTool?: CoachCardToolRequest;
    identity: CoachTurnIdentity;
    quiet?: QuietUndo;
  } | null>(null);
  const runTurnRef = useRef<typeof runTurn | null>(null);

  // The transcript owns what belongs to the current identity; React state
  // only mirrors it for rendering.
  useEffect(() => transcriptRef.current.subscribe((state) => {
    setItems(state.items);
    setHydrated(state.hydrated);
    setHasEarlier(state.hasEarlier);
  }), []);

  useEffect(() => {
    let cancelled = false;
    const guard = identityGuardRef.current;
    const mutationAckBuffer = mutationAckBufferRef.current;

    const identity = createCoachIdentityController({
      guard,
      transcript: transcriptRef.current,
      fetchHistory: async (signal) => {
        const res = await fetch("/api/coach/history", { cache: "no-store", signal });
        if (!res.ok) throw new Error("Coach history request failed");
        return (await res.json()) as HistoryResponse;
      },
      onReset() {
        mutationAckBuffer.discard();
        queuedTurnRef.current = null;
        busyRef.current = false;
        setBusy(false);
        setLoadingEarlier(false);
      },
      setScope: setCoachChatScope,
    });
    const authorityMode = resolveStorageAuthorityMode(preview, hasSupabaseConfig());
    if (authorityMode === "preview") {
      void Promise.resolve().then(() => {
        if (cancelled) return;
        const hydration = resolveCoachHistoryHydration(null, loadStoredChat(), null);
        identity.openLocal(PREVIEW_COACH_CHAT_SCOPE, {
          ...EMPTY_COACH_CHAT_SESSION,
          items: hydration.items,
          conversationId: hydration.conversationId,
          hydrated: true,
        });
      });
      return () => {
        cancelled = true;
        identity.dispose();
        guard.invalidate();
        mutationAckBuffer.discard();
        queuedTurnRef.current = null;
      };
    }
    if (authorityMode === "unavailable") {
      void Promise.resolve().then(() => {
        if (cancelled) return;
        identity.openLocal(SIGNED_OUT_COACH_CHAT_SCOPE, {
          ...EMPTY_COACH_CHAT_SESSION,
          items: [{
            id: nextItemId(),
            role: "assistant",
            text: "Secure Coach storage is unavailable. Refresh after the connection is restored.",
            artifacts: [],
            error: true,
          }],
          hydrated: true,
        });
      });
      return () => {
        cancelled = true;
        identity.dispose();
        guard.invalidate();
        mutationAckBuffer.discard();
        queuedTurnRef.current = null;
      };
    }

    const supabase = createClient();
    const unsubscribe = subscribeAuthenticatedUserIds(
      supabase as unknown as Parameters<typeof subscribeAuthenticatedUserIds>[0],
      (userId) => { void identity.hydrateUser(userId); },
    );
    return () => {
      cancelled = true;
      identity.dispose();
      unsubscribe();
      guard.invalidate();
      mutationAckBuffer.discard();
      queuedTurnRef.current = null;
    };
  }, [preview]);

  // Only preview replay is browser persisted. Signed-in conversation history
  // is server-authoritative and never written to localStorage.
  useEffect(() => {
    transcriptRef.current.persist();
  }, [items, hydrated]);

  const buildSnapshot = useCallback((): CoachDaySnapshot => {
    // Read the stores directly instead of render-closure values: a message
    // sent right after page load must carry post-hydration data even before
    // React re-renders (the closure would still hold the sample seed).
    const liveMeals = getDayLogSnapshot().meals;
    const liveTotals = sumMeals(liveMeals);
    const liveWorkouts = getWorkoutLogSnapshot().workouts;
    const liveGrocery = getGrocerySnapshot().items;
    const liveBodyLog = getBodyLogSnapshot().entries;
    const liveGoalState = getGoalContextSnapshot();
    const goalContext = previewDayGoalContext({
      date: todayIsoDate(),
      meals: liveMeals,
      totals: liveTotals,
      targets,
      profile,
      goalPlan: liveGoalState.goalPlan,
      integration: liveGoalState.integrationSummary,
      overrideMacros: readPreviewOnboardingOverride()?.macros ?? null,
    });
    return {
      date: todayIsoDate(),
      meals: liveMeals,
      totals: liveTotals,
      targets: goalContext.targets,
      workouts: liveWorkouts,
      grocery: toCoachGrocery(liveGrocery),
      bodyLog: liveBodyLog,
      preferences: {
        diets: prefs.diets,
        allergies: prefs.allergies,
        likes: prefs.likes,
        dislikes: prefs.dislikes,
      },
      profile,
      goalPlan: goalContext.goalPlan,
      integration: liveGoalState.integrationSummary,
      goalContext,
    };
  }, [targets, prefs, profile]);

  const runTurn = useCallback(
    async (
      userText: string,
      attachments?: CoachAttachment[],
      confirmedTool?: CoachCardToolRequest,
      replaceIds?: string[],
      requestKey: string = crypto.randomUUID(),
      quiet?: QuietUndo,
    ): Promise<void> => {
      const turnIdentity = identityGuardRef.current.capture();
      if (!hydrated || turnIdentity.scope === "signed-out") return;
      // Only a card button sends a propose request, so this is always a direct user tap.
      const oneTapUndo = confirmedTool?.mode === "propose" && confirmedTool.name === "undo_last_action";
      // The snapshot must never carry the pre-hydration sample seed, so wait
      // for every store to finish its initial load (idempotent, usually
      // already resolved by the time a human can type).
      await Promise.all([
        initializeDayLog(),
        initializeWorkoutLog(),
        initializeGroceryList(),
        initializeBodyLog(),
      ]);
      if (!identityGuardRef.current.isCurrent(turnIdentity)) return;
      // Taps that land mid-stream queue instead of vanishing (e.g. hitting
      // "Start workout" the moment the plan card renders).
      if (busyRef.current) {
        queuedTurnRef.current = { userText, attachments, confirmedTool, identity: turnIdentity, quiet };
        return;
      }
      const controller = new AbortController();
      if (!identityGuardRef.current.attach(turnIdentity, controller)) return;
      busyRef.current = true;
      setBusy(true);
      mutationAckBufferRef.current.discard();

      const userItem: ChatItem = {
        id: nextItemId(),
        role: "user",
        text: userText,
        attachments: attachments?.map(({ id, name, mediaType, size, kind }) => ({
          id,
          name,
          mediaType,
          size,
          kind,
        })),
        artifacts: [],
        ...(quiet ? { hidden: true } : {}),
      };
      const assistantItem: ChatItem = {
        id: nextItemId(),
        role: "assistant",
        text: "",
        artifacts: [],
        streaming: true,
        ...(quiet ? { hidden: true } : {}),
      };
      let quietSettled = false;
      const replaced = new Set(replaceIds ?? []);
      transcriptRef.current.write(turnIdentity, (current) => ({
        lastTurn: {
          userText,
          attachments,
          confirmedTool,
          requestKey,
          userItemId: userItem.id,
          assistantItemId: assistantItem.id,
        },
        items: [
          // A waiting change stays docked across new messages. Only its own Yes or Dismiss settles it.
          ...current.items
            .filter((i) => !replaced.has(i.id))
            .map((i) => (i.confirm && confirmedTool?.token && i.confirm.token === confirmedTool.token ? { ...i, confirm: null } : i)),
          userItem,
          assistantItem,
        ],
      }));
      noteCoachMessageSent(turnIdentity.scope);

      const history: CoachTurnMessage[] = [
        ...items
          // Failed/retried turns stay out of the provider transcript: error
          // bubbles are UI state, not conversation content.
          .filter((i) => i.text.trim().length > 0 && !i.error && !i.hidden && !replaced.has(i.id))
          .slice(-20)
          .map((i) => ({ role: i.role, content: i.text })),
        { role: "user" as const, content: userText, attachments },
      ];

      const patchAssistant = (patch: Partial<ChatItem> | ((cur: ChatItem) => Partial<ChatItem>)) => {
        transcriptRef.current.write(turnIdentity, (current) => ({
          items: current.items.map((i) =>
            i.id === assistantItem.id ? { ...i, ...(typeof patch === "function" ? patch(i) : patch) } : i
          ),
        }));
      };

      // Idle watchdog: if the SSE stream (or the initial response) goes
      // silent, abort so the user gets a readable error + retry instead of a
      // permanently disabled composer.
      let idleTimer: ReturnType<typeof setTimeout> | undefined;
      const armIdleTimeout = () => {
        clearTimeout(idleTimer);
        idleTimer = setTimeout(() => controller.abort(), STREAM_IDLE_TIMEOUT_MS);
      };

      try {
        let turnAcknowledged = false;
        armIdleTimeout();
        const res = await fetch("/api/coach/turn", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "idempotency-key": requestKey,
            [TIME_ZONE_HEADER]: deviceTimeZone(),
            ...(turnIdentity.scope === PREVIEW_COACH_CHAT_SCOPE ? {} : { "x-fuelwell-expected-owner": turnIdentity.scope }),
          },
          signal: controller.signal,
          body: JSON.stringify({
            conversationId: transcriptRef.current.read().conversationId,
            ...(turnIdentity.scope === PREVIEW_COACH_CHAT_SCOPE
              ? { messages: history, snapshot: buildSnapshot(), sampleWorkoutPlans: sampleWorkoutPlans(transcriptRef.current.read().items) }
              : { messages: history.slice(-1) }),
            confirmedTool,
          }),
        });
        if (!identityGuardRef.current.isCurrent(turnIdentity)) return;

        const savedConversation = res.headers.get("x-fuelwell-conversation");
        if (savedConversation) {
          transcriptRef.current.write(turnIdentity, () => ({ conversationId: savedConversation }));
        }

        if (!res.ok || !res.body) {
          const err = await res.json().catch(() => null);
          const healthNotice = err?.budgetExceeded ? null : await fetchProviderHealthNotice();
          if (!identityGuardRef.current.isCurrent(turnIdentity)) return;
          patchAssistant({
            streaming: false,
            error: !err?.budgetExceeded,
            hidden: false,
            confirm: null,
            text: [
              plainTurnError(err?.error ?? `HTTP ${res.status}`, Boolean(err?.budgetExceeded)),
              healthNotice,
            ]
              .filter(Boolean)
              .join("\n\n"),
          });
          busyRef.current = false;
          setBusy(false);
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (!identityGuardRef.current.isCurrent(turnIdentity)) {
            await reader.cancel();
            return;
          }
          armIdleTimeout();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split("\n\n");
          buffer = frames.pop() ?? "";
          for (const frame of frames) {
            const line = frame.split("\n").find((l) => l.startsWith("data: "));
            if (!line) continue;
            let event: CoachSseEvent;
            try {
              event = JSON.parse(line.slice(6)) as CoachSseEvent;
            } catch {
              continue;
            }
            switch (event.type) {
              case "text_delta":
                patchAssistant((cur) => ({ text: cur.text + event.text }));
                break;
              case "tool_start":
                patchAssistant((cur) => ({ tools: [...(cur.tools ?? []), event.name] }));
                break;
              case "artifact":
                if (quiet && event.artifact.type === "undo_confirm") {
                  quietSettled = true;
                  markArtifactUndone(transcriptRef.current, turnIdentity, quiet.artifactId);
                }
                // Paragraph-break any text that continues after this card so
                // round boundaries don't render as run-on sentences.
                patchAssistant((cur) => ({
                  artifacts: [...cur.artifacts, event.artifact],
                  text: cur.text && !cur.text.endsWith("\n") ? `${cur.text}\n\n` : cur.text,
                }));
                break;
              case "mutation":
                patchAssistant({ changed: true });
                if (identityGuardRef.current.isCurrent(turnIdentity)) {
                  if (turnIdentity.scope === PREVIEW_COACH_CHAT_SCOPE) {
                    mutationAckBufferRef.current.stage(event.mutations);
                  } else {
                    // Signed-in mutation events acknowledge a server commit. Reload
                    // touched stores, including rich grocery metadata, via GET only.
                    const kinds = new Set(event.mutations.map((mutation) => mutation.kind));
                    if (kinds.has("add_meal") || kinds.has("remove_meal") || kinds.has("update_meal")) await initializeDayLog(true);
                    if (kinds.has("add_workout") || kinds.has("remove_workout")) await initializeWorkoutLog(true);
                    if (kinds.has("set_grocery")) await initializeGroceryList(true);
                    if (kinds.has("add_body_log")) await initializeBodyLog(true);
                    if (identityGuardRef.current.isCurrent(turnIdentity)) {
                      event.mutations.filter((mutation) => ["set_preferences", "set_goal_plan", "set_integration_summary"].includes(mutation.kind))
                        .forEach(applyMutationToStores);
                    }
                  }
                }
                break;
              case "confirm_required":
                // DECISIONS call 5: the Undo on a card is the user's own tap, so its card
                // is confirmed straight away through the same signed confirm path. A typed
                // undo reaches undo_last_action through the model and keeps its card.
                if (oneTapUndo && event.toolName === "undo_last_action") {
                  quietSettled = Boolean(quiet);
                  void runTurnRef.current?.("Yes, undo it.", undefined, {
                    name: event.toolName,
                    input: event.input,
                    token: event.token,
                  }, undefined, undefined, quiet);
                  break;
                }
                transcriptRef.current.write(turnIdentity, (current) => {
                  const earlier = current.items.find((i) => i.confirm && i.id !== assistantItem.id)?.confirm;
                  return {
                    items: current.items.map((i) => {
                      if (i.id === assistantItem.id) {
                        return {
                          ...i,
                          confirm: {
                            toolName: event.toolName,
                            input: event.input,
                            prompt: event.prompt,
                            token: event.token,
                            ...(event.subject ? { subject: event.subject } : {}),
                            ...(earlier ? { replaces: earlier.prompt } : {}),
                          },
                        };
                      }
                      return i.confirm ? { ...i, confirm: null } : i;
                    }),
                  };
                });
                break;
              case "turn_done": {
                // A stale turn leaves the buffer alone: it now belongs to the next identity.
                if (!identityGuardRef.current.isCurrent(turnIdentity)) return;
                const doneConversation = event.conversationId;
                if (doneConversation) {
                  transcriptRef.current.write(turnIdentity, () => ({ conversationId: doneConversation }));
                }
                mutationAckBufferRef.current.acknowledge();
                turnAcknowledged = true;
                break;
              }
              case "error":
                mutationAckBufferRef.current.discard();
                patchAssistant((cur) => ({
                  error: true,
                  // A confirm chip from a failed turn must not stay actionable
                  // next to "try again" copy.
                  confirm: null,
                  text: cur.text || plainTurnError(event.message),
                }));
                break;
            }
          }
        }
        if (!turnAcknowledged && mutationAckBufferRef.current.size() > 0) {
          mutationAckBufferRef.current.discard();
          patchAssistant((cur) => ({
            error: true,
            text: cur.text || "Coach did not confirm that your changes were saved. Nothing was changed; try again.",
          }));
        }
      } catch {
        if (!identityGuardRef.current.isCurrent(turnIdentity)) return;
        mutationAckBufferRef.current.discard();
        const timedOut = controller.signal.aborted;
        const healthNotice = await fetchProviderHealthNotice();
        patchAssistant((cur) => ({
          streaming: false,
          error: true,
          confirm: null,
          text: [
            cur.text ||
              (timedOut
                ? "Coach took too long to respond, so this turn was stopped."
                : "Connection dropped before Coach could finish."),
            healthNotice,
          ]
            .filter(Boolean)
            .join("\n\n"),
        }));
      } finally {
        clearTimeout(idleTimer);
        identityGuardRef.current.release(turnIdentity);
      }

      if (!identityGuardRef.current.isCurrent(turnIdentity)) return;
      patchAssistant(quiet && !quietSettled ? { streaming: false, hidden: false } : { streaming: false });
      busyRef.current = false;
      setBusy(false);
    },
    [items, buildSnapshot, hydrated]
  );
  useEffect(() => {
    runTurnRef.current = runTurn;
  }, [runTurn]);

  /**
   * Re-run the last turn after a failure. Removes the failed user/assistant
   * pair from the transcript so the retried message doesn't duplicate.
   */
  const retryLastTurn = useCallback(() => {
    const last = transcriptRef.current.read().lastTurn;
    if (!last || busyRef.current) return;
    void runTurn(last.userText, last.attachments, last.confirmedTool, [
      last.userItemId,
      last.assistantItemId,
    ], last.requestKey);
  }, [runTurn]);

  /**
   * Load the previous page of the signed-in conversation and prepend it.
   * No-op for preview users (their whole replay is already local).
   */
  const loadEarlier = useCallback(async () => {
    const cursor = transcriptRef.current.read().historyCursor;
    if (!cursor || loadingEarlier) return;
    const identity = identityGuardRef.current.capture();
    setLoadingEarlier(true);
    try {
      const res = await fetch(`/api/coach/history?before=${encodeURIComponent(cursor)}`);
      if (!res.ok) return;
      const data = (await res.json()) as HistoryResponse;
      if (
        !data.signedIn ||
        data.userId !== identity.scope ||
        !identityGuardRef.current.isCurrent(identity)
      ) return;
      transcriptRef.current.write(identity, (current) => ({
        items: [
          ...data.messages.map((m) => ({
            id: nextItemId(),
            role: m.role,
            text: m.content,
            artifacts: m.artifacts ?? [],
            streaming: false,
          })),
          ...current.items,
        ],
        historyCursor: data.nextBefore ?? null,
        hasEarlier: Boolean(data.hasMore && data.nextBefore),
      }));
    } catch {
      // keep the button; the user can try again
    } finally {
      if (identityGuardRef.current.isCurrent(identity)) setLoadingEarlier(false);
    }
  }, [loadingEarlier]);

  // Drain a queued mid-stream tap once the current turn settles.
  useEffect(() => {
    if (!busy && queuedTurnRef.current) {
      const next = queuedTurnRef.current;
      queuedTurnRef.current = null;
      if (identityGuardRef.current.isCurrent(next.identity)) {
        void runTurn(next.userText, next.attachments, next.confirmedTool, undefined, undefined, next.quiet);
      }
    }
  }, [busy, runTurn]);

  const sendMessage = useCallback(
    (text: string, attachments?: CoachAttachment[]) => runTurn(text, attachments),
    [runTurn]
  );

  const sampleMode = resolveStorageAuthorityMode(preview, hasSupabaseConfig()) === "preview";
  const undoTargetId = latestUndoableArtifactId(items, sampleMode);

  const undoCard = useCallback(
    (artifactId: string) => {
      const identity = identityGuardRef.current.capture();
      const current = transcriptRef.current.read().items;
      if (latestUndoableArtifactId(current, sampleMode) !== artifactId) return;
      const artifact = current.flatMap((item) => item.artifacts).find((candidate) => candidate.id === artifactId);
      const target = artifact ? cardUndoTarget(artifact) : null;
      if (!target) return;
      if (sampleMode) {
        if (target.kind === "remove_meal") storeRemoveMeal(target.id);
        else if (target.kind === "remove_workout") removeWorkout(target.id);
        else return;
        markArtifactUndone(transcriptRef.current, identity, artifactId);
        return;
      }
      void runTurn("Undo", undefined, { name: "undo_last_action", input: { target }, mode: "propose" }, undefined, undefined, { artifactId });
    },
    [runTurn, sampleMode]
  );

  const handleCardAction = useCallback(
    (action: CoachCardAction) => {
      switch (action.kind) {
        case "undo_card":
          undoCard(action.artifactId);
          break;
        case "send_message":
        case "invoke_tool": {
          const text = formatActionAsMessage(action);
          if (text) {
            void runTurn(
              text,
              undefined,
              action.kind === "invoke_tool"
                ? { name: action.name, input: action.input, mode: "propose" }
                : undefined
            );
          }
          break;
        }
        case "confirm_tool":
          void runTurn("Yes — go ahead.", undefined, {
            name: action.name,
            input: action.input,
            token: action.token,
          });
          break;
        case "cancel_confirm":
          void runTurn("Dismiss", undefined, { name: action.name, input: action.input, token: action.token, mode: "cancel" });
          break;
        case "open_route":
          window.location.href = action.route;
          break;
      }
    },
    [runTurn, undoCard]
  );

  const newConversation = useCallback(async () => {
    const identity = identityGuardRef.current.capture();
    const scope = identity.scope;
    if (scope !== PREVIEW_COACH_CHAT_SCOPE) {
      try {
        const response = await fetch("/api/coach/history", { method: "DELETE", headers: { [EXPECTED_OWNER_HEADER]: scope } });
        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          console.warn("[coach] archive failed:", response.status, body.error);
          throw new Error("Couldn't start a new chat.");
        }
        if (!identityGuardRef.current.isCurrent(identity)) return;
      } catch (error) {
        if (!identityGuardRef.current.isCurrent(identity)) return;
        if (!(error instanceof Error && error.message === "Couldn't start a new chat.")) console.warn("[coach] archive failed:", error);
        const text = "Couldn't start a new chat. Your current conversation was kept. Try again.";
        transcriptRef.current.write(identity, (current) => ({
          items: [...current.items, { id: nextItemId(), role: "assistant", text, artifacts: [], error: true }],
        }));
        return;
      }
    } else {
      clearCoachChatScope(scope);
    }
    if (!identityGuardRef.current.isCurrent(identity)) return;
    mutationAckBufferRef.current.discard();
    transcriptRef.current.write(identity, () => ({
      items: [],
      conversationId: undefined,
      lastTurn: null,
      historyCursor: null,
      hasEarlier: false,
    }));
  }, []);

  return {
    items,
    busy,
    sendMessage,
    handleCardAction,
    undoTargetId,
    hydrated,
    newConversation,
    retryLastTurn,
    hasEarlier,
    loadEarlier,
    loadingEarlier,
  };
}
