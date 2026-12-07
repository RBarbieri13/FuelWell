"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ArrowRight, Info } from "lucide-react";
import { Popover } from "@/components/patterns/popover";
import { sessionModeLabel } from "@/components/layout/session-mode-label";
import type { UserMenuSession } from "@/components/layout/user-menu";
import { usePreviewKind } from "@/lib/preview-user-kind";
import { cn } from "@/lib/utils/cn";

/**
 * The sample-mode label (SHL-10). Phones and narrow desktops show a compact
 * "Sample mode" tag beside the avatar; tapping it shows the full sentence and
 * the way out. `full` keeps the whole sentence inline for a wide top bar.
 */
export function SessionModeTag({
  session,
  testId,
  className,
  variant = "compact",
}: {
  session: UserMenuSession;
  testId: string;
  className?: string;
  variant?: "compact" | "full";
}) {
  const kind = usePreviewKind();
  // Which preview user this is is known only on the device; say nothing until then.
  const modeLabel = session === "preview" && kind === null ? null : sessionModeLabel(session, kind === "new-user");
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  if (!modeLabel) return null;

  if (variant === "full") {
    return (
      <p
        data-testid={testId}
        className={cn(
          "whitespace-nowrap rounded-full bg-lemon-50 px-3 py-1 text-xs font-semibold leading-snug text-lemon-700",
          className,
        )}
      >
        <span className="font-bold">{modeLabel.text}.</span> {modeLabel.detail}
      </p>
    );
  }

  return (
    <>
      <button
        ref={anchor}
        type="button"
        data-testid={testId}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className={cn(
          "fw-press inline-flex min-h-11 shrink-0 items-center rounded-full",
          className,
        )}
      >
        {/* Below 360 the icon goes so logo, tag and avatar share one row. */}
        <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-lemon-50 px-3 text-xs font-bold whitespace-nowrap text-lemon-700 max-[359px]:px-2.5">
          <Info aria-hidden="true" className="size-3.5 max-[359px]:hidden" strokeWidth={2.4} />
          {modeLabel.text}
        </span>
      </button>
      <Popover
        open={open}
        onOpenChange={setOpen}
        anchor={anchor}
        align="end"
        title={modeLabel.text}
        description={modeLabel.detail}
        closeLabel={`Close ${modeLabel.text.toLowerCase()} note`}
      >
        <Link
          href="/login"
          onClick={() => setOpen(false)}
          className="-mx-1 inline-flex min-h-11 items-center gap-1.5 rounded-full px-1 text-[15px] font-bold text-primary-700 hover:text-primary-800"
        >
          Sign in to save
          <ArrowRight aria-hidden="true" className="size-4" strokeWidth={2.4} />
        </Link>
      </Popover>
    </>
  );
}
