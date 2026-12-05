"use client";

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { XIcon } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { Dialog, DialogOverlay, DialogPortal } from "@/components/ui/dialog";

interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Serif sheet title; also the dialog's accessible name. */
  title: React.ReactNode;
  eyebrow?: React.ReactNode;
  description?: React.ReactNode;
  /** Stacked full-width actions at the bottom, primary first. */
  actions?: React.ReactNode;
  /** Accessible name of the close button. */
  closeLabel?: string;
  /** Element to focus on open; defaults to the first focusable element. */
  initialFocus?: DialogPrimitive.Popup.Props["initialFocus"];
  className?: string;
  children?: React.ReactNode;
}

/**
 * Bottom sheet on phones, centred popover card from md up (README 8.10).
 * Built on the same base-ui Dialog as ui/dialog, which supplies the focus
 * trap, Escape and scrim-click dismissal and focus return. Motion comes from
 * the fw-anim classes, which the global reduced-motion rule cuts.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  eyebrow,
  description,
  actions,
  closeLabel = "Close",
  initialFocus,
  className,
  children,
}: SheetProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => onOpenChange(next)}>
      <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Popup
          data-slot="sheet-content"
          initialFocus={initialFocus}
          className={cn(
            "fw-anim-sheet fixed inset-x-0 bottom-0 z-50 max-h-[82dvh] overflow-y-auto overscroll-contain rounded-t-sheet bg-page px-5 pt-2.5 pb-[calc(40px+env(safe-area-inset-bottom))] text-ink shadow-sheet outline-none",
            "md:inset-x-auto md:top-1/2 md:bottom-auto md:left-1/2 md:w-[calc(100%-4rem)] md:max-w-lg md:-translate-x-1/2 md:-translate-y-1/2 md:origin-center md:animate-[fw-pop-in_260ms_var(--ease-out-soft)_both] md:rounded-popover md:border md:border-hairline md:bg-surface md:px-6 md:pt-6 md:pb-6 md:shadow-e4",
            className,
          )}
        >
          {/* Sticky so the title and Close stay reachable while a long sheet scrolls. */}
          <div className="sticky -top-2.5 z-10 -mx-5 -mt-2.5 rounded-t-sheet bg-page px-5 pt-2.5 pb-3 md:-top-6 md:-mx-6 md:-mt-6 md:rounded-t-popover md:bg-surface md:px-6 md:pt-6">
            <span
              aria-hidden="true"
              className="mx-auto mb-3 block h-[5px] w-10 rounded-full bg-hairline-strong md:hidden"
            />
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                {eyebrow && (
                  <p className="type-eyebrow text-primary-700">{eyebrow}</p>
                )}
                <DialogPrimitive.Title
                  className={cn("type-sheet-title text-ink", eyebrow && "mt-1")}
                >
                  {title}
                </DialogPrimitive.Title>
                {description && (
                  <DialogPrimitive.Description className="mt-1.5 text-sm leading-normal text-ink-muted">
                    {description}
                  </DialogPrimitive.Description>
                )}
              </div>
              <DialogPrimitive.Close
                aria-label={closeLabel}
                className="fw-press relative flex size-9 shrink-0 items-center justify-center rounded-full bg-surface text-ink ring-1 ring-inset ring-hairline-strong transition-colors after:absolute after:-inset-1 after:content-[''] hover:bg-primary-50"
              >
                <XIcon
                  aria-hidden="true"
                  className="size-[18px]"
                  strokeWidth={2}
                />
              </DialogPrimitive.Close>
            </div>
          </div>
          {children && <div className="mt-1">{children}</div>}
          {actions && (
            <div className="mt-5 flex flex-col gap-2.5">{actions}</div>
          )}
        </DialogPrimitive.Popup>
      </DialogPortal>
    </Dialog>
  );
}
