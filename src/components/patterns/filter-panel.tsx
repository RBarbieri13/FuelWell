"use client";

import { useId } from "react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import type { Facet } from "./facet-bar";

export interface FilterPanelProps {
  /** The same facet list FacetBar takes. Each facet's `panelContent ?? content` renders as a section. */
  facets: readonly Facet[];
  search?: {
    value: string;
    onChange: (value: string) => void;
    placeholder: string;
    label?: string;
  };
  /** Shows "Clear all" in the header when any facet is active. */
  onClearAll?: () => void;
  /** Heading of the panel, default "Filters". Visually an eyebrow. */
  title?: string;
  /** Rows after the facets, e.g. a "Fits what's left" `Toggle` row. */
  footer?: React.ReactNode;
  /** Sticks under a page header while the results scroll. Default true. */
  sticky?: boolean;
  className?: string;
}

function facetActive(facet: Facet) {
  return (facet.count ?? 0) > 0 || Boolean(facet.valueLabel);
}

/**
 * Desktop side filter column (RCP-04 rail, MOV-07 frail). Takes FacetBar's
 * facet config, so one definition drives the phone sheet and this panel.
 * Everything applies live; there is no Apply.
 */
export function FilterPanel({
  facets,
  search,
  onClearAll,
  title = "Filters",
  footer,
  sticky = true,
  className,
}: FilterPanelProps) {
  const headingId = useId();
  const anyActive = facets.some(facetActive);
  return (
    <aside
      aria-labelledby={headingId}
      className={cn(
        "flex min-w-0 flex-col gap-5 rounded-card border border-hairline bg-surface p-4 shadow-e2 [&>*]:shrink-0",
        sticky && "md:sticky md:top-6 md:max-h-[calc(100dvh-48px)] md:overflow-y-auto md:overscroll-contain",
        className,
      )}
    >
      <div className="flex min-h-9 items-center justify-between gap-3">
        <h2 id={headingId} className="type-eyebrow text-ink-muted">
          {title}
        </h2>
        {onClearAll && anyActive && (
          <button
            type="button"
            onClick={onClearAll}
            className="fw-press relative inline-flex h-8 items-center gap-1 rounded-full px-2 text-[13px] font-bold text-primary-700 after:absolute after:inset-x-0 after:-inset-y-1.5 after:content-[''] hover:bg-primary-50"
          >
            <X aria-hidden="true" className="size-3.5" strokeWidth={2.4} />
            Clear all
          </button>
        )}
      </div>

      {search && (
        <label className="flex h-11 min-w-0 items-center gap-2.5 rounded-full border border-hairline-strong bg-surface px-4 text-ink focus-within:border-primary-500 focus-within:ring-2 focus-within:ring-primary-500">
          <Search aria-hidden="true" className="size-4 shrink-0 text-ink-muted" strokeWidth={2} />
          <input
            type="search"
            value={search.value}
            onChange={(event) => search.onChange(event.target.value)}
            placeholder={search.placeholder}
            aria-label={search.label ?? search.placeholder}
            className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-ink-subtle focus-visible:outline-none! [&::-webkit-search-cancel-button]:hidden"
          />
        </label>
      )}

      {facets.map((facet) => {
        const active = facetActive(facet);
        const meta = facet.valueLabel ?? (active ? `${facet.count} selected` : undefined);
        return (
          <section key={facet.id} aria-label={facet.label} className="flex min-w-0 flex-col gap-2">
            <div className="flex min-w-0 items-baseline justify-between gap-3">
              <h3 className="font-sans text-xs font-bold text-ink-muted">{facet.label}</h3>
              {meta && (
                <span className="flex min-w-0 items-center gap-2">
                  <span className="type-meta truncate text-ink">{meta}</span>
                  {facet.onClear && (
                    <button
                      type="button"
                      onClick={facet.onClear}
                      aria-label={`Clear ${facet.label}`}
                      className="relative flex size-6 shrink-0 items-center justify-center rounded-full text-ink-muted after:absolute after:-inset-2.5 after:content-[''] hover:bg-page hover:text-ink"
                    >
                      <X aria-hidden="true" className="size-3.5" strokeWidth={2.4} />
                    </button>
                  )}
                </span>
              )}
            </div>
            {facet.panelContent ?? facet.content}
          </section>
        );
      })}

      {footer && <div className="flex flex-col gap-2 border-t border-hairline-soft pt-4">{footer}</div>}
    </aside>
  );
}
