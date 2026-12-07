"use client";

/**
 * Coach: agentic chat. Every action runs through /api/coach/turn and renders an inline card.
 * Phone and tablet keep one column with a pending dock above the composer; from 1024 a waiting
 * change gets its own column, and from 1280 the page has past chats, the chat and a Today pane.
 */

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, FileText, ImageIcon, SquarePen } from "lucide-react";
import { usePreviewIdentity } from "@/components/auth/preview-identity";
import { cn } from "@/lib/utils/cn";
import { readClientIdentity } from "@/lib/client-identity";
import { createClient } from "@/lib/supabase/client";
import { SAMPLE_USER } from "@/lib/preview-session";
import { readPreviewOnboardingOverride } from "@/lib/preview-onboarding";
import type { MealType } from "@/lib/fuelwell-data";
import { useDayBudget } from "@/lib/use-day-log";
import { useWorkoutLog } from "@/lib/use-workout-log";
import { useGroceryList } from "@/lib/use-grocery-list";
import { usePreferences } from "@/lib/use-preferences";
import { useCoachChat, type ChatItem, type CoachProfile } from "@/lib/coach/client-store";
import { coachImageTypes, coachTextTypes, MAX_COACH_ATTACHMENT_BYTES, type ArtifactSpec, type CoachAttachment } from "@/lib/coach/types";
import { coachToolLabel } from "@/lib/coach/tool-labels";
import { takeHandedFiles } from "@/lib/coach/attachment-handoff";
import { ArtifactRenderer, StreamingTextBubble } from "@/components/coach/artifacts";
import { cardUndoTarget } from "@/lib/coach/card-undo";
import type { ConfirmDay } from "@/components/coach/artifacts/ConfirmCard";
import { CoachWelcome, type WelcomeDay } from "@/components/coach/coach-welcome";
import { CoachComposer, formatAttachmentSize, type AttachIntent, type CoachSeesChip } from "@/components/coach/coach-composer";
import { PendingColumn, PendingDock, PendingSheet, type PendingConfirm } from "@/components/coach/coach-pending";
import { HistoryPane, TodayPane, type TodayPaneData } from "@/components/coach/coach-side-panes";
import { TurnErrorCard, WorkingSteps } from "@/components/coach/coach-turn-states";
import { MenuSteps, type MenuStage } from "@/components/coach/menu-steps";
import { CoachHowItWorks } from "@/components/coach/coach-how-it-works";
import { CoachFollowUp, followUpFor } from "@/components/coach/coach-follow-up";
import { CoachUndoToast, undoToastText, type UndoToastState } from "@/components/coach/coach-undo-toast";
import { GOAL_LABELS } from "@/lib/goal-labels";
import { isNewPreviewUser } from "@/lib/preview-user-kind";
import { CM_PER_IN, LB_PER_KG } from "@/lib/progress-view";
import { calendarDate, deviceTimeZone, formatWeekday } from "@/lib/calendar-day";

const INITIAL_PROFILE: CoachProfile = {
  displayName: undefined,
  dietaryPreference: "none",
};

const GOAL_LABEL: Record<string, string> = {
  ...Object.fromEntries(Object.entries(GOAL_LABELS).map(([key, label]) => [key, `Goal: ${label.toLowerCase()}`])),
  perform: "Goal: performance",
  recomp: "Goal: recomp",
};

const MAIN_MEALS: MealType[] = ["breakfast", "lunch", "dinner"];

/** The next main meal by time of day that has not been logged yet, else a snack. */
function nextMealFor(hour: number, logged: Set<string>): MealType {
  const start = hour < 11 ? 0 : hour < 16 ? 1 : 2;
  return MAIN_MEALS.slice(start).find((meal) => !logged.has(meal)) ?? "snack";
}

const MAX_ATTACHMENTS = 5;
function attachmentKind(file: File): CoachAttachment["kind"] | null {
  if (coachImageTypes.some((type) => type === file.type)) return "image";
  if (file.type === "application/pdf") return "pdf";
  if (coachTextTypes.some((type) => type === file.type)) return "text";
  if (/\.(txt|md|csv|json|html|eml)$/i.test(file.name)) return "text";
  return null;
}

async function readAttachment(file: File): Promise<CoachAttachment> {
  const kind = attachmentKind(file);
  if (!kind) {
    throw new Error(`${file.name} is not supported yet. Use an image, PDF, email, CSV, Markdown, JSON, or text file.`);
  }
  if (file.size > MAX_COACH_ATTACHMENT_BYTES) {
    throw new Error(`${file.name} is too large. Keep uploads under 10 MB for this coach turn.`);
  }
  const id = `att-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const base = {
    id,
    name: file.name,
    mediaType: kind === "text" && !coachTextTypes.some((type) => type === file.type) ? "text/plain" : file.type,
    size: file.size,
    kind,
  };
  if (kind === "text") return { ...base, text: (await file.text()).slice(0, 80_000) };
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
    reader.readAsDataURL(file);
  });
  return { ...base, data: dataUrl.split(",")[1] ?? "" };
}

const SAVING_TOOL = /^(log|edit|delete|add|update|set|remove|check|clear|swap|start|finish|save|move|undo)_/;

const INTENT_PROMPT: Record<AttachIntent, string | null> = {
  photo: "Estimate this meal and log it for me.",
  menu: "Rank what on this menu fits what I have left today.",
  file: null,
};

function latestPending(items: ChatItem[]): PendingConfirm | null {
  for (let index = items.length - 1; index >= 0; index -= 1) {
    const item = items[index];
    if (item.confirm) return { id: `${item.id}-confirm`, ...item.confirm };
  }
  return null;
}

type PastMessage = { role: "user" | "assistant"; content: string; artifacts: ArtifactSpec[] };

export default function CoachPage() {
  const preview = usePreviewIdentity();
  const budget = useDayBudget();
  const { workouts } = useWorkoutLog();
  const grocery = useGroceryList();
  const prefs = usePreferences();
  const [profile, setProfile] = useState<CoachProfile>(INITIAL_PROFILE);
  const { items: transcript, busy, hydrated, sendMessage, handleCardAction, undoTargetId, newConversation, retryLastTurn, hasEarlier, loadEarlier, loadingEarlier } =
    useCoachChat(profile);
  const items = useMemo(() => transcript.filter((item) => !item.hidden), [transcript]);
  const [toast, setToast] = useState<UndoToastState | null>(null);
  const [seenUndoId, setSeenUndoId] = useState(undoTargetId);
  const [hadTurn, setHadTurn] = useState(false);
  if (busy && !hadTurn) setHadTurn(true);
  if (undoTargetId !== seenUndoId) {
    setSeenUndoId(undoTargetId);
    // Only a change saved by a turn on this visit earns the toast, not one replayed from history.
    const fresh = undoTargetId && (busy || hadTurn) ? transcript.flatMap((item) => item.artifacts).find((artifact) => artifact.id === undoTargetId) : null;
    setToast(fresh && undoTargetId ? { artifactId: undoTargetId, text: undoToastText(fresh) } : null);
  }
  const dismissToast = useCallback(() => setToast(null), []);
  const [autoSend, setAutoSend] = useState<{ text: string; files: CoachAttachment[] } | null>(null);
  const [menuFlow, setMenuFlow] = useState(false);
  const autoSent = useRef(false);
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<CoachAttachment[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [hiddenPendingId, setHiddenPendingId] = useState<string | null>(null);
  const [clock, setClock] = useState<{ hour: number; weekday: string } | null>(null);
  const [past, setPast] = useState<{ id: string; title: string; messages: PastMessage[] | null; failed: boolean } | null>(null);
  const [chatListVersion, setChatListVersion] = useState(0);
  const endRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLFormElement>(null);

  // Read after mount so the server render and the first client render agree.
  useEffect(() => {
    const prompt = new URLSearchParams(window.location.search).get("prompt");
    const now = new Date();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time URL and clock read on mount, same pattern as signup/page.tsx
    setClock({ hour: now.getHours(), weekday: formatWeekday(calendarDate(now, deviceTimeZone())) });
    if (prompt) setInput(prompt);
    const handed = takeHandedFiles();
    if (handed?.send && handed.prompt) {
      const text = handed.prompt;
      Promise.all(handed.files.slice(0, MAX_ATTACHMENTS).map(readAttachment))
        .then((files) => {
          setMenuFlow(true);
          setAutoSend({ text, files });
        })
        .catch((err) => {
          setInput(text);
          setUploadError(err instanceof Error ? err.message : "Could not attach that photo.");
        });
    } else if (handed) {
      if (handed.prompt && !prompt) setInput(handed.prompt);
      void addFiles(handed.files);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    async function loadProfile() {
      if (preview) {
        const override = readPreviewOnboardingOverride()?.data;
        if (isNewPreviewUser()) {
          const weightLb = Number(override?.weightLb);
          const heightIn = Number(override?.heightIn);
          setProfile({
            displayName: override?.displayName?.trim() || undefined,
            goal: override?.goal || undefined,
            activityLevel: override?.activityLevel || undefined,
            dietaryPreference: override?.dietaryPreference || "none",
            weightKg: weightLb > 0 ? Math.round((weightLb / LB_PER_KG) * 10) / 10 : undefined,
            heightCm: heightIn > 0 ? Math.round(heightIn * CM_PER_IN) : undefined,
          });
          return;
        }
        setProfile({
          displayName: override?.displayName?.trim() || SAMPLE_USER.displayName,
          goal: override?.goal || SAMPLE_USER.goal,
          activityLevel: override?.activityLevel || SAMPLE_USER.activityLevel,
          dietaryPreference: override?.dietaryPreference || SAMPLE_USER.dietaryPreference,
          weightKg: SAMPLE_USER.weightKg,
          heightCm: SAMPLE_USER.heightCm,
        });
        return;
      }
      const supabase = createClient();
      // Without a confirmed session the read would go out with no token and come back empty,
      // and the defaults below would pass for a profile.
      const identity = await readClientIdentity(supabase);
      if (identity.status !== "authenticated") return;
      const { data, error } = await supabase
        .from("profiles")
        .select("display_name, goal, activity_level, dietary_preference, weight_kg, height_cm")
        .eq("id", identity.userId)
        .single();
      if (error || !data) return;
      setProfile({
        displayName: data.display_name ?? undefined,
        goal: data.goal ?? undefined,
        activityLevel: data.activity_level ?? undefined,
        dietaryPreference: data.dietary_preference ?? "none",
        weightKg: data.weight_kg ?? undefined,
        heightCm: data.height_cm ?? undefined,
      });
    }
    void loadProfile();
  }, [preview]);

  // Keying on the last item only keeps "show earlier" prepends from yanking the view down, and
  // instant scrolling while streaming avoids restarting a smooth scroll on every token batch.
  const lastItem = items.at(-1);
  const lastItemSignature = lastItem
    ? `${lastItem.id}:${lastItem.text.length}:${lastItem.artifacts.length}:${lastItem.tools?.length ?? 0}:${lastItem.streaming ? 1 : 0}`
    : "";
  useEffect(() => {
    if (past) return;
    if (items.length > 0 || busy) endRef.current?.scrollIntoView({ behavior: busy ? "auto" : "smooth" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastItemSignature, busy, past]);

  const { context, loaded, meals, totals } = budget;
  const left = loaded ? context.remaining : null;
  const nextMeal = clock ? nextMealFor(clock.hour, new Set(meals.map((meal) => meal.mealType))) : null;

  const welcomeDay: WelcomeDay = {
    left: left ? { calories: left.calories, protein: left.protein } : null,
    targets: loaded ? { calories: context.targets.calories, protein: context.targets.protein } : null,
    nextMeal,
    mealCount: meals.length,
    workoutCount: workouts.length,
    groceryToBuy: grocery.persistence.status !== "loading" && grocery.persistence.status !== "error" ? grocery.items.filter((item) => !item.checked).length : null,
  };

  const sees = useMemo<CoachSeesChip[]>(() => {
    const chips: CoachSeesChip[] = [];
    if (left) {
      chips.push({ label: `${Math.max(0, Math.round(left.calories)).toLocaleString()} kcal left` });
      chips.push({ label: `${Math.max(0, Math.round(left.protein))}g protein left` });
    }
    for (const allergy of prefs.allergies) chips.push({ label: `No ${allergy.toLowerCase()}`, tone: "alert" });
    const goal = GOAL_LABEL[profile.goal ?? ""];
    if (goal) chips.push({ label: goal });
    return chips;
  }, [left, prefs.allergies, profile.goal]);

  const todayData: TodayPaneData = {
    dayLabel: clock?.weekday ?? null,
    totals,
    targets: loaded ? context.targets : null,
    left,
    meals,
    next:
      left && nextMeal && left.calories > 0
        ? left.protein >= 15
          ? `${nextMeal.charAt(0).toUpperCase()}${nextMeal.slice(1)} with about ${Math.round(Math.min(left.protein, 60))}g protein.`
          : `A light ${nextMeal} fits what is left.`
        : null,
  };

  const confirmDay: ConfirmDay | undefined = loaded
    ? { totals: { calories: totals.calories }, targets: { calories: context.targets.calories }, meals }
    : undefined;

  const pending = latestPending(items);
  const pendingHidden = !!pending && hiddenPendingId === pending.id;
  const attachDisabled = busy || attachments.length >= MAX_ATTACHMENTS;
  const lastTools = lastItem?.role === "assistant" && lastItem.streaming ? lastItem.tools ?? [] : [];
  const statusLine = busy
    ? lastTools.length > 0
      ? `Working · ${coachToolLabel(lastTools[lastTools.length - 1]).short}`
      : "Working · Reading your day"
    : "Plan, log, and review. Changes wait for your OK.";
  const firstUserText = items.find((item) => item.role === "user")?.text ?? "";

  function send(text: string, files?: CoachAttachment[]) {
    setPast(null);
    void sendMessage(text, files);
  }

  function startNewChat() {
    setPast(null);
    // The chat just left is archived by then, so the list is read again to show it.
    void newConversation().then(() => setChatListVersion((version) => version + 1));
  }

  // A menu photo from Menu review goes out as soon as the chat can take it, with no Send tap.
  useEffect(() => {
    if (!hydrated || !autoSend || autoSent.current) return;
    autoSent.current = true;
    send(autoSend.text, autoSend.files);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, autoSend]);

  const lastAssistant = items.at(-1)?.role === "assistant" ? items.at(-1) : undefined;
  const menuStage: MenuStage | null = !menuFlow || lastAssistant?.error
    ? null
    : !autoSent.current || (busy && !lastAssistant?.text && !lastAssistant?.artifacts.length)
      ? "read"
      : busy
        ? "rank"
        : "ranked";

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setMenuFlow(false);
    const text = input.trim();
    if ((!text && attachments.length === 0) || busy) return;
    const sent = attachments;
    setInput("");
    setAttachments([]);
    setUploadError(null);
    setToolsOpen(false);
    send(text || "Please interpret the attached file(s) for my nutrition, workout, recovery, or health decision.", sent);
  }

  async function addFiles(list: File[]) {
    if (list.length === 0) return;
    setUploadError(null);
    try {
      const available = Math.max(0, MAX_ATTACHMENTS - attachments.length);
      const selected = list.slice(0, available);
      const next = await Promise.all(selected.map(readAttachment));
      setAttachments((current) => [...current, ...next].slice(0, MAX_ATTACHMENTS));
      if (list.length > available) {
        setUploadError(`Attached the first ${available} file${available === 1 ? "" : "s"}. Limit is ${MAX_ATTACHMENTS} per coach turn.`);
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Could not attach that file.");
    }
  }

  function handleFiles(files: FileList | null, intent: AttachIntent) {
    if (!files?.length) return;
    const prompt = INTENT_PROMPT[intent];
    if (prompt && !input.trim()) setInput(prompt);
    setToolsOpen(false);
    void addFiles(Array.from(files));
  }

  function openPast(id: string | null) {
    if (id === null) {
      setPast(null);
      return;
    }
    setPast({ id, title: "", messages: null, failed: false });
    fetch(`/api/coach/history?conversation=${encodeURIComponent(id)}`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("read failed"))))
      .then((body: { messages?: PastMessage[] }) => {
        const messages = body.messages ?? [];
        const title = messages.find((message) => message.role === "user")?.content ?? "Past chat";
        setPast((current) => (current?.id === id ? { id, title, messages, failed: false } : current));
      })
      .catch(() => setPast((current) => (current?.id === id ? { ...current, failed: true } : current)));
  }

  const showWelcome = items.length === 0 && !past;
  const columnAtLg = !!pending && !pendingHidden;

  return (
    <div
      className={cn(
        "fw-coach-page relative flex h-full min-h-0",
        columnAtLg && "lg:grid lg:grid-cols-[minmax(0,1fr)_22rem]",
        "xl:grid xl:grid-cols-[14rem_minmax(0,1fr)_18.5rem]",
      )}
    >
      <aside className="relative hidden min-h-0 border-r border-hairline px-4 pt-8 pb-6 xl:block">
        <HistoryPane
          signedIn={!preview}
          currentTitle={firstUserText}
          openId={past?.id ?? null}
          onOpen={openPast}
          onNewChat={startNewChat}
          listVersion={chatListVersion}
        />
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="px-4 pt-2 pb-3 md:px-9 md:pt-8 md:pb-4">
          <header className="mx-auto flex max-w-3xl items-end justify-between gap-3">
            <div className="min-w-0">
              <h1 className="type-display text-ink">Coach</h1>
              <p className="mt-1.5 flex items-center gap-1.5 text-sm leading-normal text-ink-muted" aria-live="polite">
                {busy && (
                  <span aria-hidden="true" className="size-1.5 shrink-0 animate-pulse rounded-full bg-primary-500 motion-reduce:animate-none" />
                )}
                <span>{statusLine}</span>
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <CoachHowItWorks />
              <HeaderLink href="/app/coach/attachments">Attachments</HeaderLink>
              <HeaderLink href="/app/coach/menu-review">Menu review</HeaderLink>
              {/* Drawn at 36px; the pseudo-element pads the hit area to 44px. */}
              <button
                type="button"
                onClick={startNewChat}
                className="fw-press relative ml-1 inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-surface px-3.5 text-[13px] font-bold text-primary-800 ring-1 ring-inset ring-hairline-strong transition-colors after:absolute after:-inset-1 after:content-[''] hover:bg-primary-50 active:bg-primary-100 xl:hidden"
              >
                <SquarePen className="size-3.5 shrink-0" strokeWidth={2.4} aria-hidden="true" />
                New chat
              </button>
            </div>
          </header>
        </div>

        <section aria-label="Conversation" className="fw-chat-bottom-fade relative min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain px-4 pt-2 pb-10 md:px-9">
          <div className="mx-auto w-full max-w-3xl min-w-0">
            {past ? (
              <PastChat past={past} onBack={() => setPast(null)} />
            ) : (
              <div className="min-w-0 space-y-4">
                {showWelcome && (
                  <CoachWelcome
                    day={welcomeDay}
                    onSend={(text) => send(text)}
                    onLogMeal={() => setToolsOpen(true)}
                  />
                )}

                {hasEarlier && (
                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={() => void loadEarlier()}
                      disabled={loadingEarlier}
                      aria-busy={loadingEarlier || undefined}
                      className="fw-press inline-flex min-h-11 items-center gap-2 rounded-full bg-surface px-4 text-[13px] font-bold text-primary-800 ring-1 ring-inset ring-hairline-strong transition-colors hover:bg-primary-50 active:bg-primary-100 disabled:pointer-events-none disabled:opacity-50"
                    >
                      {loadingEarlier && (
                        <span aria-hidden="true" className="size-3.5 shrink-0 animate-spin rounded-full border-2 border-primary-200 border-t-primary-700 motion-reduce:animate-none" />
                      )}
                      {loadingEarlier ? "Loading earlier messages…" : "Show earlier messages"}
                    </button>
                  </div>
                )}

                {items.length > 0 && (
                  <div className="min-w-0">
                    {items.map((item, index) => {
                      const startsRun = items[index - 1]?.role !== item.role;
                      const isLast = index === items.length - 1;
                      return (
                        <div key={item.id} className={cn("max-w-full min-w-0", index === 0 ? "" : startsRun ? "mt-3.5" : "mt-2")}>
                          {item.role === "user" ? (
                            <UserBubble text={item.text} attachments={item.attachments} />
                          ) : (
                            <div className="w-full max-w-full min-w-0 space-y-2" data-testid="coach-assistant-message">
                              {item.streaming && !item.text && item.artifacts.length === 0 && (
                                <WorkingSteps tools={item.tools ?? []} writing={false} />
                              )}
                              {item.error && !item.streaming ? (
                                <TurnErrorCard
                                  text={item.text}
                                  changed={!!item.changed}
                                  startedWrite={(item.tools ?? []).some((tool) => SAVING_TOOL.test(tool))}
                                  canRetry={isLast && !busy}
                                  onRetry={retryLastTurn}
                                />
                              ) : (
                                item.text && (
                                  <div className="max-w-[88%] min-w-0">
                                    <StreamingTextBubble text={item.text} streaming={!!item.streaming} />
                                  </div>
                                )
                              )}
                              {item.artifacts.map((artifact) => (
                                <div key={artifact.id} className="fw-artifact-scope w-full max-w-[92%] min-w-0" data-testid={`artifact-${artifact.type}`}>
                                  <ArtifactRenderer
                                    artifact={cardUndoTarget(artifact) ? { ...artifact, canUndo: artifact.id === undoTargetId } : artifact}
                                    onAction={handleCardAction}
                                  />
                                </div>
                              ))}
                              {isLast && !item.streaming && !busy && (() => {
                                if (item.artifacts.some((artifact) => artifact.type === "quick_replies")) return null;
                                const newest = item.artifacts.at(-1);
                                const followUp = newest ? followUpFor(newest) : null;
                                return followUp ? <CoachFollowUp followUp={followUp} onAsk={(prompt) => send(prompt)} /> : null;
                              })()}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
                <div ref={endRef} />
              </div>
            )}
          </div>
        </section>

        {!past && (
          <div className="px-3 pt-1 pb-3 md:px-9 md:pb-6">
            <div className="mx-auto max-w-3xl space-y-2">
              {menuStage && <MenuSteps stage={menuStage} />}
              {toast && (
                <CoachUndoToast
                  toast={toast}
                  onDismiss={dismissToast}
                  onUndo={(artifactId) => {
                    setToast(null);
                    handleCardAction({ kind: "undo_card", artifactId });
                  }}
                />
              )}
              {pending && (
                <div className={cn(!pendingHidden && "lg:hidden")}>
                  <PendingDock pending={pending} day={confirmDay} onReview={() => setSheetOpen(true)} />
                </div>
              )}
              <CoachComposer
                ref={composerRef}
                input={input}
                onInput={setInput}
                onSubmit={handleSubmit}
                busy={busy}
                attachments={attachments}
                attachDisabled={attachDisabled}
                onFiles={handleFiles}
                onRemove={(id) => setAttachments((current) => current.filter((item) => item.id !== id))}
                uploadError={uploadError}
                toolsOpen={toolsOpen}
                onToolsOpen={setToolsOpen}
                sees={sees}
                placeholder="Ask, or attach a photo…"
              />
            </div>
          </div>
        )}
      </div>

      {columnAtLg && pending && (
        <aside className="relative hidden min-h-0 overflow-y-auto border-l border-hairline px-5 pt-8 pb-6 lg:block xl:hidden">
          <PendingColumn pending={pending} day={confirmDay} onAction={handleCardAction} onHide={() => setHiddenPendingId(pending.id)} />
        </aside>
      )}

      <aside className="relative hidden min-h-0 space-y-5 overflow-y-auto px-5 pt-8 pb-6 xl:block">
        {pending && !pendingHidden && (
          <PendingColumn pending={pending} day={confirmDay} onAction={handleCardAction} onHide={() => setHiddenPendingId(pending.id)} />
        )}
        <TodayPane data={todayData} onAsk={(text) => send(text)} showNext={!showWelcome} />
      </aside>

      {pending && (
        <PendingSheet pending={pending} open={sheetOpen} onOpenChange={setSheetOpen} onAction={handleCardAction} day={confirmDay} />
      )}
    </div>
  );
}

function UserBubble({ text, attachments }: { text: string; attachments?: ChatItem["attachments"] }) {
  return (
    <div className="flex max-w-full min-w-0 justify-end">
      <div className="max-w-[82%] min-w-0 break-words rounded-card rounded-br-tail bg-primary-700 px-3.5 py-2.5 text-[15px] leading-[1.45] text-white duration-300 ease-out-soft animate-in fade-in slide-in-from-bottom-1 [overflow-wrap:anywhere]">
        {attachments && attachments.length > 0 && (
          <div className="mb-2 grid gap-1.5">
            {attachments.map((attachment) => (
              <div key={attachment.id} className="inline-flex max-w-full min-w-0 items-center gap-2 rounded-full bg-white/14 px-3 py-1.5 text-xs font-bold text-white ring-1 ring-inset ring-white/20">
                {attachment.kind === "image" ? (
                  <ImageIcon className="size-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                ) : (
                  <FileText className="size-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                )}
                <span className="min-w-0 truncate">{attachment.name}</span>
                <span className="shrink-0 font-semibold opacity-80">{formatAttachmentSize(attachment.size)}</span>
              </div>
            ))}
          </div>
        )}
        {text}
      </div>
    </div>
  );
}

/** A past chat opens read-only: its cards are shown as they were, and nothing in it can act. */
function PastChat({
  past,
  onBack,
}: {
  past: { title: string; messages: PastMessage[] | null; failed: boolean };
  onBack: () => void;
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 rounded-card border border-hairline bg-surface px-4 py-2.5 shadow-e2">
        <p className="min-w-0 truncate text-sm text-ink-muted">
          <b className="font-bold text-ink">Past chat</b> · read only
        </p>
        <button
          type="button"
          onClick={onBack}
          className="fw-press inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-2 text-sm font-bold text-primary-700 hover:bg-primary-50"
        >
          <ArrowLeft className="size-4" strokeWidth={2} aria-hidden="true" />
          Back to today
        </button>
      </div>
      {past.failed ? (
        <p role="alert" className="text-sm text-ink-muted">This chat could not load.</p>
      ) : past.messages === null ? (
        <div aria-hidden="true" className="h-24 animate-pulse rounded-card bg-surface motion-reduce:animate-none" />
      ) : (
        <div inert className="space-y-3">
          {past.messages.map((message, index) =>
            message.role === "user" ? (
              <UserBubble key={index} text={message.content} />
            ) : (
              <div key={index} className="space-y-2">
                {message.content && (
                  <div className="max-w-[88%] min-w-0">
                    <StreamingTextBubble text={message.content} streaming={false} />
                  </div>
                )}
                {message.artifacts.map((artifact) => (
                  <div key={artifact.id} className="fw-artifact-scope w-full max-w-[92%] min-w-0">
                    <ArtifactRenderer artifact={cardUndoTarget(artifact) ? { ...artifact, canUndo: false } : artifact} onAction={() => undefined} />
                  </div>
                ))}
              </div>
            ),
          )}
        </div>
      )}
    </div>
  );
}

/** Header nav item. Hidden on small screens, where the surface is chat-only. */
function HeaderLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="fw-press hidden min-h-11 items-center whitespace-nowrap rounded-full px-2.5 text-[13px] font-bold text-primary-700 transition-colors hover:bg-primary-50 active:bg-primary-100 sm:inline-flex"
    >
      {children}
    </Link>
  );
}
