"use client";

import { useId, type ReactNode } from "react";
import { ChevronDown, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export function DailyReviewSection({
  testId,
  icon: Icon,
  eyebrow,
  title,
  description,
  expanded,
  onToggle,
  collapsedText,
  children,
}: {
  testId?: string;
  icon: LucideIcon;
  eyebrow: string;
  title: string;
  description: string;
  expanded: boolean;
  onToggle: () => void;
  collapsedText: string;
  children: ReactNode;
}) {
  const contentId = useId();
  return (
    // Tinted tray at e1; the header plate above it carries the only lift
    // (fw-lift-edge = inset highlight + e2) so the region reads as one depth
    // step rather than two stacked drop shadows.
    <section
      data-testid={testId}
      className="rounded-[2rem] border border-primary-200/90 bg-primary-50/35 p-3 shadow-e1 md:p-4"
    >
      <div className="fw-lift-edge rounded-[1.5rem] border border-white/85 bg-surface/72 px-4 py-3.5 md:px-5">
        {/* The whole header is the disclosure control: it sits at the top of
            the region it collapses, and the chevron points down toward that
            region (rotated while it's open). */}
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-controls={contentId}
          className="group relative block w-full rounded-[1rem] pr-12 text-left transition-colors duration-200 ease-out-soft hover:bg-primary-50/50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary-600 focus-visible:ring-offset-2 sm:flex sm:items-start sm:justify-between sm:gap-3 sm:pr-0"
        >
          <span className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 sm:items-start sm:gap-x-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[0.9rem] bg-primary-50 text-primary-700 ring-1 ring-inset ring-primary-100 sm:row-span-3 sm:mt-1 sm:h-10 sm:w-10">
              <Icon className="h-5 w-5" strokeWidth={2} />
            </span>
            <span className="min-w-0 text-[0.6875rem] font-black uppercase tracking-[0.14em] text-primary-700">
              {eyebrow}
            </span>
            <span className="col-span-2 mt-2 block font-heading text-xl font-black tracking-tight text-ink sm:col-span-1 sm:col-start-2 sm:mt-0.5 md:text-3xl">
              {title}
            </span>
            <span className="col-span-2 mt-1 block max-w-3xl text-sm font-semibold leading-6 text-ink-muted sm:col-span-1 sm:col-start-2 md:text-base">
              {description}
            </span>
          </span>
          <span className="absolute right-0 top-0 inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-surface px-3 py-2.5 text-sm font-black text-primary-700 shadow-e1 ring-1 ring-inset ring-primary-100 transition-colors duration-200 ease-out-soft group-hover:bg-primary-50 sm:static sm:mt-1 sm:px-4">
            <ChevronDown
              className={cn(
                "h-4 w-4 transition-transform duration-200 ease-out-soft",
                expanded && "rotate-180"
              )}
              strokeWidth={2.25}
            />
            {/* Fixed label box: the pill is right-aligned, so a label whose
                glyph width is fractional (it differs per platform) would park
                the chevron on a half pixel and change the pill's width
                between the two states. */}
            <span className="hidden sm:inline sm:w-14">{expanded ? "Collapse" : "Expand"}</span>
          </span>
        </button>
      </div>

      {expanded ? (
        <div id={contentId} className="mt-3 md:mt-4">{children}</div>
      ) : (
        <div className="mt-4 rounded-[1.2rem] bg-surface/78 px-4 py-3 text-sm font-bold leading-6 text-ink-muted ring-1 ring-inset ring-primary-100">
          {collapsedText}
        </div>
      )}
    </section>
  );
}
