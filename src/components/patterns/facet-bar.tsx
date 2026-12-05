"use client";

import { useRef, useState } from "react";
import { ArrowUpDown, Check, ChevronDown, Search, X } from "lucide-react";
import { SheetFootActions } from "@/components/ui/sheet";
import { cn } from "@/lib/utils/cn";
import { ResponsiveSheet } from "./responsive-sheet";

export interface Facet {
  id: string;
  /** Pill text at rest, e.g. "Focus". Also the sheet title unless `title` is set. */
  label: string;
  /** How many values are chosen. Above 0 the pill turns dark and shows the count. */
  count?: number;
  /** Shown instead of the label and count while active, e.g. "Dinner" or "Up to 30 min". */
  valueLabel?: string;
  title?: React.ReactNode;
  eyebrow?: React.ReactNode;
  /** The choices. They apply live as the user taps; there is no Apply. */
  content: React.ReactNode;
  /** Replaces `content` in the desktop `FilterPanel`, e.g. a body map above the chips. */
  panelContent?: React.ReactNode;
  /** Clears this facet; shows the sheet's "Clear" pill. */
  onClear?: () => void;
}

export interface FacetSort<T extends string = string> {
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  /** Sheet title, default "Sort". */
  title?: string;
}

export interface FacetBarProps<T extends string = string> {
  /** Omit to render the bar without a search field. */
  search?: {
    value: string;
    onChange: (value: string) => void;
    placeholder: string;
    /** Accessible name, default the placeholder. */
    label?: string;
  };
  facets: readonly Facet[];
  /** Element before the first facet, e.g. an "All filters" icon pill. */
  leading?: React.ReactNode;
  /** Element after the last facet, e.g. a "Hide checked" toggle pill. */
  trailing?: React.ReactNode;
  resultCount: number;
  /** Noun for the count, default "results": `{one: "workout", other: "workouts"}`. */
  resultNoun?: { one: string; other: string };
  /** Words after the count on the result line only, e.g. "for Breakfast Wrap"; the sheet's Show button leaves them out. */
  resultSuffix?: React.ReactNode;
  sort?: FacetSort<T>;
  /** Shows the "Clear" pill when any facet is active. */
  onClearAll?: () => void;
  /** Where the Clear pill sits: beside the count (MOV-01) or at the end of the facet row. */
  clearPlacement?: "results" | "facets";
  /** Lets the facet row run to the screen edge on phones (cancels a 16px gutter). */
  bleed?: boolean;
  /** Wraps the facet row onto a second line when it does not fit, instead of scrolling, so no pill is cut at the edge. */
  wrap?: boolean;
  className?: string;
}

const pill =
  "fw-press relative inline-flex h-10 shrink-0 select-none items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[13px] font-bold leading-none transition-colors after:absolute after:inset-x-0 after:-inset-y-0.5 after:content-['']";
const pillOff = "bg-surface text-ink ring-1 ring-inset ring-hairline-strong hover:bg-primary-50";
const pillOn = "bg-primary-950 text-white hover:bg-primary-900";

/** The facet pill look, for toggle pills placed in `leading` or `trailing`. */
export function facetPillClass(active: boolean) {
  return cn(pill, active ? pillOn : pillOff);
}

const plural = (n: number, noun: { one: string; other: string }) => (n === 1 ? noun.one : noun.other);

/**
 * Search, one row of facet pills, and a result line with the count and sort
 * (BRIEF shared pattern 1, kit `.facetbar .facet .resultbar`). Each pill
 * opens its choices in a bottom sheet on phones and an anchored popover from
 * `md` up.
 */
export function FacetBar<T extends string = string>({
  search,
  facets,
  leading,
  trailing,
  resultCount,
  resultNoun = { one: "result", other: "results" },
  resultSuffix,
  sort,
  onClearAll,
  clearPlacement = "results",
  bleed = false,
  wrap = false,
  className,
}: FacetBarProps<T>) {
  const [openId, setOpenId] = useState<string | null>(null);
  const anchors = useRef(new Map<string, HTMLButtonElement | null>());
  const openAnchor = useRef<HTMLElement | null>(null);
  const anyActive = facets.some((facet) => (facet.count ?? 0) > 0 || Boolean(facet.valueLabel));
  const showClear = Boolean(onClearAll) && anyActive;
  const open = facets.find((facet) => facet.id === openId);
  const noun = plural(resultCount, resultNoun);
  const doneLabel = `Show ${resultCount.toLocaleString()} ${noun}`;

  const toggle = (id: string) => {
    openAnchor.current = anchors.current.get(id) ?? null;
    setOpenId((current) => (current === id ? null : id));
  };

  const clearPill = showClear && (
    <button type="button" onClick={onClearAll} className={cn(pill, pillOff, "h-9 px-3 text-primary-800")}>
      <X aria-hidden="true" className="size-3.5" strokeWidth={2.4} />
      Clear
    </button>
  );

  return (
    <div className={cn("flex min-w-0 flex-col gap-3", className)}>
      {search && (
        <label className="flex h-12 min-w-0 items-center gap-2.5 rounded-full border border-hairline-strong bg-surface px-4 text-ink focus-within:border-primary-500 focus-within:ring-2 focus-within:ring-primary-500">
          <Search aria-hidden="true" className="size-[17px] shrink-0 text-ink-muted" strokeWidth={2} />
          <input
            type="search"
            value={search.value}
            onChange={(event) => search.onChange(event.target.value)}
            placeholder={search.placeholder}
            aria-label={search.label ?? search.placeholder}
            className="h-full min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-subtle focus-visible:outline-none! [&::-webkit-search-cancel-button]:hidden"
          />
          {search.value && (
            <button
              type="button"
              onClick={() => search.onChange("")}
              aria-label="Clear search"
              className="relative -mr-2 flex size-8 shrink-0 items-center justify-center rounded-full text-ink-muted after:absolute after:-inset-1.5 after:content-[''] hover:bg-page"
            >
              <X aria-hidden="true" className="size-4" strokeWidth={2.2} />
            </button>
          )}
        </label>
      )}

      {(facets.length > 0 || leading || trailing) && (
        <div
          role="group"
          aria-label="Filters"
          onFocus={(event) => {
            if (!wrap) event.target.scrollIntoView({ block: "nearest", inline: "nearest" });
          }}
          className={cn(
            "flex min-w-0 gap-2 py-0.5",
            wrap ? "flex-wrap" : "overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
            bleed && !wrap && "-mx-4 scroll-px-4 px-4 md:mx-0 md:px-0",
          )}
        >
          {leading}
          {facets.map((facet) => {
            const count = facet.count ?? 0;
            const active = count > 0 || Boolean(facet.valueLabel);
            return (
              <button
                key={facet.id}
                ref={(node) => {
                  anchors.current.set(facet.id, node);
                }}
                type="button"
                aria-haspopup="dialog"
                aria-expanded={openId === facet.id}
                aria-label={active ? `${facet.label}: ${facet.valueLabel ?? `${count} selected`}` : facet.label}
                onClick={() => toggle(facet.id)}
                className={cn(pill, active ? pillOn : pillOff)}
              >
                <span>{active && facet.valueLabel ? facet.valueLabel : facet.label}</span>
                {active && !facet.valueLabel ? (
                  <span
                    aria-hidden="true"
                    className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-surface px-[5px] text-[11px] font-bold text-primary-950"
                  >
                    {count}
                  </span>
                ) : (
                  !active && <ChevronDown aria-hidden="true" className="size-3.5 text-ink-muted" strokeWidth={2.4} />
                )}
              </button>
            );
          })}
          {trailing}
          {clearPlacement === "facets" && clearPill}
        </div>
      )}

      <div className="flex min-h-9 min-w-0 items-center justify-between gap-3 text-[13px] text-ink-muted">
        <div className="flex min-w-0 items-center gap-2.5">
          <p aria-live="polite" aria-atomic="true" className={cn("min-w-0", resultSuffix ? "break-words" : "truncate")}>
            <b className="font-bold text-ink">{resultCount.toLocaleString()}</b> {noun}
            {resultSuffix}
          </p>
          {clearPlacement === "results" && clearPill}
        </div>
        {sort && <SortControl sort={sort} />}
      </div>

      {open && (
        <ResponsiveSheet
          open
          onOpenChange={(next) => {
            if (!next) setOpenId(null);
          }}
          anchor={openAnchor}
          title={open.title ?? open.label}
          eyebrow={open.eyebrow}
          foot={
            <SheetFootActions
              onClear={open.onClear}
              clearDisabled={!((open.count ?? 0) > 0 || open.valueLabel)}
              onDone={() => setOpenId(null)}
              doneLabel={doneLabel}
            />
          }
        >
          {open.content}
        </ResponsiveSheet>
      )}
    </div>
  );
}

export function SortControl<T extends string>({ sort }: { sort: FacetSort<T> }) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  const current = sort.options.find((option) => option.value === sort.value);
  return (
    <>
      <button
        ref={anchor}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Sort: ${current?.label ?? ""}`}
        onClick={() => setOpen((value) => !value)}
        className="relative inline-flex h-9 shrink-0 items-center gap-1 rounded-full px-1 text-[13px] font-bold text-primary-700 after:absolute after:-inset-y-1 after:inset-x-0 after:content-[''] hover:text-primary-800"
      >
        {current?.label}
        <ArrowUpDown aria-hidden="true" className="size-3.5" strokeWidth={2.4} />
      </button>
      {open && (
        <ResponsiveSheet open onOpenChange={setOpen} anchor={anchor} align="end" title={sort.title ?? "Sort"}>
          <div role="radiogroup" aria-label={sort.title ?? "Sort"} className="flex flex-col">
            {sort.options.map((option) => {
              const on = option.value === sort.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => {
                    sort.onChange(option.value);
                    setOpen(false);
                  }}
                  className={cn(
                    "flex min-h-11 items-center justify-between gap-3 rounded-inner px-3 text-left text-sm font-semibold text-ink hover:bg-page",
                    on && "bg-mint-block hover:bg-mint-block",
                  )}
                >
                  {option.label}
                  {on && <Check aria-hidden="true" className="size-4 text-primary-700" strokeWidth={2.6} />}
                </button>
              );
            })}
          </div>
        </ResponsiveSheet>
      )}
    </>
  );
}

export interface FacetChoice<V extends string = string> {
  value: V;
  label: string;
  /** Result count if this choice were picked; 0 dims the chip. */
  count?: number;
}

interface FacetChoicesProps<V extends string> {
  choices: readonly FacetChoice<V>[];
  selected: readonly V[];
  onChange: (selected: V[]) => void;
  /** "single" behaves as a radio group, "multi" as toggles. */
  mode?: "single" | "multi";
  /** Accessible name, e.g. "Meal". */
  label: string;
  /** Disables unpicked choices whose count is 0, so a tap cannot lead to an empty list. */
  disableEmpty?: boolean;
  className?: string;
}

/**
 * Choice chips with counts for a facet's sheet, popover or desktop side
 * panel. Changes apply on tap.
 */
export function FacetChoices<V extends string>({
  choices,
  selected,
  onChange,
  mode = "multi",
  label,
  disableEmpty = false,
  className,
}: FacetChoicesProps<V>) {
  return (
    <div role="group" aria-label={label} className={cn("flex flex-wrap gap-2", className)}>
      {choices.map((choice) => {
        const on = selected.includes(choice.value);
        const empty = choice.count === 0 && !on;
        return (
          <button
            key={choice.value}
            type="button"
            aria-pressed={on}
            disabled={disableEmpty && empty}
            onClick={() => {
              if (mode === "single") onChange(on ? [] : [choice.value]);
              else onChange(on ? selected.filter((v) => v !== choice.value) : [...selected, choice.value]);
            }}
            className={cn(
              pill,
              "gap-2",
              on ? "bg-primary-700 text-white hover:bg-primary-800" : "bg-surface text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50",
              empty && "text-ink-subtle",
              disableEmpty && empty && "cursor-not-allowed bg-page ring-hairline hover:bg-page",
            )}
          >
            {choice.label}
            {choice.count !== undefined && (
              <span className={cn("font-semibold", on ? "text-white/75" : "text-ink-subtle")}>{choice.count.toLocaleString()}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
