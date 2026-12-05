import { sessionModeLabel } from "@/components/layout/session-mode-label";
import type { UserMenuSession } from "@/components/layout/user-menu";
import { cn } from "@/lib/utils/cn";

// The full sentence stays visible (tests/preview-mode-label.spec.ts reads it),
// so on a phone it takes its own line under the logo row instead of the short
// "Sample data" tag drawn in the design.
export function SessionModeTag({
  session,
  testId,
  className,
  detailClassName,
}: {
  session: UserMenuSession;
  testId: string;
  className?: string;
  /** Lets a tight bar drop the sentence and keep the bold "Sample mode." */
  detailClassName?: string;
}) {
  const modeLabel = sessionModeLabel(session);
  if (!modeLabel) return null;
  return (
    <p
      data-testid={testId}
      title={`${modeLabel.text}. ${modeLabel.detail}`}
      className={cn(
        "rounded-inner bg-lemon-50 px-2.5 py-1 text-xs font-semibold leading-snug text-lemon-700",
        className
      )}
    >
      <span className="font-bold">{modeLabel.text}.</span>
      <span className={detailClassName}> {modeLabel.detail}</span>
    </p>
  );
}
