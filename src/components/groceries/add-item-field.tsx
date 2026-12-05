"use client";

import { useId, useState, type FormEvent } from "react";
import { History, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import type { AddSuggestion, PastSuggestion, PlannedSuggestion } from "@/lib/grocery-logic";

function Highlight({ name, query }: { name: string; query: string }) {
  const typed = query.trim().toLocaleLowerCase();
  const at = name.toLocaleLowerCase().indexOf(typed);
  if (!typed || at < 0) return <>{name}</>;
  return (
    <>
      {name.slice(0, at)}
      <b className="font-bold text-ink">{name.slice(at, at + typed.length)}</b>
      {name.slice(at + typed.length)}
    </>
  );
}

/**
 * The add field with matches as you type (PLN-08): what the planned recipes
 * still need, with their amounts, then what was bought before, and one-tap
 * recent adds under the field.
 */
export function AddItemField({
  suggest,
  recent,
  onAdd,
}: {
  suggest: (query: string) => { planned: PlannedSuggestion[]; past: PastSuggestion[] };
  recent: string[];
  onAdd: (entry: { name: string; amount: string; pick?: AddSuggestion }) => void;
}) {
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [focused, setFocused] = useState(false);
  const listId = useId();
  const matches = name.trim().length >= 2 ? suggest(name) : { planned: [], past: [] };
  const showMatches = focused && matches.planned.length + matches.past.length > 0;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) return;
    onAdd({ name, amount });
    setName("");
    setAmount("");
  }

  function pick(entry: AddSuggestion) {
    onAdd({ name: entry.name, amount: entry.amount, pick: entry });
    setName("");
    setAmount("");
  }

  return (
    <div
      className="relative min-w-0"
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
      }}
    >
      {/* The pill's focus-within ring marks focus; the global outline would draw boxes inside it. */}
      <form
        onSubmit={submit}
        className="flex min-w-0 items-center rounded-full bg-surface p-[5px] ring-1 ring-inset ring-hairline-strong focus-within:ring-2 focus-within:ring-primary-500"
      >
        <label htmlFor="item-name" className="sr-only">
          Item
        </label>
        <input
          id="item-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") setFocused(false);
          }}
          placeholder="Add an item"
          autoComplete="off"
          aria-controls={showMatches ? listId : undefined}
          className="h-[42px] min-w-0 flex-1 rounded-full bg-transparent px-3 text-base text-ink outline-none placeholder:text-ink-subtle focus-visible:outline-none!"
        />
        <label htmlFor="item-amount" className="sr-only">
          Amount
        </label>
        <input
          id="item-amount"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          placeholder="1 pack"
          autoComplete="off"
          className="mr-[5px] h-[38px] w-[4.75rem] shrink-0 rounded-full bg-page px-3 text-center text-[15px] font-semibold text-ink outline-none placeholder:font-semibold placeholder:text-ink-muted focus:bg-mint-block focus-visible:outline-none! sm:w-24"
        />
        <Button
          type="submit"
          size="sm"
          className="relative h-[42px] min-h-0 shrink-0 px-4 after:absolute after:inset-x-0 after:-inset-y-[3px] after:content-['']"
          disabled={name.trim().length === 0}
          aria-label="Add item"
        >
          <Plus aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.4} />
          <span className="max-[359px]:sr-only">Add</span>
        </Button>
      </form>

      {showMatches && (
        <div
          id={listId}
          className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-card border border-hairline bg-surface py-2 shadow-e4"
        >
          {matches.planned.length > 0 && (
            <div role="group" aria-label="From your planned recipes">
              <p className="px-4 pt-1 pb-1 text-[13px] font-semibold text-ink-muted">From your planned recipes</p>
              {matches.planned.map((entry) => (
                <SuggestionRow key={`p-${entry.name}`} entry={entry} query={name} onPick={pick} />
              ))}
            </div>
          )}
          {matches.past.length > 0 && (
            <div role="group" aria-label="Bought before" className={cn(matches.planned.length > 0 && "mt-1 border-t border-hairline-soft pt-1")}>
              <p className="px-4 pt-1 pb-1 text-[13px] font-semibold text-ink-muted">Bought before</p>
              {matches.past.map((entry) => (
                <SuggestionRow key={`h-${entry.name}`} entry={entry} query={name} onPick={pick} />
              ))}
            </div>
          )}
        </div>
      )}

      {recent.length > 0 && (
        <div className="mt-3 min-w-0">
          <p className="text-[13px] text-ink-muted">Recent adds</p>
          <div className="mt-1.5 flex min-w-0 flex-wrap gap-2">
            {recent.map((entry) => (
              <button
                key={entry}
                type="button"
                onClick={() => onAdd({ name: entry, amount: "" })}
                aria-label={`Add ${entry}`}
                className="fw-press inline-flex h-10 max-w-full items-center gap-1.5 rounded-full bg-surface px-3.5 text-[13px] font-bold text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50"
              >
                <Plus aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={2.4} />
                <span className="truncate">{entry}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function SuggestionRow({ entry, query, onPick }: { entry: AddSuggestion; query: string; onPick: (entry: AddSuggestion) => void }) {
  const detail =
    entry.kind === "planned"
      ? `${entry.source} · ${entry.amount}`
      : `On ${entry.lists} past ${entry.lists === 1 ? "list" : "lists"}`;
  return (
    <button
      type="button"
      onClick={() => onPick(entry)}
      aria-label={`Add ${entry.name}, ${entry.amount}`}
      className="flex min-h-14 w-full min-w-0 items-center gap-3 px-4 py-2 text-left hover:bg-page focus-visible:bg-page"
    >
      {entry.kind === "planned" ? (
        <Plus aria-hidden="true" className="size-4 shrink-0 text-ink-muted" strokeWidth={2.2} />
      ) : (
        <History aria-hidden="true" className="size-4 shrink-0 text-ink-muted" strokeWidth={2.2} />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] text-ink">
          <Highlight name={entry.name} query={query} />
        </span>
        <span className="block truncate text-[13px] text-ink-muted">{detail}</span>
      </span>
      <span className="shrink-0 rounded-full px-2.5 py-1 text-xs font-bold text-ink ring-1 ring-inset ring-hairline">{entry.category}</span>
    </button>
  );
}
