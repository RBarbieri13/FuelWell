"use client";

import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { cn } from "@/lib/utils/cn";

export type StreamingTextBubbleProps = {
  text: string;
  streaming: boolean;
  /** A failed turn: the inline error recipe's coral tint (README 8.12). */
  error?: boolean;
};

export function StreamingTextBubble({ text, streaming, error = false }: StreamingTextBubbleProps) {
  return (
    <div
      aria-busy={streaming || undefined}
      className={cn(
        "w-fit max-w-full min-w-0 overflow-hidden rounded-card rounded-bl-tail border px-3.5 py-[11px] text-[15px] leading-normal",
        // A live reply carries a faint primary edge, so an in-flight answer is
        // distinguishable from a settled one without moving anything.
        error
          ? "border-accent-200 bg-accent-50 text-accent-700"
          : streaming
            ? "border-primary-200 bg-surface text-ink"
            : "border-hairline bg-surface text-ink",
        "duration-300 ease-out-soft animate-in fade-in slide-in-from-bottom-1"
      )}
    >
      {text ? (
        <div className="max-w-full min-w-0 break-words [overflow-wrap:anywhere] [&>*]:max-w-full [&>*]:min-w-0">
          <ReactMarkdown
            remarkPlugins={[remarkGfm, remarkMath]}
            rehypePlugins={[rehypeKatex]}
            components={markdownComponents}
          >
            {text}
          </ReactMarkdown>
          {streaming && <StreamingCaret />}
        </div>
      ) : (
        <TypingIndicator />
      )}
    </div>
  );
}

/**
 * Block caret that blinks on a soft curve rather than the default pulse, so a
 * paused stream reads as "still writing" instead of "element is broken".
 * Reduced motion leaves it solid and visible.
 */
function StreamingCaret() {
  return (
    <span
      aria-hidden
      className="ml-1 inline-block h-3.5 w-[3px] animate-caret-blink rounded-full bg-primary-500 align-middle motion-reduce:animate-none motion-reduce:opacity-100"
    />
  );
}

/** Typing state: three 7px dots at 100/60/30% that pulse in turn (README 8.9). */
function TypingIndicator() {
  return (
    <span
      className="flex h-[22px] items-center gap-1.5"
      role="status"
      aria-label="Coach is typing"
    >
      {[0, 1, 2].map((index) => (
        <span
          key={index}
          aria-hidden="true"
          className="fw-typing-dot size-[7px] rounded-full bg-primary-500"
        />
      ))}
    </span>
  );
}

const markdownComponents = {
  h1: ({ className, ...props }: React.ComponentProps<"h1">) => (
    <h1 className={cn("type-card-title mb-2 mt-1 break-words text-[21px] text-ink [overflow-wrap:anywhere]", className)} {...props} />
  ),
  h2: ({ className, ...props }: React.ComponentProps<"h2">) => (
    <h2 className={cn("type-card-title mb-2 mt-3 break-words text-ink [overflow-wrap:anywhere]", className)} {...props} />
  ),
  h3: ({ className, ...props }: React.ComponentProps<"h3">) => (
    <h3 className={cn("mb-1.5 mt-3 break-words font-sans text-[15px] font-bold leading-snug text-ink [overflow-wrap:anywhere]", className)} {...props} />
  ),
  h4: ({ className, ...props }: React.ComponentProps<"h4">) => (
    <h4 className={cn("type-eyebrow mb-1.5 mt-3 break-words tracking-[0.14em] text-primary-700 [overflow-wrap:anywhere]", className)} {...props} />
  ),
  p: ({ className, ...props }: React.ComponentProps<"p">) => (
    <p className={cn("my-2 first:mt-0 last:mb-0 whitespace-pre-wrap break-words", className)} {...props} />
  ),
  strong: ({ className, ...props }: React.ComponentProps<"strong">) => (
    <strong className={cn("font-bold text-ink", className)} {...props} />
  ),
  em: ({ className, ...props }: React.ComponentProps<"em">) => (
    <em className={cn("text-ink-muted", className)} {...props} />
  ),
  del: ({ className, ...props }: React.ComponentProps<"del">) => (
    // GFM strikethrough previously fell through unstyled and read as damaged
    // text; retiring it to the faint role makes "ruled out" look deliberate.
    <del
      className={cn("text-ink-subtle decoration-ink-subtle decoration-2", className)}
      {...props}
    />
  ),
  input: ({ className, type, ...props }: React.ComponentProps<"input">) => (
    // GFM task lists render a raw checkbox — the one native control that leaks
    // default browser blue into an otherwise fully themed bubble.
    <input
      type={type}
      className={cn(
        type === "checkbox" &&
          "mr-1.5 h-3.5 w-3.5 -translate-y-px accent-primary-700 align-middle",
        className
      )}
      {...props}
    />
  ),
  a: ({ className, href, ...props }: React.ComponentProps<"a">) => (
    <a
      // py-3.5 pads the tap target to >=44px without shifting inline layout
      // (vertical padding on inline elements grows the hit area only).
      className={cn(
        "break-words rounded-sm py-3.5 font-bold text-primary-700 underline decoration-primary-300 decoration-2 underline-offset-4 transition-colors duration-200 ease-out-soft [overflow-wrap:anywhere]",
        "hover:text-primary-800 hover:decoration-primary-500 active:text-primary-900",
        className
      )}
      href={href}
      target="_blank"
      rel="noreferrer"
      {...props}
    />
  ),
  ul: ({ className, ...props }: React.ComponentProps<"ul">) => (
    <ul className={cn("my-2 ml-4 max-w-[calc(100%-1rem)] list-disc space-y-1.5 marker:text-primary-700", className)} {...props} />
  ),
  ol: ({ className, ...props }: React.ComponentProps<"ol">) => (
    <ol className={cn("my-2 ml-4 max-w-[calc(100%-1rem)] list-decimal space-y-1.5 marker:font-bold marker:text-primary-700", className)} {...props} />
  ),
  li: ({ className, ...props }: React.ComponentProps<"li">) => (
    <li
      className={cn(
        "max-w-full break-words pl-1 leading-normal [overflow-wrap:anywhere] [&>ul]:mt-1.5 [&>ol]:mt-1.5",
        // A task-list row already carries a checkbox; the disc beside it is
        // double marking.
        "[&:has(>input[type=checkbox])]:-ml-4 [&:has(>input[type=checkbox])]:list-none",
        className
      )}
      {...props}
    />
  ),
  blockquote: ({ className, ...props }: React.ComponentProps<"blockquote">) => (
    <blockquote
      className={cn(
        "my-3 rounded-r-inner border-l-[3px] border-primary-300 bg-page py-2 pl-3 pr-2 text-ink-muted",
        className
      )}
      {...props}
    />
  ),
  hr: ({ className, ...props }: React.ComponentProps<"hr">) => (
    <hr className={cn("my-4 border-hairline-soft", className)} {...props} />
  ),
  table: ({ className, ...props }: React.ComponentProps<"table">) => (
    // Wide tables scroll inside their own well rather than pushing the bubble
    // past the viewport; the ring keeps the frame a hairline at any width.
    <div className="fw-rich-scroll my-3 w-full max-w-full min-w-0 overflow-x-auto rounded-inner bg-surface ring-1 ring-inset ring-hairline-strong">
      <table
        className={cn("w-full min-w-[28rem] border-collapse text-left text-[13px]", className)}
        {...props}
      />
    </div>
  ),
  thead: ({ className, ...props }: React.ComponentProps<"thead">) => (
    <thead className={cn("bg-primary-700 text-white", className)} {...props} />
  ),
  th: ({ className, ...props }: React.ComponentProps<"th">) => (
    <th
      className={cn(
        "px-3 py-2 text-xs font-bold",
        className
      )}
      {...props}
    />
  ),
  tbody: ({ className, ...props }: React.ComponentProps<"tbody">) => (
    // Zebra striping does the row-tracking work that gridlines do on a chart —
    // essential once a comparison table is wider than the bubble.
    <tbody className={cn("[&>tr:nth-child(even)]:bg-page", className)} {...props} />
  ),
  td: ({ className, ...props }: React.ComponentProps<"td">) => (
    <td
      className={cn("border-t border-hairline-soft px-3 py-2 align-top text-ink", className)}
      {...props}
    />
  ),
  code: ({ className, children, ...props }: React.ComponentProps<"code">) => {
    const isBlock = /language-/.test(className ?? "");
    return (
      <code
        className={cn(
          isBlock
            ? "block max-w-full overflow-x-auto whitespace-pre rounded-inner bg-page p-3 font-mono text-xs leading-5 text-ink"
            : "break-words rounded-md bg-page px-1.5 py-0.5 font-mono text-[0.85em] font-semibold text-primary-800 ring-1 ring-inset ring-hairline [overflow-wrap:anywhere]",
          className
        )}
        {...props}
      >
        {children}
      </code>
    );
  },
  pre: ({ className, ...props }: React.ComponentProps<"pre">) => (
    <pre className={cn("fw-rich-scroll my-3 max-w-full overflow-x-auto rounded-inner bg-page p-0 ring-1 ring-inset ring-hairline", className)} {...props} />
  ),
  img: ({ className, alt, ...props }: React.ComponentProps<"img">) => (
    // Markdown media can point to arbitrary user-requested URLs; Next Image
    // needs configured hosts and fixed sizing, so keep this as a plain image.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={cn(
        "my-3 max-h-72 w-full rounded-inner bg-page object-cover ring-1 ring-inset ring-hairline",
        className
      )}
      alt={alt ?? ""}
      loading="lazy"
      referrerPolicy="no-referrer"
      {...props}
    />
  ),
};
