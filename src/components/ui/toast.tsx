"use client";

import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Check, Undo2 } from "lucide-react";
import { cn } from "@/lib/utils/cn";

interface ToastProps {
  children: React.ReactNode;
  /** Called after `duration` ms. Omit to keep the toast until the caller removes it. */
  onDismiss?: () => void;
  duration?: number;
  /** "undo" swaps the check for an undo mark and expects an `action`. */
  variant?: "done" | "undo";
  /** One text button at the end, e.g. Undo. */
  action?: { label: string; onAction: () => void };
  className?: string;
}

/**
 * Confirms a completed action (README 8.11). Render it only while it should
 * show; it sits 12px above `--fw-bottom-clearance` (the shell sets it to the
 * tab bar plus safe area) on phones, bottom-right on desktop.
 * The timer pauses while the pointer or focus is on the toast.
 */
export function Toast({ children, onDismiss, duration = 2600, variant = "done", action, className }: ToastProps) {
  const [paused, setPaused] = useState(false);
  const remaining = useRef(duration);
  const dismissRef = useRef(onDismiss);
  const timed = Boolean(onDismiss);

  useEffect(() => {
    dismissRef.current = onDismiss;
  });

  useEffect(() => {
    remaining.current = duration;
  }, [duration]);

  useEffect(() => {
    if (!timed || paused) return;
    const started = Date.now();
    const timer = setTimeout(() => dismissRef.current?.(), remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current = Math.max(800, remaining.current - (Date.now() - started));
    };
  }, [timed, paused]);

  return (
    <div
      role="status"
      aria-live="polite"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPaused(false);
      }}
      className={cn(
        "fw-anim-toast fixed inset-x-4 bottom-[calc(var(--fw-bottom-clearance,calc(92px+env(safe-area-inset-bottom)))+12px)] z-[70] flex items-center gap-2.5 rounded-inner bg-primary-950 px-3.5 py-3 text-sm font-semibold text-white shadow-toast md:inset-x-auto md:right-6 md:bottom-6 md:max-w-sm",
        action && "pr-2",
        className
      )}
    >
      <span
        aria-hidden="true"
        className="flex size-[22px] shrink-0 items-center justify-center rounded-full bg-primary-300 text-primary-950"
      >
        {variant === "undo" ? <Undo2 className="size-3" strokeWidth={3} /> : <Check className="size-3" strokeWidth={3} />}
      </span>
      <span className="min-w-0 flex-1 break-words">{children}</span>
      {action && (
        <button
          type="button"
          onClick={action.onAction}
          className="fw-press relative inline-flex h-9 shrink-0 items-center rounded-full bg-white px-3.5 text-[13px] font-bold text-primary-950 after:absolute after:inset-x-0 after:-inset-y-1 after:content-[''] hover:bg-primary-50"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}

interface UndoEntry {
  key: number;
  owner: string;
  message: React.ReactNode;
  onUndo: () => void;
  onExpire?: () => void;
  duration: number;
}

let current: UndoEntry | null = null;
let nextKey = 1;
const listeners = new Set<() => void>();

function setCurrent(entry: UndoEntry | null) {
  current = entry;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export interface ShowUndoOptions {
  /** Runs when the toast times out without Undo, e.g. to commit a delete. */
  onExpire?: () => void;
  /** Default 5000 ms. */
  duration?: number;
}

/**
 * "X removed. Undo" with no provider. Only one undo toast shows app-wide; a
 * new one replaces the last, and the replaced one's `onExpire` runs. Render
 * `undoToast` anywhere in the component that calls `showUndo`.
 *
 * ```tsx
 * const { showUndo, undoToast } = useUndoToast();
 * showUndo("Oats removed", () => restore(item));
 * return <>{list}{undoToast}</>;
 * ```
 */
export function useUndoToast() {
  const owner = useId();
  const entry = useSyncExternalStore(subscribe, () => current, () => null);

  const showUndo = useCallback(
    (message: React.ReactNode, onUndo: () => void, options: ShowUndoOptions = {}) => {
      current?.onExpire?.();
      setCurrent({ key: nextKey++, owner, message, onUndo, onExpire: options.onExpire, duration: options.duration ?? 5000 });
    },
    [owner],
  );

  const dismiss = useCallback(() => {
    if (current?.owner === owner) setCurrent(null);
  }, [owner]);

  useEffect(
    () => () => {
      if (current?.owner === owner) {
        current.onExpire?.();
        setCurrent(null);
      }
    },
    [owner],
  );

  const mine = entry && entry.owner === owner ? entry : null;
  const undoToast =
    mine && typeof document !== "undefined"
      ? createPortal(
          <Toast
            key={mine.key}
            variant="undo"
            duration={mine.duration}
            onDismiss={() => {
              if (current?.key !== mine.key) return;
              mine.onExpire?.();
              setCurrent(null);
            }}
            action={{
              label: "Undo",
              onAction: () => {
                if (current?.key !== mine.key) return;
                setCurrent(null);
                mine.onUndo();
              },
            }}
          >
            {mine.message}
          </Toast>,
          document.body,
        )
      : null;

  return { showUndo, dismiss, undoToast };
}
