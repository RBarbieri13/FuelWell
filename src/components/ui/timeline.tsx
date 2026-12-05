import { cn } from "@/lib/utils/cn";
import { Check } from "lucide-react";

/**
 * Day timeline (README 8.8). A 2px rail runs down the left gutter; each item
 * hangs a node on it. Done items usually hold a Card, the open item holds the
 * MintBlock, later items are plain text.
 */
export function Timeline({ className, children, ...props }: React.HTMLAttributes<HTMLOListElement>) {
  return (
    <ol
      className={cn(
        "relative pl-[34px] before:absolute before:top-2 before:bottom-2 before:left-2.5 before:w-0.5 before:rounded-full before:bg-hairline-strong md:pl-10",
        className
      )}
      {...props}
    >
      {children}
    </ol>
  );
}

const nodeStyles = {
  done: "bg-primary-700 text-white",
  open: "border-2 border-primary-500 bg-surface",
  later: "border-2 border-hairline-strong bg-surface",
};

interface TimelineItemProps extends React.LiHTMLAttributes<HTMLLIElement> {
  state: "done" | "open" | "later";
  /** Moves the node to line up with the first line of content (default top-4). */
  nodeClassName?: string;
}

export function TimelineItem({ state, nodeClassName, className, children, ...props }: TimelineItemProps) {
  return (
    <li className={cn("relative pb-2.5", className)} {...props}>
      <span
        aria-hidden="true"
        className={cn(
          "absolute top-4 -left-[34px] flex size-[22px] items-center justify-center rounded-full md:-left-10",
          nodeStyles[state],
          nodeClassName
        )}
      >
        {state === "done" && <Check className="size-3" strokeWidth={3} />}
      </span>
      {children}
    </li>
  );
}

interface TimelineNowProps extends React.LiHTMLAttributes<HTMLLIElement> {
  /** Right-aligned status, e.g. what is left for the day. */
  status?: React.ReactNode;
  label?: React.ReactNode;
}

/** The coral "Now" marker between done and open items. */
export function TimelineNow({ status, label = "Now", className, ...props }: TimelineNowProps) {
  return (
    <li className={cn("relative flex items-center gap-2 py-2.5", className)} {...props}>
      <span
        aria-hidden="true"
        className="absolute -left-[29px] size-3 rounded-full bg-accent-500 ring-4 ring-accent-100 md:-left-[35px]"
      />
      <span className="text-[11px] font-extrabold uppercase leading-none tracking-[0.1em] text-accent-700">
        {label}
      </span>
      <span aria-hidden="true" className="h-0.5 min-w-4 flex-1 bg-linear-to-r from-accent-300 to-transparent" />
      {status && (
        <span className="shrink-0 text-right text-xs font-semibold text-ink-muted">{status}</span>
      )}
    </li>
  );
}
