"use client";

import { useState } from "react";
import { ListPlus } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Check } from "@/components/ui/check";
import { GROCERY_SECTIONS, type PlanGroceries } from "@/lib/meal-plan-logic";

const COLLAPSED_ROWS = 3;

/**
 * What the plan adds to Groceries, grouped by store section, every row on by
 * default (PLN-03). One button adds the ticked rows.
 */
export function PlanGrocerySheet({
  plan,
  onOpenChange,
  onAdd,
}: {
  plan: PlanGroceries;
  onOpenChange: (open: boolean) => void;
  onAdd: (keys: string[]) => Promise<boolean>;
}) {
  const [off, setOff] = useState<Set<string>>(() => new Set());
  const [reviewAll, setReviewAll] = useState(false);
  const [saving, setSaving] = useState(false);
  const groups = GROCERY_SECTIONS.map((section) => ({
    section,
    rows: plan.additions.filter((item) => item.category === section),
  })).filter((group) => group.rows.length > 0);
  const total = plan.additions.length;
  const chosen = plan.additions.filter((item) => !off.has(item.key));
  const toggle = (key: string, on: boolean) =>
    setOff((current) => {
      const next = new Set(current);
      if (on) next.delete(key);
      else next.add(key);
      return next;
    });

  return (
    <Sheet
      open
      onOpenChange={onOpenChange}
      eyebrow={`From ${plan.mealCount} ${plan.mealCount === 1 ? "meal" : "meals"} still to cook from today`}
      title={total === 0 ? "Nothing new to add" : `Add ${total} ${total === 1 ? "item" : "items"} to Groceries`}
      description={
        total === 0
          ? "Everything the meals from today need is already on your list."
          : `Past days, logged meals${plan.alreadyOnList > 0 ? ` and ${plan.alreadyOnList} ${plan.alreadyOnList === 1 ? "item" : "items"} already on your list` : ""} are left out.`
      }
      closeLabel="Close Add to Groceries"
      foot={
        total === 0 ? (
          <Button variant="secondary" size="lg" className="flex-1" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        ) : (
          <>
            <Button variant="secondary" size="lg" className="min-w-0 flex-1 px-4" onClick={() => setReviewAll((value) => !value)} aria-expanded={reviewAll}>
              {reviewAll ? "Show less" : "Review all"}
            </Button>
            <Button
              size="lg"
              className="min-w-0 flex-[1.3] px-4"
              disabled={chosen.length === 0 || saving}
              loading={saving}
              onClick={async () => {
                setSaving(true);
                const ok = await onAdd(chosen.map((item) => item.key));
                setSaving(false);
                if (ok) onOpenChange(false);
              }}
            >
              <ListPlus aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.4} />
              <span className="truncate">
                Add {chosen.length} {chosen.length === 1 ? "item" : "items"}
              </span>
            </Button>
          </>
        )
      }
    >
      {total > 0 && (
        <div className="flex flex-col gap-3">
          <ul className="flex flex-wrap gap-1.5" aria-label="Store sections">
            {groups.map((group) => (
              <li
                key={group.section}
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-surface px-3 text-[13px] font-bold text-ink ring-1 ring-inset ring-hairline"
              >
                {group.section}
                <span className="font-semibold text-ink-muted">{group.rows.length}</span>
              </li>
            ))}
          </ul>
          <div className="overflow-hidden rounded-card border border-hairline bg-surface">
            {groups.map((group) => {
              const on = group.rows.filter((row) => !off.has(row.key)).length;
              const rows = reviewAll ? group.rows : group.rows.slice(0, COLLAPSED_ROWS);
              const hidden = group.rows.length - rows.length;
              return (
                <section key={group.section} aria-labelledby={`plan-grocery-${group.section}`}>
                  <header className="flex items-center justify-between border-b border-hairline-soft bg-page px-4 py-2.5">
                    <h3 id={`plan-grocery-${group.section}`} className="type-eyebrow text-primary-700">
                      {group.section}
                    </h3>
                    <span className="text-xs font-semibold text-ink-muted">
                      {on} of {group.rows.length}
                    </span>
                  </header>
                  <ul>
                    {rows.map((row) => {
                      const id = `plan-grocery-row-${row.key.replace(/\W+/g, "-")}`;
                      return (
                        <li key={row.key} className="flex min-h-[60px] items-center gap-3 border-b border-hairline-soft py-2 pr-3 pl-4 last:border-b-0">
                          <Check
                            checked={!off.has(row.key)}
                            onCheckedChange={(next) => toggle(row.key, next)}
                            aria-labelledby={id}
                          />
                          <div className="min-w-0 flex-1">
                            <p id={id} className="text-[15px] leading-snug font-semibold break-words text-ink">
                              {row.name}
                            </p>
                            <p className="mt-0.5 truncate text-xs text-ink-muted">{row.sources.join(", ")}</p>
                          </div>
                          <span className="max-w-[45%] shrink-0 truncate rounded-full bg-page px-3 py-1.5 text-[13px] font-bold text-ink">
                            {row.amount}
                          </span>
                        </li>
                      );
                    })}
                    {hidden > 0 && (
                      <li className="border-b border-hairline-soft px-4 py-2.5 text-xs font-semibold text-ink-muted last:border-b-0">
                        + {hidden} more in {group.section}
                      </li>
                    )}
                  </ul>
                </section>
              );
            })}
          </div>
        </div>
      )}
    </Sheet>
  );
}
