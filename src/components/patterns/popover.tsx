"use client";

import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { XIcon } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export interface PopoverProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The element the card hangs from, usually the facet pill that opened it. Focus returns here on close. */
  anchor: React.RefObject<HTMLElement | null>;
  title: React.ReactNode;
  eyebrow?: React.ReactNode;
  description?: React.ReactNode;
  /** One row at the bottom, e.g. `<SheetFootActions>`. */
  foot?: React.ReactNode;
  side?: "bottom" | "top" | "left" | "right";
  align?: "start" | "center" | "end";
  closeLabel?: string;
  initialFocus?: React.RefObject<HTMLElement | null>;
  className?: string;
  children?: React.ReactNode;
}

/**
 * Anchored popover card (kit `.popover`, README 8.10): white, radius 22,
 * hairline edge, shadow-e4. Traps focus, closes on Escape and outside press,
 * returns focus to the anchor.
 */
export function Popover({
  open,
  onOpenChange,
  anchor,
  title,
  eyebrow,
  description,
  foot,
  side = "bottom",
  align = "start",
  closeLabel = "Close",
  initialFocus,
  className,
  children,
}: PopoverProps) {
  return (
    <PopoverPrimitive.Root
      open={open}
      modal="trap-focus"
      onOpenChange={(next, details) => {
        // A press on the anchor is the anchor's own toggle; closing here as
        // well would make that click reopen the popover.
        const target = details.event?.target;
        if (!next && target instanceof Node && anchor.current?.contains(target)) return;
        onOpenChange(next);
      }}
    >
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Positioner
          anchor={anchor}
          side={side}
          align={align}
          sideOffset={8}
          collisionPadding={16}
          className="z-50"
        >
          <PopoverPrimitive.Popup
            data-slot="popover-content"
            initialFocus={initialFocus}
            finalFocus={anchor}
            className={cn(
              "fw-anim-pop flex max-h-[min(70dvh,560px)] w-[min(380px,calc(100vw-32px))] flex-col overflow-hidden rounded-popover border border-hairline bg-surface text-ink shadow-e4 outline-none [--fw-pop-origin:top_left]",
              className,
            )}
          >
            <div className="flex items-start gap-3 px-4 pt-4">
              <div className="min-w-0 flex-1">
                {eyebrow && <p className="type-eyebrow text-primary-700">{eyebrow}</p>}
                <PopoverPrimitive.Title className={cn("type-card-title text-[20px] text-ink", eyebrow && "mt-1")}>
                  {title}
                </PopoverPrimitive.Title>
                {description && (
                  <PopoverPrimitive.Description className="mt-1 text-sm leading-normal text-ink-muted">
                    {description}
                  </PopoverPrimitive.Description>
                )}
              </div>
              <PopoverPrimitive.Close
                aria-label={closeLabel}
                className="fw-press relative flex size-9 shrink-0 items-center justify-center rounded-full bg-surface text-ink ring-1 ring-inset ring-hairline-strong after:absolute after:-inset-1 after:content-[''] hover:bg-primary-50"
              >
                <XIcon aria-hidden="true" className="size-[18px]" strokeWidth={2} />
              </PopoverPrimitive.Close>
            </div>
            {children && <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3 pb-4">{children}</div>}
            {foot && <div className="flex items-center gap-2.5 border-t border-hairline-soft px-4 py-3">{foot}</div>}
          </PopoverPrimitive.Popup>
        </PopoverPrimitive.Positioner>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
