import Link from "next/link";
import {
  UtensilsCrossed,
  Camera,
  MessageSquare,
  Barcode,
  ClipboardList,
  CalendarDays,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";
import {
  buttonBaseStyles,
  buttonSizeStyles,
  buttonVariantStyles,
} from "@/components/ui/button";

// `inQuickLog` marks the actions the shell's quick log menu (or a tab) already
// reaches; the dashboard keeps showing only the ones nothing else links to.
const actions = [
  { href: "/app/log", label: "Log meal", icon: UtensilsCrossed, inQuickLog: true },
  { href: "/app/log?mode=photo", label: "Snap photo", icon: Camera, inQuickLog: false },
  { href: "/app/coach", label: "Ask coach", icon: MessageSquare, inQuickLog: true },
  { href: "/app/log?mode=scan", label: "Scan barcode", icon: Barcode, inQuickLog: false },
  { href: "/app/daily-review", label: "Daily review", icon: ClipboardList, inQuickLog: true },
  { href: "/app/meal-plan", label: "Meal plan", icon: CalendarDays, inQuickLog: false },
];

export function QuickActions({ className }: { className?: string }) {
  return (
    <ul className={cn("flex flex-wrap gap-2", className)}>
      {actions
        .filter((action) => !action.inQuickLog)
        .map((action) => (
          <li key={action.label}>
            <Link
              href={action.href}
              className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.sm)}
            >
              <action.icon aria-hidden="true" className="size-3.5" strokeWidth={2.4} />
              {action.label}
            </Link>
          </li>
        ))}
    </ul>
  );
}
