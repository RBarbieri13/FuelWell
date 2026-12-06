"use client";

import { forwardRef, useEffect, useId, useRef, useSyncExternalStore } from "react";
import { AlertCircle, ArrowUp, Camera, Eye, FileText, ImageIcon, Paperclip, Plus, ScanText, X, type LucideIcon } from "lucide-react";
import type { CoachAttachment } from "@/lib/coach/types";
import { cn } from "@/lib/utils/cn";

export const COACH_FILE_ACCEPT =
  "image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain,text/markdown,text/csv,text/html,application/json,message/rfc822,.png,.jpg,.jpeg,.webp,.gif,.pdf,.eml,.md,.csv,.json,.txt,.html";
const IMAGE_ACCEPT = "image/png,image/jpeg,image/webp,image/gif";

export type AttachIntent = "photo" | "menu" | "file";

export type CoachSeesChip = { label: string; tone?: "alert" };

export function formatAttachmentSize(size: number) {
  if (size >= 1024 * 1024) return `${(size / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(size / 1024))} KB`;
}

type ComposerProps = {
  input: string;
  onInput: (value: string) => void;
  onSubmit: (event: React.FormEvent) => void;
  busy: boolean;
  attachments: CoachAttachment[];
  attachDisabled: boolean;
  onFiles: (files: FileList | null, intent: AttachIntent) => void;
  onRemove: (id: string) => void;
  uploadError: string | null;
  toolsOpen: boolean;
  onToolsOpen: (open: boolean) => void;
  sees: CoachSeesChip[];
  onFocus?: () => void;
  placeholder?: string;
};

/**
 * COA-07: the plus opens Food photo, Scan a menu and File, the camera takes a food photo, and a
 * row of chips names what Coach already reads. The field keeps its "Message Coach" name.
 */
const subscribeNothing = () => () => {};

export const CoachComposer = forwardRef<HTMLFormElement, ComposerProps>(function CoachComposer(
  { input, onInput, onSubmit, busy, attachments, attachDisabled, onFiles, onRemove, uploadError, toolsOpen, onToolsOpen, sees, onFocus, placeholder },
  ref,
) {
  const trayId = useId();
  // The server copy of the page streams into a hidden container that can outlive the first client
  // render for a moment. Leaving the field out of that copy keeps exactly one "Message Coach".
  const clientReady = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!toolsOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      onToolsOpen(false);
      toggleRef.current?.focus();
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [toolsOpen, onToolsOpen]);
  const canSend = (input.trim().length > 0 || attachments.length > 0) && !busy;

  return (
    <form ref={ref} onSubmit={onSubmit} className="space-y-2">
      {toolsOpen && (
        <div id={trayId} className="grid grid-cols-3 gap-2 duration-200 ease-out-soft animate-in fade-in slide-in-from-bottom-1">
          <ToolTile icon={Camera} title="Food photo" detail="Estimate macros" accept={IMAGE_ACCEPT} capture disabled={attachDisabled} onFiles={(f) => onFiles(f, "photo")} />
          <ToolTile icon={ScanText} title="Scan a menu" detail="Rank what fits" accept={IMAGE_ACCEPT} disabled={attachDisabled} onFiles={(f) => onFiles(f, "menu")} />
          <ToolTile icon={Paperclip} title="File" detail="PDF, CSV, email" accept={COACH_FILE_ACCEPT} multiple disabled={attachDisabled} onFiles={(f) => onFiles(f, "file")} />
        </div>
      )}

      {attachments.length > 0 && <AttachmentTray attachments={attachments} onRemove={onRemove} />}

      {uploadError && (
        <p role="alert" className="flex items-start gap-2 rounded-inner border border-rose-100 bg-rose-50 px-3.5 py-2.5 text-sm leading-normal text-rose-700">
          <AlertCircle className="mt-0.5 size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
          <span className="min-w-0">{uploadError}</span>
        </p>
      )}

      {sees.length > 0 && !toolsOpen && (
        <div className="fw-rich-scroll -mx-1 flex items-center gap-1.5 px-1 [scrollbar-width:none]" aria-label="What Coach sees" role="group">
          <span className="flex shrink-0 items-center gap-1 text-xs font-bold text-ink-muted">
            <Eye className="size-3.5" strokeWidth={2} aria-hidden="true" />
            Coach sees
          </span>
          {sees.map((chip) => (
            <span
              key={chip.label}
              className={cn(
                "inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-bold",
                chip.tone === "alert" ? "bg-rose-50 text-rose-700" : "bg-surface text-ink ring-1 ring-inset ring-hairline-strong",
              )}
            >
              {chip.label}
            </span>
          ))}
        </div>
      )}

      <div className="flex min-w-0 items-center rounded-full bg-surface p-0.5 shadow-composer ring-1 ring-inset ring-hairline-strong transition-shadow duration-200 ease-out-soft focus-within:ring-2 focus-within:ring-primary-500">
        <button
          ref={toggleRef}
          type="button"
          onClick={() => onToolsOpen(!toolsOpen)}
          aria-expanded={toolsOpen}
          aria-controls={toolsOpen ? trayId : undefined}
          aria-label={toolsOpen ? "Close photo and file tools" : "Add a photo or file"}
          className="fw-press group flex size-12 shrink-0 items-center justify-center rounded-full"
        >
          <span
            aria-hidden="true"
            className={cn(
              "flex size-10 items-center justify-center rounded-full transition-colors",
              toolsOpen ? "bg-primary-700 text-white" : "bg-surface text-primary-700 ring-1 ring-inset ring-hairline-strong group-hover:bg-primary-50",
            )}
          >
            {toolsOpen ? <X className="size-4" strokeWidth={2.2} /> : <Plus className="size-4" strokeWidth={2.2} />}
          </span>
        </button>
        {!clientReady ? (
          <span aria-hidden="true" className="h-10 min-w-0 flex-1" />
        ) : (
          <input
            type="text"
            value={input}
            onChange={(event) => onInput(event.target.value)}
            onFocus={onFocus}
            placeholder={busy ? "Coach is working" : placeholder ?? "Message Coach"}
            className="h-10 min-w-0 flex-1 bg-transparent px-2 text-base text-ink placeholder:text-ink-subtle focus:outline-none focus-visible:outline-none! disabled:cursor-not-allowed disabled:opacity-60"
            disabled={busy}
            autoComplete="off"
            // Mobile keyboards otherwise offer a newline key on a form that has no newline to give.
            enterKeyHint="send"
            aria-label="Message Coach"
          />
        )}
        <label
          className={cn(
            // Below 360px the + tray's Food photo stands in for it, so the placeholder fits.
            "flex size-11 shrink-0 items-center justify-center rounded-full text-primary-700 max-[359px]:hidden",
            attachDisabled ? "cursor-not-allowed opacity-50" : "fw-press cursor-pointer hover:bg-primary-50",
            "has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-primary-600",
          )}
        >
          <Camera className="size-[18px]" strokeWidth={2} aria-hidden="true" />
          <input
            type="file"
            accept={IMAGE_ACCEPT}
            capture="environment"
            className="sr-only"
            disabled={attachDisabled}
            aria-label="Take a food photo"
            onChange={(event) => {
              onFiles(event.target.files, "photo");
              event.currentTarget.value = "";
            }}
          />
        </label>
        <button
          type="submit"
          disabled={!canSend}
          aria-busy={busy || undefined}
          aria-label="Send"
          className="fw-press group flex size-12 shrink-0 items-center justify-center rounded-full disabled:pointer-events-none"
        >
          <span aria-hidden="true" className="flex size-10 items-center justify-center rounded-full bg-primary-700 text-white transition-colors group-hover:bg-primary-800 group-disabled:opacity-50">
            {busy ? (
              <span className="size-4 animate-spin rounded-full border-2 border-white/30 border-t-white motion-reduce:animate-none" />
            ) : (
              <ArrowUp className="size-[18px]" strokeWidth={2.2} />
            )}
          </span>
        </button>
      </div>
      {/* Always mounted: web and iOS tests find the composer's attach input by this name. */}
      <input
        type="file"
        multiple
        accept={COACH_FILE_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        disabled={attachDisabled}
        aria-label="Attach screenshot, menu, photo, or file"
        onChange={(event) => {
          onFiles(event.target.files, "file");
          event.currentTarget.value = "";
        }}
      />
    </form>
  );
});

function ToolTile({
  icon: Icon,
  title,
  detail,
  accept,
  capture,
  multiple,
  disabled,
  onFiles,
}: {
  icon: LucideIcon;
  title: string;
  detail: string;
  accept: string;
  capture?: boolean;
  multiple?: boolean;
  disabled: boolean;
  onFiles: (files: FileList | null) => void;
}) {
  return (
    <label
      className={cn(
        "flex min-w-0 flex-col items-center gap-1.5 rounded-card border border-hairline bg-surface px-2 py-3 text-center shadow-e2",
        disabled ? "cursor-not-allowed opacity-50" : "fw-press cursor-pointer hover:border-primary-200",
        "has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-primary-600",
      )}
    >
      <span aria-hidden="true" className="flex size-9 items-center justify-center rounded-full text-ink-muted ring-1 ring-inset ring-hairline-strong">
        <Icon className="size-4" strokeWidth={2} />
      </span>
      <span className="text-sm font-bold leading-tight text-ink">{title}</span>
      <span className="text-xs leading-tight text-ink-muted">{detail}</span>
      <input
        type="file"
        accept={accept}
        multiple={multiple}
        {...(capture ? { capture: "environment" as const } : {})}
        className="sr-only"
        disabled={disabled}
        aria-label={`${title}: ${detail}`}
        onChange={(event) => {
          onFiles(event.target.files);
          event.currentTarget.value = "";
        }}
      />
    </label>
  );
}

function AttachmentTray({ attachments, onRemove }: { attachments: CoachAttachment[]; onRemove: (id: string) => void }) {
  return (
    // Chips keep 11rem so two fit inside 320 before the row scrolls, and the row never widens the composer.
    <div className="fw-rich-scroll flex gap-2 pb-0.5">
      {attachments.map((attachment) => (
        <div key={attachment.id} className="flex min-w-[11rem] max-w-[15rem] items-center gap-2.5 rounded-card border border-hairline bg-surface py-1.5 pr-0.5 pl-1.5">
          <AttachmentIcon attachment={attachment} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold text-ink">{attachment.name}</p>
            <p className="truncate text-xs text-ink-muted">
              {attachment.kind === "pdf" ? "PDF" : attachment.kind === "image" ? "Photo" : "Text"} · {formatAttachmentSize(attachment.size)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onRemove(attachment.id)}
            className="fw-press flex size-11 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-page hover:text-ink"
            aria-label={`Remove ${attachment.name}`}
          >
            <X className="size-4" strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}

function AttachmentIcon({ attachment }: { attachment: CoachAttachment }) {
  if (attachment.kind === "image" && attachment.data) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={`data:${attachment.mediaType};base64,${attachment.data}`} alt="" className="size-11 shrink-0 rounded-inner bg-page object-cover" />
    );
  }
  const Icon = attachment.kind === "image" ? ImageIcon : FileText;
  return (
    <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-inner bg-page text-ink-muted">
      <Icon className="size-5" strokeWidth={2} />
    </span>
  );
}
