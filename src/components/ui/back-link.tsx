import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils/cn";

/** The one back affordance: a top-left chevron text link, "‹ Workouts", as Movement and Settings draw it. */
export function BackLink({
  href,
  children,
  className,
  "aria-label": ariaLabel,
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <Link
      href={href}
      aria-label={ariaLabel}
      className={cn(
        "fw-press -ml-1 inline-flex min-h-11 items-center gap-1 rounded-full px-1 text-[14px] font-bold text-primary-700 hover:text-primary-800 md:min-h-8",
        className
      )}
    >
      <ChevronLeft aria-hidden="true" className="size-4" strokeWidth={2.4} />
      {children}
    </Link>
  );
}
