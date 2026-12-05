"use client";

import { useEffect } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils/cn";

interface ToastProps {
  children: React.ReactNode;
  /** Called after `duration` ms. Omit to keep the toast until the caller removes it. */
  onDismiss?: () => void;
  duration?: number;
  className?: string;
}

/**
 * Confirms a completed action (README 8.11). Render it only while it should
 * show; it positions itself above the phone tab bar, bottom-right on desktop.
 */
export function Toast({ children, onDismiss, duration = 2600, className }: ToastProps) {
  useEffect(() => {
    if (!onDismiss) return;
    const timer = setTimeout(onDismiss, duration);
    return () => clearTimeout(timer);
  }, [onDismiss, duration]);

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "fw-anim-toast fixed inset-x-4 bottom-[calc(104px+env(safe-area-inset-bottom))] z-[70] flex items-center gap-2.5 rounded-inner bg-primary-950 px-3.5 py-3 text-sm font-semibold text-white shadow-toast md:inset-x-auto md:right-6 md:bottom-6 md:max-w-sm",
        className
      )}
    >
      <span
        aria-hidden="true"
        className="flex size-[22px] shrink-0 items-center justify-center rounded-full bg-primary-300 text-primary-950"
      >
        <Check className="size-3" strokeWidth={3} />
      </span>
      <span className="min-w-0">{children}</span>
    </div>
  );
}
