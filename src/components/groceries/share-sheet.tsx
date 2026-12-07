"use client";

import { useState } from "react";
import { Copy, Share } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { shareText, tripCounts } from "@/lib/grocery-logic";
import type { RichGroceryItem } from "@/lib/use-grocery-list";
import { useUnits } from "@/components/settings/use-units";
import { groceryAmountIn } from "./grocery-amount";

const PREVIEW_LINES = 7;

/** The list as text by section, copied or handed to the system share sheet (PLN-13). */
export function ShareSheet({ items, onClose }: { items: RichGroceryItem[]; onClose: () => void }) {
  const [mode, setMode] = useState<"left" | "all">("left");
  const [note, setNote] = useState<string | null>(null);
  const { units } = useUnits();
  const text = shareText(items.map((item) => ({ ...item, amount: groceryAmountIn(item.amount, units) })), mode);
  const lines = text ? text.split("\n").filter(Boolean) : [];
  const shown = lines.slice(0, PREVIEW_LINES);
  const sections = new Set(items.map((item) => item.category));
  const hiddenItems = lines.slice(PREVIEW_LINES).filter((line) => !sections.has(line as RichGroceryItem["category"])).length;
  const count = mode === "left" ? tripCounts(items).left : items.length;
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setNote("Copied. Paste it into any message.");
    } catch {
      setNote("This browser did not allow copying. Select the text and copy it instead.");
    }
  }

  async function share() {
    try {
      await navigator.share({ title: "Grocery list", text });
      onClose();
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      setNote("Sharing did not open. Copy the list instead.");
    }
  }

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      eyebrow="Share list"
      title={mode === "left" ? `${count} ${count === 1 ? "item" : "items"} left` : `Whole list · ${count} ${count === 1 ? "item" : "items"}`}
      closeLabel="Close Share list"
      foot={
        <>
          <Button variant="secondary" size="lg" className="min-w-0 flex-1" onClick={copy} disabled={!text}>
            <Copy aria-hidden="true" className="size-4" strokeWidth={2.2} />
            Copy
          </Button>
          {canShare && (
            <Button size="lg" className="min-w-0 flex-1" onClick={share} disabled={!text}>
              <Share aria-hidden="true" className="size-4" strokeWidth={2.2} />
              Share
            </Button>
          )}
        </>
      }
    >
      <div className="rounded-card border border-hairline bg-surface p-4 shadow-e1" aria-label="List text">
        {shown.length === 0 ? (
          <p className="text-sm text-ink-muted">Nothing left to buy.</p>
        ) : (
          <ul className="space-y-1">
            {shown.map((line, index) => (
              <li
                key={`${line}-${index}`}
                className={sections.has(line as RichGroceryItem["category"]) ? "pt-1 text-[15px] font-bold text-ink first:pt-0" : "text-[15px] text-ink-muted"}
              >
                {line}
              </li>
            ))}
            {hiddenItems > 0 && <li className="text-[15px] text-ink-muted">+ {hiddenItems} more</li>}
          </ul>
        )}
      </div>
      <SegmentedControl
        className="mt-4"
        label="What to share"
        value={mode}
        onValueChange={setMode}
        options={[
          { value: "left", label: "Items left" },
          { value: "all", label: "Whole list" },
        ]}
      />
      {note && (
        <p role="status" className="mt-3 text-sm font-semibold text-primary-800">
          {note}
        </p>
      )}
    </Sheet>
  );
}
