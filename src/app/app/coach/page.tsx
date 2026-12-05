"use client";
import { coachImageTypes, coachTextTypes, MAX_COACH_ATTACHMENT_BYTES } from "@/lib/coach/types";

/**
 * Coach — agentic chat. Every action runs through /api/coach/turn (live
 * Anthropic model + 36 tools) and renders an inline artifact card. No intent
 * routing, no "go to that page" — the old deterministic version is archived
 * in _legacy/ for one commit.
 */

import Link from "next/link";
import { usePreviewIdentity } from "@/components/auth/preview-identity";
import { FormEvent, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Calculator,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  ExternalLink,
  FileText,
  Heading2,
  ImageIcon,
  Link2,
  ListTree,
  Paperclip,
  RotateCcw,
  ShoppingBasket,
  SquarePen,
  Table2,
  X,
} from "lucide-react";
import {
  Button,
  buttonBaseStyles,
  buttonSizeStyles,
  buttonVariantStyles,
} from "@/components/ui/button";
import { ListCard } from "@/components/ui/list-card";
import { SectionHeader } from "@/components/ui/section-header";
import { cn } from "@/lib/utils/cn";
import { readClientIdentity } from "@/lib/client-identity";
import { createClient } from "@/lib/supabase/client";
import { SAMPLE_USER } from "@/lib/preview-session";
import { readPreviewOnboardingOverride } from "@/lib/preview-onboarding";
import { remaining } from "@/lib/fuelwell-data";
import { useDayLog } from "@/lib/use-day-log";
import { useCoachChat, type CoachProfile } from "@/lib/coach/client-store";
import type { CoachAttachment } from "@/lib/coach/types";
import {
  ArtifactRenderer,
  ConfirmCard,
  StreamingTextBubble,
} from "@/components/coach/artifacts";
import type { ArtifactSpec } from "@/lib/coach/types";
import type { CoachCardAction } from "@/components/coach/artifacts";

const INITIAL_PROFILE: CoachProfile = {
  displayName: undefined,
  goal: "lose",
  dietaryPreference: "none",
};

const richPreviewMarkdown = `## Dinner options for 102g protein left

| Option | Protein | Why it fits |
| --- | ---: | --- |
| Salmon bowl | 42g | Balanced fats, easy carbs |
| Turkey quinoa bowl | 48g | Highest protein density |

1. Build the plate:
   - Start with protein
   - Add produce
   - Finish with the carb gap

Formula check: $102g - 42g = 60g$ left after dinner.

![FuelWell rich chat preview](/icon-512.png)

[Open nutrition detail](/app/nutrition)`;

const MAX_ATTACHMENTS = 5;
function attachmentKind(file: File): CoachAttachment["kind"] | null {
  if (coachImageTypes.some(type => type === file.type)) return "image";
  if (file.type === "application/pdf") return "pdf";
  if (coachTextTypes.some(type => type === file.type)) return "text";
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
    mediaType: kind === "text" && !coachTextTypes.some(type => type === file.type) ? "text/plain" : file.type,
    size: file.size,
    kind,
  };

  if (kind === "text") {
    return { ...base, text: (await file.text()).slice(0, 80_000) };
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
    reader.readAsDataURL(file);
  });

  return {
    ...base,
    data: dataUrl.split(",")[1] ?? "",
  };
}

function formatAttachmentSize(size: number) {
  if (size >= 1024 * 1024) return `${(size / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(size / 1024))} KB`;
}

type CoachActionDrawerState = {
  id: string;
  artifact?: ArtifactSpec;
  confirm?: {
    toolName: string;
    input: unknown;
    prompt: string;
    token: string;
  };
} | null;

function latestActionDrawer(
  items: Array<{
    id: string;
    role: "user" | "assistant";
    artifacts: ArtifactSpec[];
    confirm?: {
      toolName: string;
      input: unknown;
      prompt: string;
      token: string;
    } | null;
  }>,
): CoachActionDrawerState {
  for (let index = items.length - 1; index >= 0; index -= 1) {
    const item = items[index];
    if (item.role !== "assistant") continue;
    const artifact = item.artifacts.at(-1);
    if (artifact || item.confirm) {
      return {
        id: artifact?.id ?? `${item.id}-confirm`,
        artifact,
        confirm: item.confirm ?? undefined,
      };
    }
  }
  return null;
}

export default function CoachPage() {
  const preview = usePreviewIdentity();
  const { totals, targets } = useDayLog();
  const [profile, setProfile] = useState<CoachProfile>(INITIAL_PROFILE);
  const {
    items,
    busy,
    sendMessage,
    handleCardAction,
    newConversation,
    retryLastTurn,
    hasEarlier,
    loadEarlier,
    loadingEarlier,
  } = useCoachChat(profile);
  const [input, setInput] = useState(() => {
    if (typeof window === "undefined") return "";
    return new URLSearchParams(window.location.search).get("prompt") ?? "";
  });
  const [attachments, setAttachments] = useState<CoachAttachment[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [dismissedDrawerId, setDismissedDrawerId] = useState<string | null>(null);
  const [collapsedDrawerId, setCollapsedDrawerId] = useState<string | null>(null);
  const [showTour, setShowTour] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLFormElement>(null);
  // Distance from the composer's top to the bottom of the screen. The composer
  // grows upward (attachment tray, upload error) and the quick log pill rides
  // on top of it, so the phone action panel ends above the measured pill rather
  // than at a fixed line.
  const [composerClearance, setComposerClearance] = useState<number | null>(null);

  useEffect(() => {
    const composer = composerRef.current;
    // Without ResizeObserver the panel keeps its fixed fallback line.
    if (!composer || typeof ResizeObserver === "undefined") return;
    const measure = () =>
      setComposerClearance(Math.round(window.innerHeight - composer.getBoundingClientRect().top));
    const resize = new ResizeObserver(measure);
    resize.observe(composer);
    window.addEventListener("resize", measure);
    measure();
    return () => {
      resize.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  useEffect(() => {
    async function loadProfile() {
      if (preview) {
        const override = readPreviewOnboardingOverride()?.data;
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
      // Without a confirmed session the read would go out with no token and
      // come back empty, and the defaults below would pass for a profile.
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
        goal: data.goal ?? "lose",
        activityLevel: data.activity_level ?? undefined,
        dietaryPreference: data.dietary_preference ?? "none",
        weightKg: data.weight_kg ?? undefined,
        heightCm: data.height_cm ?? undefined,
      });
    }
    void loadProfile();
  }, [preview]);

  // Follow the newest message only. Keying on the LAST item's signature (not
  // the whole array) keeps "show earlier" prepends from yanking the viewport
  // to the bottom, and instant scrolling during streaming avoids restarting a
  // smooth scroll on every token batch.
  const lastItem = items.at(-1);
  const lastItemSignature = lastItem
    ? `${lastItem.id}:${lastItem.text.length}:${lastItem.artifacts.length}:${lastItem.streaming ? 1 : 0}`
    : "";
  useEffect(() => {
    if (items.length > 0 || busy) {
      endRef.current?.scrollIntoView({ behavior: busy ? "auto" : "smooth" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastItemSignature, busy]);

  const quickPrompts = useMemo(() => {
    if (totals.calories === 0) {
      return [
        "What should I do right now?",
        "Analyze a menu or food photo",
        "Log my breakfast",
        "Plan a 30 min workout",
      ];
    }
    const proteinLeft = remaining(totals.protein, targets.protein);
    return [
      "What should I do right now?",
      proteinLeft >= 40 ? `Suggest a meal with ${proteinLeft}g protein left` : "What can I eat tonight?",
      "Give me my daily recap",
      "Analyze a menu or food photo",
      "Plan a workout for today",
    ];
  }, [totals, targets]);

  const actionDrawer = latestActionDrawer(items);
  const showActionDrawer = !!actionDrawer && dismissedDrawerId !== actionDrawer.id;
  const isActionDrawerCollapsed = !!actionDrawer && collapsedDrawerId === actionDrawer.id;
  const attachDisabled = busy || attachments.length >= MAX_ATTACHMENTS;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const text = input.trim();
    if ((!text && attachments.length === 0) || busy) return;
    if (actionDrawer) setCollapsedDrawerId(actionDrawer.id);
    setInput("");
    setAttachments([]);
    setUploadError(null);
    void sendMessage(
      text || "Please interpret the attached file(s) for my nutrition, workout, recovery, or health decision.",
      attachments
    );
  }

  async function handleAttachmentChange(files: FileList | null) {
    if (!files?.length) return;
    setUploadError(null);
    try {
      const available = Math.max(0, MAX_ATTACHMENTS - attachments.length);
      const selected = Array.from(files).slice(0, available);
      const next = await Promise.all(selected.map(readAttachment));
      setAttachments((current) => [...current, ...next]);
      if (files.length > available) {
        setUploadError(`Attached the first ${available} file${available === 1 ? "" : "s"}. Limit is ${MAX_ATTACHMENTS} per coach turn.`);
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Could not attach that file.");
    }
  }

  return (
    <div
      className={cn(
        "fw-coach-page flex h-full flex-col",
        // From xl the open action panel takes its own column (416px wide, 16px
        // from the edge) instead of covering the header links and the transcript.
        // Below xl the column left for the header would be too narrow for its links.
        showActionDrawer && !isActionDrawerCollapsed && "xl:pr-[28rem]"
      )}
    >
      <div className="px-4 pt-2 pb-3 md:px-9 md:pt-8 md:pb-4">
        <header className="mx-auto flex max-w-3xl items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="type-display text-ink">Coach</h1>
            {/* The supporting line doubles as the live status line, so the busy
                state gets a pulsing dot rather than only a word change. */}
            <p
              className="mt-1.5 flex items-center gap-1.5 text-sm leading-normal text-ink-muted"
              aria-live="polite"
            >
              {busy && (
                <span
                  aria-hidden="true"
                  className="size-1.5 shrink-0 animate-pulse rounded-full bg-primary-500 motion-reduce:animate-none"
                />
              )}
              <span>{busy ? "Working..." : "Plan, log, and review. Changes wait for your OK."}</span>
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <HeaderLink href="/app/coach/attachments">Attachments</HeaderLink>
            <HeaderLink href="/app/coach/menu-review">Menu review</HeaderLink>
            <HeaderLink href="/app/dashboard">Dashboard</HeaderLink>
            {/* Drawn at 36px; the pseudo-element pads the hit area to 44px. */}
            <button
              type="button"
              onClick={newConversation}
              className="fw-press relative ml-1 inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-surface px-3.5 text-[13px] font-bold text-primary-800 ring-1 ring-inset ring-hairline-strong transition-colors after:absolute after:-inset-1 after:content-[''] hover:bg-primary-50 active:bg-primary-100"
            >
              <SquarePen className="size-3.5 shrink-0" strokeWidth={2.4} aria-hidden="true" />
              New chat
            </button>
          </div>
        </header>
      </div>

      {/* The bottom fade is always on, and the bottom padding is deeper than
          the mask and the quick log pill that rests over the transcript's
          bottom-right corner, so neither can cover the last message. */}
      <main className="fw-chat-bottom-fade min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain px-4 pt-2 pb-20 md:px-9 md:pt-2">
        <div className="mx-auto w-full max-w-3xl min-w-0">
          <div className="min-w-0 space-y-4">
            {items.length === 0 && (
            <div className="space-y-4">
              <section className="rounded-card border border-mint-line bg-mint-block p-4 md:p-[18px]">
                <p className="type-eyebrow text-primary-700">Where you are</p>
                <h2 className="mt-1 type-statement text-[22px] leading-[1.2] text-ink">
                  Ask for the next useful move.
                </h2>
                <p className="mt-1.5 hidden max-w-2xl text-sm leading-normal text-neutral-600 sm:block">
                  One chat that reads your day and acts on it — meals logged,
                  workouts planned, groceries updated, numbers explained.
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <span className="inline-flex items-baseline whitespace-nowrap rounded-full bg-surface px-3 py-1.5 text-[13px] font-bold text-ink ring-1 ring-inset ring-hairline-strong">
                    {remaining(totals.calories, targets.calories).toLocaleString()} kcal left
                  </span>
                  <span className="inline-flex items-baseline whitespace-nowrap rounded-full bg-surface px-3 py-1.5 text-[13px] font-bold text-ink ring-1 ring-inset ring-hairline-strong">
                    {remaining(totals.protein, targets.protein)}g protein left
                  </span>
                </div>
                <Button
                  className="mt-4"
                  onClick={() => void sendMessage("What should I do right now?")}
                >
                  Ask for today&apos;s plan
                  <ArrowRight className="size-3.5 shrink-0" strokeWidth={2.4} aria-hidden="true" />
                </Button>
              </section>

              <section>
                <p className="type-eyebrow text-primary-700">Try asking</p>
                <h2 className="sr-only">Start with a useful question</h2>
                <ListCard as="ul" className="mt-2">
                  {quickPrompts.map((prompt) => (
                    <li key={prompt}>
                      <button
                        type="button"
                        onClick={() => void sendMessage(prompt)}
                        className="fw-press flex min-h-12 w-full items-center gap-2.5 px-4 py-[15px] text-left text-[15px] font-medium leading-snug text-ink transition-colors hover:bg-page"
                      >
                        <span className="min-w-0 flex-1">{prompt}</span>
                        <ArrowRight
                          className="size-4 shrink-0 text-primary-700"
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                      </button>
                    </li>
                  ))}
                </ListCard>
              </section>

              <button
                type="button"
                onClick={() => setShowTour((value) => !value)}
                aria-expanded={showTour}
                className="fw-press flex min-h-12 w-full items-center justify-between gap-3 rounded-card border border-hairline bg-surface px-4 py-3 text-left text-sm font-bold text-primary-700 shadow-e2 transition-colors hover:border-primary-200"
              >
                <span className="min-w-0">How Coach works and what it can do</span>
                <ChevronDown
                  className={cn(
                    "size-4 shrink-0 transition-transform duration-200 ease-out-soft",
                    showTour && "rotate-180"
                  )}
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </button>
              {showTour && (
              <div className="grid gap-4 duration-300 ease-out-soft animate-in fade-in slide-in-from-top-2">
                <section className="rounded-card border border-hairline bg-surface p-4 shadow-e2 md:p-[18px]">
                  <SectionHeader
                    eyebrow="How a chat plays out"
                    title="From question to logged in three moves"
                  />
                  <ol className="mt-3 divide-y divide-hairline-soft">
                    {[
                      {
                        title: "You ask",
                        body: "“What fits my macros tonight?” — plain words, or a menu photo.",
                      },
                      {
                        title: "The coach checks your actual day",
                        body: "It reads today's totals, targets, and history, then proposes options that fit the gap.",
                      },
                      {
                        title: "One tap makes it real",
                        body: "Confirm and the meal is logged, groceries update, and the dashboard reflects it instantly.",
                      },
                    ].map((step, index) => (
                      <li key={step.title} className="flex gap-3 py-3 first:pt-1 last:pb-0">
                        <span
                          aria-hidden="true"
                          className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-700 text-[13px] font-bold text-white"
                        >
                          {index + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-[15px] font-semibold leading-snug text-ink">{step.title}</p>
                          <p className="mt-0.5 text-sm leading-normal text-ink-muted">{step.body}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </section>
                <section className="rounded-card border border-hairline bg-surface p-4 shadow-e2 md:p-[18px]">
                  <SectionHeader
                    eyebrow="What it can do"
                    title="A coach with hands, not just answers"
                  />
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {[
                      {
                        icon: Camera,
                        title: "Log meals",
                        body: "Text, menus, or food photos become logged macros.",
                      },
                      {
                        icon: Dumbbell,
                        title: "Plan workouts",
                        body: "Sessions sized to your recovery and schedule.",
                      },
                      {
                        icon: ShoppingBasket,
                        title: "Recipes to groceries",
                        body: "Pick a meal and the grocery list updates itself.",
                      },
                      {
                        icon: BarChart3,
                        title: "Explain your numbers",
                        body: "Honest readouts of targets, trends, and trade-offs.",
                      },
                    ].map((capability) => (
                      <div key={capability.title} className="rounded-inner bg-page p-3.5">
                        <capability.icon
                          aria-hidden="true"
                          className="size-5 text-primary-700"
                          strokeWidth={2}
                        />
                        <p className="mt-2 text-sm font-bold text-ink">{capability.title}</p>
                        <p className="mt-0.5 text-sm leading-normal text-ink-muted">
                          {capability.body}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
              )}
            </div>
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
                    <span
                      aria-hidden="true"
                      className="size-3.5 shrink-0 animate-spin rounded-full border-2 border-primary-200 border-t-primary-700 motion-reduce:animate-none"
                    />
                  )}
                  {loadingEarlier ? "Loading earlier messages…" : "Show earlier messages"}
                </button>
              </div>
            )}

            {items.length > 0 && (
            <div className="min-w-0">
            {items.map((item, index) => {
              const hiddenArtifactId = showActionDrawer ? actionDrawer?.artifact?.id : undefined;
              const visibleArtifacts = hiddenArtifactId
                ? item.artifacts.filter((artifact) => artifact.id !== hiddenArtifactId)
                : item.artifacts;
              const hideConfirm =
                showActionDrawer && item.confirm && actionDrawer?.id === `${item.id}-confirm`;
              // 8px between pieces of one turn, 14px where the speaker changes.
              const startsRun = items[index - 1]?.role !== item.role;

              return (
            <div
              key={item.id}
              className={cn(
                "max-w-full min-w-0",
                index === 0 ? "" : startsRun ? "mt-3.5" : "mt-2"
              )}
            >
              {item.role === "user" ? (
                <div className="flex max-w-full min-w-0 justify-end">
                  <div className="max-w-[82%] min-w-0 break-words rounded-card rounded-br-tail bg-primary-700 px-3.5 py-2.5 text-[15px] leading-[1.45] text-white duration-300 ease-out-soft animate-in fade-in slide-in-from-bottom-1 [overflow-wrap:anywhere]">
                    {item.attachments && item.attachments.length > 0 && (
                      <AttachmentSummary attachments={item.attachments} sent />
                    )}
                    {item.text}
                  </div>
                </div>
              ) : (
                <div
                  className="w-full max-w-full min-w-0 space-y-2"
                  data-testid="coach-assistant-message"
                >
                  {(item.text || item.streaming) && (
                    <div className="max-w-[88%] min-w-0">
                      <StreamingTextBubble
                        text={item.text}
                        streaming={!!item.streaming}
                        error={!!item.error && !item.streaming}
                      />
                    </div>
                  )}
                  {visibleArtifacts.map((artifact) => (
                    <div
                      key={artifact.id}
                      className="fw-artifact-scope w-full max-w-[92%] min-w-0"
                      data-testid={`artifact-${artifact.type}`}
                    >
                      <ArtifactRenderer artifact={artifact} onAction={handleCardAction} />
                    </div>
                  ))}
                  {item.confirm && !hideConfirm && (
                    <div className="max-w-[92%] min-w-0">
                      <ConfirmCard
                        toolName={item.confirm.toolName}
                        input={item.confirm.input}
                        prompt={item.confirm.prompt}
                        token={item.confirm.token}
                        onAction={handleCardAction}
                      />
                    </div>
                  )}
                  {item.error && index === items.length - 1 && !busy && (
                    <button
                      type="button"
                      onClick={retryLastTurn}
                      className="fw-press inline-flex min-h-11 items-center gap-1.5 rounded-full bg-surface px-4 text-[13px] font-bold text-primary-800 ring-1 ring-inset ring-hairline-strong transition-colors hover:bg-primary-50 active:bg-primary-100"
                    >
                      <RotateCcw className="size-3.5 shrink-0" strokeWidth={2.4} aria-hidden="true" />
                      Try again
                    </button>
                  )}
                </div>
              )}
            </div>
              );
            })}
            </div>
            )}

            {items.length === 0 && (
            <RichTextPreview />
            )}

            <div ref={endRef} />
          </div>
        </div>
      </main>

      {/* Rendered as a sibling of <main>, never inside it: the transcript
          carries a mask-image, and a mask on an ancestor clips and fades its
          position:fixed descendants — which would slice the drawer's footer
          actions clean off. */}
      {showActionDrawer && actionDrawer && (
        <CoachActionDrawer
          drawer={actionDrawer}
          collapsed={isActionDrawerCollapsed}
          composerClearance={composerClearance}
          onAction={handleCardAction}
          onCollapse={() => setCollapsedDrawerId(actionDrawer.id)}
          onExpand={() => setCollapsedDrawerId(null)}
          onClose={() => {
            setDismissedDrawerId(actionDrawer.id);
            setCollapsedDrawerId(null);
          }}
        />
      )}

      <div className="px-3 pt-1 pb-3 md:px-9 md:pb-6">
        <form ref={composerRef} onSubmit={handleSubmit} className="mx-auto max-w-3xl space-y-2">
          {attachments.length > 0 && (
            <AttachmentTray
              attachments={attachments}
              onRemove={(id) => setAttachments((current) => current.filter((item) => item.id !== id))}
            />
          )}
          {uploadError && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-inner border border-accent-200 bg-accent-50 px-3.5 py-2.5 text-sm leading-normal text-accent-700"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
              <span className="min-w-0">{uploadError}</span>
            </p>
          )}
          {/* Attach and Send keep 48px hit boxes with the 40px discs drawn
              inside, so the pill is 52px tall with 6px around each disc. The
              pill's focus-within ring is the input's focus indicator; the global
              :focus-visible outline would draw a square box inside the pill. */}
          <div className="flex min-w-0 items-center rounded-full bg-surface p-0.5 shadow-composer ring-1 ring-inset ring-hairline-strong transition-shadow duration-200 ease-out-soft focus-within:ring-2 focus-within:ring-primary-500">
            <label
              className={cn(
                "group flex size-12 shrink-0 items-center justify-center rounded-full",
                attachDisabled ? "cursor-not-allowed opacity-50" : "fw-press cursor-pointer",
                "has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-primary-600"
              )}
              title="Attach screenshot, menu, photo, PDF, email, or text file"
            >
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-10 items-center justify-center rounded-full bg-surface text-primary-700 ring-1 ring-inset ring-hairline-strong transition-colors",
                  !attachDisabled && "group-hover:bg-primary-50"
                )}
              >
                <Paperclip className="size-4" strokeWidth={2} />
              </span>
              <input
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain,text/markdown,text/csv,text/html,application/json,message/rfc822,.png,.jpg,.jpeg,.webp,.gif,.pdf,.eml,.md,.csv,.json,.txt,.html"
                className="sr-only"
                disabled={attachDisabled}
                onChange={(event) => {
                  void handleAttachmentChange(event.target.files);
                  event.currentTarget.value = "";
                }}
                aria-label="Attach screenshot, menu, photo, or file"
              />
            </label>
            <input
              type="text"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onFocus={() => {
                if (actionDrawer) setCollapsedDrawerId(actionDrawer.id);
              }}
              placeholder="Ask, or attach a photo…"
              className="h-10 min-w-0 flex-1 bg-transparent px-2 text-base text-ink placeholder:text-ink-subtle focus:outline-none focus-visible:outline-none! disabled:cursor-not-allowed disabled:opacity-60"
              disabled={busy}
              autoComplete="off"
              // Mobile keyboards otherwise offer a newline key on a form that
              // has no newline to give.
              enterKeyHint="send"
              aria-label="Message Coach"
            />
            <button
              type="submit"
              disabled={(!input.trim() && attachments.length === 0) || busy}
              aria-busy={busy || undefined}
              aria-label="Send"
              className="fw-press group flex size-12 shrink-0 items-center justify-center rounded-full disabled:pointer-events-none"
            >
              <span
                aria-hidden="true"
                className="flex size-10 items-center justify-center rounded-full bg-primary-700 text-white transition-colors group-hover:bg-primary-800 group-disabled:opacity-50"
              >
                {busy ? (
                  <span className="size-4 animate-spin rounded-full border-2 border-white/30 border-t-white motion-reduce:animate-none" />
                ) : (
                  <ArrowRight className="size-[17px]" strokeWidth={2} />
                )}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function CoachActionDrawer({
  drawer,
  collapsed,
  composerClearance,
  onAction,
  onCollapse,
  onExpand,
  onClose,
}: {
  drawer: {
    id: string;
    artifact?: ArtifactSpec;
    confirm?: {
      toolName: string;
      input: unknown;
      prompt: string;
      token: string;
    };
  };
  collapsed: boolean;
  composerClearance: number | null;
  onAction: (action: CoachCardAction) => void;
  onCollapse: () => void;
  onExpand: () => void;
  onClose: () => void;
}) {
  const meta = drawer.artifact
    ? actionDrawerMeta(drawer.artifact)
      : {
        title: "Confirm this action",
        detail: "Review before FuelWell changes your data.",
        route: "/app/coach",
        routeLabel: "Stay in Coach",
        followup: "Explain what will change if I confirm this action.",
      };

  if (collapsed) {
    return (
      <aside className="fixed right-0 top-1/2 z-40 -translate-y-1/2">
        <button
          type="button"
          onClick={onExpand}
          className="fw-press flex min-h-28 w-11 flex-col items-center justify-center gap-2 rounded-l-inner bg-surface text-primary-700 shadow-e3 ring-1 ring-inset ring-hairline-strong transition-colors hover:bg-primary-50 active:bg-primary-100"
          aria-label="Expand coach action panel"
        >
          <ChevronLeft className="size-4" strokeWidth={2} aria-hidden="true" />
          <span className="type-eyebrow rotate-180 [writing-mode:vertical-rl]">
            Action
          </span>
        </button>
      </aside>
    );
  }

  // Phone: a floating panel whose bottom edge clears the composer and the quick
  // log pill resting 10px above it (52px tall, plus a 6px gap), so neither
  // covers the panel's actions. md and up: a right-hand white panel below the
  // top bar, clear of the pill.
  return (
    <aside
      style={
        composerClearance === null
          ? undefined
          : ({ "--fw-drawer-bottom": `${composerClearance + 68}px` } as CSSProperties)
      }
      className="pointer-events-none fixed inset-x-3 top-[calc(env(safe-area-inset-top)+4.5rem)] bottom-[var(--fw-drawer-bottom,calc(max(env(safe-area-inset-bottom),0.5rem)+13.75rem))] z-40 flex flex-col justify-end md:inset-x-auto md:justify-start md:top-[5.5rem] md:right-4 md:bottom-[10.5rem] md:w-[min(26rem,calc(100vw-92px-2rem))]">
      <div className="fw-anim-pop pointer-events-auto flex max-h-full min-h-0 flex-col rounded-card border border-hairline bg-surface p-4 shadow-e4 [--fw-pop-origin:bottom_center] md:[--fw-pop-origin:top_right]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="type-eyebrow text-primary-700">Coach action</p>
            <h2 className="mt-1.5 type-card-title text-ink">{meta.title}</h2>
            <p className="mt-1 text-[13px] leading-normal text-ink-muted">{meta.detail}</p>
          </div>
          <div className="-mr-1 -mt-1 flex shrink-0 items-center">
            <button
              type="button"
              onClick={onCollapse}
              className="fw-press group flex size-11 items-center justify-center rounded-full"
              aria-label="Collapse coach action panel"
            >
              <span
                aria-hidden="true"
                className="flex size-9 items-center justify-center rounded-full bg-surface text-ink ring-1 ring-inset ring-hairline-strong transition-colors group-hover:bg-primary-50"
              >
                <ChevronRight className="size-4" strokeWidth={2} />
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="fw-press group flex size-11 items-center justify-center rounded-full"
              aria-label="Close coach action panel"
            >
              <span
                aria-hidden="true"
                className="flex size-9 items-center justify-center rounded-full bg-surface text-ink ring-1 ring-inset ring-hairline-strong transition-colors group-hover:bg-primary-50"
              >
                <X className="size-4" strokeWidth={2} />
              </span>
            </button>
          </div>
        </div>

        {/* Content and actions scroll together so on a short phone the
            artifact's own confirm buttons come before the panel's links; from
            md the actions stick to the bottom once the artifact overflows.
            A confirm card is capped at the panel's room (its prompt scrolls
            inside it) so Yes and Cancel never fall below the panel. */}
        <div className="mt-3 flex min-h-0 flex-1 flex-col overflow-y-auto">
          {drawer.artifact ? (
            <div className="fw-artifact-scope shrink-0">
              <ArtifactRenderer artifact={drawer.artifact} onAction={onAction} />
            </div>
          ) : drawer.confirm ? (
            <div className="flex max-h-full shrink-0 flex-col">
              <ConfirmCard
                toolName={drawer.confirm.toolName}
                input={drawer.confirm.input}
                prompt={drawer.confirm.prompt}
                token={drawer.confirm.token}
                onAction={onAction}
              />
            </div>
          ) : null}

          <div className="grid shrink-0 gap-2 bg-surface pt-3 min-[400px]:grid-cols-2 md:sticky md:bottom-0 md:grid-cols-1">
            <Link
              href={meta.route}
              className={cn(buttonBaseStyles, buttonVariantStyles.primary, buttonSizeStyles.md)}
            >
              {meta.routeLabel}
              <ExternalLink className="size-3.5 shrink-0" strokeWidth={2.4} aria-hidden="true" />
            </Link>
            <Button
              variant="secondary"
              onClick={() => onAction({ kind: "send_message", text: meta.followup })}
            >
              Ask Coach to review this
            </Button>
          </div>
        </div>
      </div>
    </aside>
  );
}

function actionDrawerMeta(artifact: ArtifactSpec) {
  switch (artifact.type) {
    case "grocery_list":
      return {
        title: "Grocery list updated",
        detail: "Snapshot reflects the same list used on the Groceries page.",
        route: "/app/grocery-list",
        routeLabel: "Open Groceries",
        followup: "Review my grocery list and tell me the next best shopping move.",
      };
    case "meal_logged":
    case "meal_deleted":
    case "todays_plate":
    case "meal_suggestions":
    case "food_search_results":
      return {
        title: "Nutrition data updated",
        detail: "Meal changes update today's macro math across FuelWell.",
        route: "/app/log",
        routeLabel: "Open Log Meal",
        followup: "Review today's meals and macros after this change.",
      };
    case "workout_logged":
    case "workout_plan":
    case "workout_session":
    case "workout_suggestions":
      return {
        title: "Workout context ready",
        detail: "Workout actions update the same activity context used in Fitness.",
        route: "/app/workouts",
        routeLabel: "Open Workouts",
        followup: "Review this workout against my recent training and recovery.",
      };
    case "recipe_list":
    case "recipe_detail":
    case "meal_plan":
      return {
        title: "Recipe or meal plan ready",
        detail: "Use this to save food ideas into meals or groceries.",
        route: "/app/recipes",
        routeLabel: "Open Recipes",
        followup: "Turn this into a practical meal plan and grocery list.",
      };
    case "preferences_updated":
    case "target_change_proposal":
    case "goal_progress":
    case "weekly_goal_review":
      return {
        title: "Profile and targets reviewed",
        detail: "These settings shape calorie targets, macros, and coach guidance.",
        route: "/app/settings#health-profile",
        routeLabel: "Open Settings",
        followup: "Explain how this affects my calorie target and macros.",
      };
    case "macro_history":
    case "inflows_outflows":
    case "weight_trend":
    case "daily_recap":
    case "health_score":
    case "metric_explainer":
      return {
        title: "Stats review ready",
        detail: "Coach can turn your history into charts, summaries, and next moves.",
        route: "/app/daily-review",
        routeLabel: "Open Daily Review",
        followup: "Summarize the pattern and tell me what to change next.",
      };
    default:
      return {
        title: "Coach result ready",
        detail: "This panel keeps the latest action visible while you keep chatting.",
        route: "/app/coach",
        routeLabel: "Stay in Coach",
        followup: "Explain what I should do with this result.",
      };
  }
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

function AttachmentTray({
  attachments,
  onRemove,
}: {
  attachments: CoachAttachment[];
  onRemove: (id: string) => void;
}) {
  return (
    // min-w on the chips is 11rem so two fit inside a 320px viewport before the
    // rail starts scrolling, and the row never forces the composer wider.
    <div className="fw-rich-scroll flex gap-2 pb-0.5">
      {attachments.map((attachment) => (
        <div
          key={attachment.id}
          className="flex min-w-[11rem] max-w-[15rem] items-center gap-2.5 rounded-inner border border-hairline bg-surface py-1.5 pl-1.5 pr-0.5"
        >
          <AttachmentIcon attachment={attachment} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold text-ink">{attachment.name}</p>
            <p className="truncate text-xs text-ink-muted">
              {attachment.kind} · {formatAttachmentSize(attachment.size)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onRemove(attachment.id)}
            className="fw-press flex size-11 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-accent-50 hover:text-accent-700 active:bg-accent-100"
            aria-label={`Remove ${attachment.name}`}
          >
            <X className="size-4" strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}

function AttachmentSummary({
  attachments,
  sent = false,
}: {
  attachments: Array<Pick<CoachAttachment, "id" | "name" | "mediaType" | "size" | "kind">>;
  sent?: boolean;
}) {
  return (
    <div className={cn("mb-2 grid gap-1.5", sent ? "text-white" : "text-ink")}>
      {attachments.map((attachment) => (
        <div
          key={attachment.id}
          className={cn(
            "inline-flex max-w-full items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold",
            sent ? "bg-white/14 text-white ring-1 ring-inset ring-white/20" : "bg-mint-block text-primary-800"
          )}
        >
          {attachment.kind === "image" ? (
            <ImageIcon className="size-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
          ) : (
            <FileText className="size-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
          )}
          <span className="truncate">{attachment.name}</span>
          <span className="shrink-0 font-semibold opacity-80">
            {formatAttachmentSize(attachment.size)}
          </span>
        </div>
      ))}
    </div>
  );
}

function AttachmentIcon({ attachment }: { attachment: CoachAttachment }) {
  if (attachment.kind === "image" && attachment.data) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`data:${attachment.mediaType};base64,${attachment.data}`}
        alt=""
        className="size-11 shrink-0 rounded-inner bg-page object-cover"
      />
    );
  }

  const Icon = attachment.kind === "image" ? ImageIcon : FileText;
  return (
    <span
      aria-hidden="true"
      className="flex size-11 shrink-0 items-center justify-center rounded-inner bg-page text-primary-700"
    >
      <Icon className="size-5" strokeWidth={2} />
    </span>
  );
}

function RichTextPreview() {
  const capabilities = [
    { label: "Tables", detail: "Meal comparisons and macro rows", icon: Table2 },
    { label: "Nested lists", detail: "Steps, substeps, and checklists", icon: ListTree },
    { label: "Formulas", detail: "Math rendered inline with KaTeX", icon: Calculator },
    { label: "Media", detail: "Images and links inside replies", icon: ImageIcon },
  ];

  return (
    <section className="max-w-full min-w-0 overflow-hidden rounded-card border border-hairline bg-surface p-4 shadow-e2 md:p-[18px]">
      <SectionHeader
        eyebrow="Rich response support"
        title="Coach answers can be structured, visual, and math-aware."
        description="The same chat bubble supports headers, nested lists, tables, formulas, links, and inline media when the coach replies."
      />
      <div className="mt-4 hidden max-w-full min-w-0 gap-2 sm:grid sm:grid-cols-2">
        {capabilities.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="flex max-w-full min-w-0 gap-3 rounded-inner bg-page p-3">
              <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary-700" strokeWidth={2} />
              <div className="min-w-0">
                <p className="text-sm font-bold text-ink">{item.label}</p>
                <p className="text-xs text-ink-muted">{item.detail}</p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-4 grid max-w-full min-w-0 gap-3">
        {/* The demo app icon renders as a compact media chip here, not at the
            full-width size real coach photos get. */}
        <div className="max-w-[88%] min-w-0 [&_img]:size-16 [&_img]:rounded-inner [&_img]:object-contain">
          <StreamingTextBubble text={richPreviewMarkdown} streaming={false} />
        </div>
        <div className="hidden max-w-full min-w-0 rounded-inner bg-page p-4 md:block">
          <Heading2 aria-hidden="true" className="size-5 text-primary-700" strokeWidth={2} />
          <h3 className="mt-2 type-card-title text-ink">Inline artifacts stay in the conversation.</h3>
          <p className="mt-1 text-sm leading-normal text-ink-muted">
            The coach can answer in prose, then attach action cards for logging meals, opening pages, or saving preferences.
          </p>
          <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-mint-block px-2.5 py-1 text-xs font-bold text-primary-800">
            <Link2 className="size-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
            Chat-native actions
          </span>
        </div>
      </div>
    </section>
  );
}
