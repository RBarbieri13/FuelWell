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
    <section data-testid={testId} className="min-w-0 space-y-3">
      <div className="divide-y divide-hairline-soft overflow-hidden rounded-card border border-hairline bg-surface shadow-e2">
        {/* The whole row is the disclosure control; the chevron stays the
            last glyph in it (the theme-ownership snapshot reads that svg). */}
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-controls={contentId}
          className="flex min-h-11 w-full min-w-0 items-start gap-3 px-4 py-3.5 text-left transition-colors duration-200 ease-out-soft hover:bg-page md:px-[18px]"
        >
          <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary-700" strokeWidth={2} />
          <span className="min-w-0 flex-1">
            <span className="type-eyebrow block text-primary-700">{eyebrow}</span>
            <span className="mt-1.5 block type-card-title text-ink md:text-[21px]">{title}</span>
            <span className="mt-1 block max-w-3xl text-sm leading-normal text-ink-muted">
              {description}
            </span>
          </span>
          <span className="mt-0.5 inline-flex shrink-0 items-center gap-1.5 text-[13px] font-bold text-primary-700">
            {/* Fixed label box so the chevron does not shift between states. */}
            <span className="hidden sm:inline sm:w-14 sm:text-right">
              {expanded ? "Collapse" : "Expand"}
            </span>
            <ChevronDown
              className={cn(
                "size-5 transition-transform duration-200 ease-out-soft",
                expanded && "rotate-180"
              )}
              strokeWidth={2}
            />
          </span>
        </button>
        {!expanded && (
          <p className="px-4 py-3 text-xs leading-normal text-ink-muted md:px-[18px]">
            {collapsedText}
          </p>
        )}
      </div>

      {expanded && <div id={contentId}>{children}</div>}
    </section>
  );
}
