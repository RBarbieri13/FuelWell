"use client";

import { useEffect, useState } from "react";
import { SquarePen } from "lucide-react";
import { Ring } from "@/components/ui/ring";
import { Button } from "@/components/ui/button";
import { MacroMeter, MACRO_COLOR } from "@/components/coach/artifacts/card-family";
import type { MealRecord, MacroTotals } from "@/lib/fuelwell-data";
import { cn } from "@/lib/utils/cn";
import { SampleTag, isSampleMeal } from "@/components/patterns/sample-tag";
import { calendarDate, deviceTimeZone, formatMonthDay } from "@/lib/calendar-day";

const fmt = (n: number) => Math.round(n).toLocaleString();

export type TodayPaneData = {
  dayLabel: string | null;
  totals: MacroTotals;
  targets: MacroTotals | null;
  left: MacroTotals | null;
  meals: MealRecord[];
  next: string | null;
};

/** COA-03 right pane: what Coach sees about today, pinned while you talk. */
export function TodayPane({ data, onAsk, showNext }: { data: TodayPaneData; onAsk: (text: string) => void; showNext: boolean }) {
  const { totals, targets, left, meals } = data;
  return (
    <aside aria-labelledby="coach-today-title" className="space-y-3">
      <h2 id="coach-today-title" className="type-eyebrow text-primary-700">
        Today{data.dayLabel ? ` · ${data.dayLabel}` : ""}
      </h2>
      <div className="rounded-card border border-hairline bg-surface p-4 shadow-e2">
        {targets && left ? (
          <>
            <div className="flex items-center gap-4">
              <Ring value={totals.calories} target={targets.calories} label="Calories eaten today" className="size-24 md:size-24 shrink-0">
                <span className="type-figure text-[22px] leading-none text-ink">{fmt(Math.max(0, left.calories))}</span>
                <span className="text-[11px] font-semibold text-ink-muted">kcal left</span>
              </Ring>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink-muted">Eaten</p>
                <p className="mt-0.5">
                  <span className="type-figure text-[22px] text-ink">{fmt(totals.calories)}</span>{" "}
                  <span className="text-xs text-ink-muted">of {fmt(targets.calories)}</span>
                </p>
              </div>
            </div>
            <div className="mt-4 space-y-3">
              <MacroMeter label="Protein" value={totals.protein} target={targets.protein} color={MACRO_COLOR.protein} />
              <MacroMeter label="Carbs" value={totals.carbs} target={targets.carbs} color={MACRO_COLOR.carbs} />
              <MacroMeter label="Fat" value={totals.fat} target={targets.fat} color={MACRO_COLOR.fat} />
            </div>
          </>
        ) : (
          <div className="space-y-3" aria-hidden="true">
            <div className="h-24 animate-pulse rounded-inner bg-page motion-reduce:animate-none" />
            <div className="h-3 animate-pulse rounded-full bg-page motion-reduce:animate-none" />
          </div>
        )}
      </div>

      {meals.length > 0 ? (
        <ul className="divide-y divide-hairline-soft overflow-hidden rounded-card border border-hairline bg-surface shadow-e2">
          {meals.map((meal) => {
            const kcal = meal.items.reduce((sum, item) => sum + item.calories, 0);
            return (
              <li key={meal.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2">
                    <span className="type-eyebrow text-primary-700">{meal.mealType}</span>
                    {isSampleMeal(meal) && <SampleTag />}
                  </p>
                  <p className="mt-0.5 truncate text-sm font-bold text-ink">{meal.name}</p>
                </div>
                <span className="type-figure text-[19px] text-ink">{fmt(kcal)}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-card border border-hairline bg-surface px-4 py-3 text-sm text-ink-muted shadow-e2">
          Nothing logged yet today.
        </p>
      )}

      {showNext && data.next && (
        <div className="rounded-card border border-mint-line bg-mint-block p-4">
          <p className="type-eyebrow text-primary-700">Next</p>
          <p className="mt-1 type-statement text-[19px] leading-snug text-ink">{data.next}</p>
          <Button className="mt-3" size="sm" onClick={() => onAsk(data.next ?? "What should I do next?")}>
            Ask Coach
          </Button>
        </div>
      )}
    </aside>
  );
}

type PastChat = { id: string; startedAt: string; title: string; active: boolean };

function dayLabel(iso: string) {
  const date = new Date(iso);
  const today = new Date();
  const days = Math.round((new Date(today.toDateString()).getTime() - new Date(date.toDateString()).getTime()) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return formatMonthDay(calendarDate(date, deviceTimeZone()));
}

/**
 * COA-03 left pane: past chats. Signed-in chats come from the history list; a preview session
 * has only the chat on this device, so that is all it lists.
 */
export function HistoryPane({
  signedIn,
  currentTitle,
  openId,
  onOpen,
  onNewChat,
  listVersion = 0,
}: {
  signedIn: boolean;
  currentTitle: string;
  openId: string | null;
  onOpen: (id: string | null) => void;
  onNewChat: () => void;
  /** Bumped when a chat is archived, so the chat just left shows under past chats. */
  listVersion?: number;
}) {
  const [chats, setChats] = useState<PastChat[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    fetch("/api/coach/history?conversations=1")
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("list failed"))))
      .then((body: { conversations?: PastChat[] }) => {
        if (live) setChats(body.conversations ?? []);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [signedIn, listVersion]);

  const past = (chats ?? []).filter((chat) => !chat.active);
  return (
    <nav aria-label="Chats" className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 pb-3">
        <h2 className="text-[15px] font-bold text-ink">Chats</h2>
        <button
          type="button"
          onClick={onNewChat}
          aria-label="New chat"
          className="fw-press flex size-11 items-center justify-center rounded-full text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50"
        >
          <SquarePen className="size-4" strokeWidth={2.2} aria-hidden="true" />
        </button>
      </div>
      <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto">
        <li>
          <ChatRow label="Today" title={currentTitle || "Nothing asked yet"} current={openId === null} onClick={() => onOpen(null)} />
        </li>
        {past.map((chat) => (
          <li key={chat.id}>
            <ChatRow label={dayLabel(chat.startedAt)} title={chat.title} current={openId === chat.id} onClick={() => onOpen(chat.id)} />
          </li>
        ))}
      </ul>
      {!signedIn && <p className="type-meta pt-3 text-ink-muted">Past chats are kept when you are signed in.</p>}
      {failed && <p className="type-meta pt-3 text-ink-muted">Past chats could not load.</p>}
    </nav>
  );
}

function ChatRow({ label, title, current, onClick }: { label: string; title: string; current: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={current ? "true" : undefined}
      className={cn(
        "fw-press block w-full rounded-card px-3.5 py-2.5 text-left transition-colors",
        current ? "border border-hairline bg-surface shadow-e2" : "hover:bg-surface",
      )}
    >
      <span className="block text-xs font-semibold text-ink-muted">{label}</span>
      <span className="mt-0.5 line-clamp-2 text-sm font-bold text-ink">{title}</span>
    </button>
  );
}
