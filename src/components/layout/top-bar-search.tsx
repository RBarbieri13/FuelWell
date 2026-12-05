"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { Search } from "lucide-react";
import type { SearchGroup, SearchResult } from "@/lib/global-search";
import { cn } from "@/lib/utils/cn";

type SearchModule = typeof import("@/lib/global-search");

const groupOrder: SearchGroup[] = ["Pages", "Foods", "Recipes", "Workouts"];

/**
 * Desktop top bar search (SHL-11) over app pages and the existing food,
 * recipe and workout searches. The libraries load on first focus, so the
 * shell bundle does not carry them.
 */
export function TopBarSearch() {
  const router = useRouter();
  const listId = useId();
  const optionPrefix = useId();
  const [searchModule, setSearchModule] = useState<SearchModule | null>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const loading = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function load() {
    if (loading.current) return;
    loading.current = true;
    void import("@/lib/global-search").then(setSearchModule, () => {
      loading.current = false;
    });
  }

  const trimmed = query.trim();
  const minChars = searchModule?.SEARCH_MIN_CHARS ?? 2;
  const results: SearchResult[] = searchModule ? searchModule.searchEverything(query) : [];
  const showList = open && trimmed.length >= minChars;
  const activeIndex = Math.min(active, Math.max(results.length - 1, 0));

  function go(result: SearchResult | undefined) {
    if (!result) return;
    setOpen(false);
    setQuery("");
    inputRef.current?.blur();
    router.push(result.href);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!results.length) return;
      event.preventDefault();
      setOpen(true);
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((activeIndex + step + results.length) % results.length);
    } else if (event.key === "Enter") {
      if (!showList) return;
      event.preventDefault();
      go(results[activeIndex]);
    } else if (event.key === "Escape") {
      if (showList) setOpen(false);
      else setQuery("");
    }
  }

  return (
    <div
      className="fw-app-nav relative min-w-44 flex-1 lg:w-75 lg:flex-initial"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <label className="flex h-11 items-center gap-2.5 rounded-full bg-surface px-4 ring-1 ring-inset ring-hairline-strong focus-within:ring-2 focus-within:ring-primary-600">
        <Search aria-hidden="true" className="size-[17px] shrink-0 text-ink-faint" strokeWidth={2} />
        <span className="sr-only">Search FuelWell</span>
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            showList && results.length ? `${optionPrefix}-${activeIndex}` : undefined
          }
          autoComplete="off"
          spellCheck={false}
          placeholder="Search foods, recipes, workouts"
          value={query}
          onFocus={() => {
            load();
            setOpen(true);
          }}
          onChange={(event) => {
            load();
            setQuery(event.target.value);
            setActive(0);
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
          className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none focus-visible:outline-none placeholder:text-ink-muted [&::-webkit-search-cancel-button]:hidden"
        />
      </label>
      {showList && (
        <div
          id={listId}
          role="listbox"
          aria-label="Search results"
          className="fw-anim-pop absolute left-0 top-[calc(100%+0.5rem)] z-50 max-h-[min(28rem,calc(100dvh-6rem))] w-[max(100%,22rem)] overflow-y-auto rounded-popover border border-hairline bg-surface p-2 shadow-e4 [--fw-pop-origin:top_left]"
        >
          {!searchModule ? (
            <p className="px-3 py-2.5 text-sm text-ink-muted">Loading search…</p>
          ) : results.length === 0 ? (
            <p className="px-3 py-2.5 text-sm text-ink-muted">
              Nothing matches “{trimmed}”. Search covers pages, foods, recipes and workouts.
            </p>
          ) : (
            groupOrder.map((group) => {
              const rows = results
                .map((result, index) => ({ result, index }))
                .filter(({ result }) => result.group === group);
              if (!rows.length) return null;
              return (
                <div key={group} role="group" aria-label={group}>
                  <p aria-hidden="true" className="type-eyebrow px-3 pb-1 pt-2 text-ink-muted">
                    {group}
                  </p>
                  {rows.map(({ result, index }) => (
                    <div
                      key={result.id}
                      id={`${optionPrefix}-${index}`}
                      role="option"
                      aria-selected={index === activeIndex}
                      onMouseDown={(event) => event.preventDefault()}
                      onMouseEnter={() => setActive(index)}
                      onClick={() => go(result)}
                      className={cn(
                        "flex min-h-11 cursor-pointer items-center gap-3 rounded-inner px-3 text-sm",
                        index === activeIndex ? "bg-primary-50" : "hover:bg-primary-50"
                      )}
                    >
                      <span className="min-w-0 flex-1 truncate font-semibold text-ink">{result.label}</span>
                      {result.detail && (
                        <span className="shrink-0 truncate text-xs text-ink-muted">{result.detail}</span>
                      )}
                    </div>
                  ))}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
