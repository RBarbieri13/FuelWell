"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type ComponentType } from "react";
import {
  BookOpen,
  ChevronRight,
  ClipboardList,
  Dumbbell,
  MessageSquare,
  Plus,
  ScanBarcode,
  ShoppingBasket,
  TrendingUp,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { todayIsoDate, type MealType } from "@/lib/fuelwell-data";
import { buildDailyGoalContext } from "@/lib/goal-context";
import { nextOpenMeal } from "@/lib/next-open-meal";
import { useDayLog } from "@/lib/use-day-log";
import { useGoalContextStore } from "@/lib/use-goal-context";
import { cn } from "@/lib/utils/cn";

type Action = {
  label: string;
  /** The phone sheet's shorter label, where the design draws one. */
  sheetLabel?: string;
  href: string;
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
  coral?: boolean;
};

// The meal itself leads (SHL-03). "Log single item" opened the same search
// page as "Log meal", so it became Scan a barcode (LOG-12); one-tap single
// items still live on that search page, which the lead tile opens.
const logActions: Action[] = [
  { label: "Scan a barcode", href: "/app/log?mode=scan", icon: ScanBarcode },
  { label: "Log workout", sheetLabel: "Workout", href: "/app/workouts", icon: Dumbbell },
];

// Groceries and Review left the phone tab bar for here (SHL-02).
const goToActions: Action[] = [
  { label: "Ask coach", href: "/app/coach", icon: MessageSquare, coral: true },
  { label: "Add groceries", href: "/app/grocery-list", icon: ShoppingBasket },
  { label: "Daily review", href: "/app/daily-review", icon: ClipboardList },
  { label: "Recipes", href: "/app/recipes", icon: BookOpen },
  { label: "Check progress", href: "/app/progress", icon: TrendingUp },
];

function mealLabel(meal: MealType) {
  return meal === "snack" ? "Log a snack" : `Log ${meal}`;
}

// Mounted only while the sheet or menu is open, so the shell does not load
// the day log on every page. Calories left come from the same goal context
// the Log page uses, and stay blank until the plan has loaded rather than
// showing the sample targets to a signed-in user.
function useLeadMeal() {
  const { meals, totals, targets } = useDayLog();
  const { goalPlan, integrationSummary, goalPlanLoaded } = useGoalContextStore();
  const [now] = useState(() => new Date());
  const meal = nextOpenMeal(
    meals.map((record) => record.mealType),
    now
  );
  const kcalLeft = goalPlanLoaded
    ? buildDailyGoalContext({
        date: todayIsoDate(),
        meals,
        totals,
        targets,
        goalPlan,
        integration: integrationSummary,
      }).remaining.calories
    : null;
  return { meal, kcalLeft, href: `/app/log?meal=${meal}` };
}

function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn("type-eyebrow text-ink-muted", className)}>{children}</p>;
}

function ActionIcon({ action, size }: { action: Action; size: "sheet" | "menu" }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-8 shrink-0 items-center justify-center bg-primary-50",
        size === "sheet" ? "rounded-full" : "rounded-[10px]",
        action.coral ? "text-accent-600" : "text-primary-700"
      )}
    >
      <action.icon className={size === "sheet" ? "size-[18px]" : "size-[17px]"} strokeWidth={2} />
    </span>
  );
}

/** Phone sheet body (SHL-03). */
function SheetGrid({ onNavigate }: { onNavigate: () => void }) {
  const lead = useLeadMeal();
  const tileClass =
    "fw-press flex min-h-14 min-w-0 items-center gap-2.5 rounded-inner border border-hairline bg-surface p-2.5 text-sm font-semibold leading-tight text-ink transition-colors hover:bg-primary-50";

  function tile(action: Action, wide: boolean) {
    return (
      <Link
        key={action.href}
        href={action.href}
        onNavigate={onNavigate}
        className={cn(tileClass, wide && "col-span-2")}
      >
        <ActionIcon action={action} size="sheet" />
        <span className="min-w-0">{action.sheetLabel ?? action.label}</span>
      </Link>
    );
  }

  return (
    <div>
      <Eyebrow>Log</Eyebrow>
      <Link
        href={lead.href}
        onNavigate={onNavigate}
        className="fw-press mt-2 flex items-center gap-3 rounded-card border border-mint-line bg-mint-block p-4 text-ink transition-colors hover:bg-primary-100"
      >
        <span
          aria-hidden="true"
          className="flex size-11.5 shrink-0 items-center justify-center rounded-full bg-primary-700 text-white"
        >
          <UtensilsCrossed className="size-5" strokeWidth={2} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold">{mealLabel(lead.meal)}</span>
          <span className="block text-sm text-ink-muted">
            Next open meal
            {lead.kcalLeft !== null && ` · ${lead.kcalLeft.toLocaleString()} kcal left`}
          </span>
        </span>
        <ChevronRight aria-hidden="true" className="size-[18px] shrink-0" strokeWidth={2} />
      </Link>
      <div className="mt-2.5 grid grid-cols-2 gap-2.5">
        {logActions.map((action) => tile(action, false))}
      </div>
      <Eyebrow className="mt-4">Go to</Eyebrow>
      <div className="mt-2 grid grid-cols-2 gap-2.5">
        {goToActions.map((action, index) =>
          tile(action, index === goToActions.length - 1 && goToActions.length % 2 === 1)
        )}
      </div>
    </div>
  );
}

export function QuickLogSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      eyebrow="Quick log"
      title="What are you adding?"
      closeLabel="Close Quick log"
    >
      {open && <SheetGrid onNavigate={() => onOpenChange(false)} />}
    </Sheet>
  );
}

/** Desktop menu body (SHL-11). */
function MenuGrid({
  onNavigate,
  firstRef,
}: {
  onNavigate: () => void;
  firstRef: React.RefObject<HTMLAnchorElement | null>;
}) {
  const lead = useLeadMeal();
  const rowClass =
    "fw-press flex min-h-12 min-w-0 items-center gap-2.5 rounded-inner px-2.5 py-2 text-sm font-semibold text-ink transition-colors hover:bg-primary-50";

  function row(action: Action) {
    return (
      <Link key={action.href} href={action.href} onNavigate={onNavigate} className={rowClass}>
        <ActionIcon action={action} size="menu" />
        <span className="min-w-0 truncate">{action.label}</span>
      </Link>
    );
  }

  return (
    <>
      <Eyebrow className="mx-1 mb-2 mt-0.5">Log</Eyebrow>
      <Link
        ref={firstRef}
        href={lead.href}
        onNavigate={onNavigate}
        className={cn(rowClass, "bg-mint-block hover:bg-primary-100")}
      >
        <span
          aria-hidden="true"
          className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-primary-700 text-white"
        >
          <UtensilsCrossed className="size-[17px]" strokeWidth={2} />
        </span>
        <span className="min-w-0 truncate">
          {mealLabel(lead.meal)} · next open meal
          {lead.kcalLeft !== null && (
            <span className="font-normal text-ink-muted"> · {lead.kcalLeft.toLocaleString()} kcal left</span>
          )}
        </span>
      </Link>
      <div className="grid grid-cols-2 gap-1">{logActions.map(row)}</div>
      <Eyebrow className="mx-1 mb-2 mt-3">Go to</Eyebrow>
      <div className="grid grid-cols-2 gap-1">{goToActions.map(row)}</div>
    </>
  );
}

/** The desktop top bar's Quick log button; its menu drops from the bar. */
export function QuickLogMenuButton() {
  const pathname = usePathname();
  const menuId = useId();
  // Keyed to the route it opened on, so any navigation closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const firstRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (!open) return;
    firstRef.current?.focus();
    function onPointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpenOn(null);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpenOn(null);
      buttonRef.current?.focus();
    }
    function onFocusIn(event: FocusEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpenOn(null);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("focusin", onFocusIn);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="fw-app-nav relative shrink-0">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpenOn(open ? null : pathname)}
        className={cn(
          "fw-press inline-flex min-h-11 items-center gap-1.5 rounded-full px-[18px] text-sm font-bold text-white transition-colors",
          open ? "bg-primary-800" : "bg-primary-700 hover:bg-primary-800"
        )}
      >
        {open ? (
          <X aria-hidden="true" className="size-4" strokeWidth={2.4} />
        ) : (
          <Plus aria-hidden="true" className="size-4" strokeWidth={2.6} />
        )}
        Quick log
      </button>
      {open && (
        <div
          id={menuId}
          role="dialog"
          aria-label="Quick log"
          className="fw-anim-pop absolute right-0 top-[calc(100%+0.5rem)] z-50 w-100 max-w-[calc(100vw-92px-2rem)] rounded-popover border border-hairline bg-surface p-4 shadow-e4"
        >
          <MenuGrid onNavigate={() => setOpenOn(null)} firstRef={firstRef} />
        </div>
      )}
    </div>
  );
}
