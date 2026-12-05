import Link from "next/link";
import { ArrowRight, BookOpen, MessageSquare, Settings } from "lucide-react";
import { buttonBaseStyles, buttonSizeStyles, buttonVariantStyles } from "@/components/ui/button";
import { NavRow } from "@/components/layout/nav-row";
import { cn } from "@/lib/utils/cn";
import { LogMealRow } from "./not-found-log-row";

export default function AppNotFound() {
  return (
    <div className="px-4 pt-4 md:px-9 md:pt-10">
      <div className="max-w-xl">
        <p className="type-eyebrow text-primary-700">Page not found</p>
        <h1 className="type-display mt-2 text-ink">This page moved or never existed</h1>
        <p className="mt-2 text-[15px] leading-normal text-ink-muted">Nothing you logged is lost. Pick up from here.</p>
        <Link
          href="/app/dashboard"
          className={cn(buttonBaseStyles, buttonVariantStyles.primary, buttonSizeStyles.lg, "mt-5 w-full md:w-auto md:px-8")}
        >
          Back to Today
          <ArrowRight aria-hidden="true" className="size-4" strokeWidth={2.4} />
        </Link>

        <h2 className="type-eyebrow mx-1 mt-7 mb-2 text-ink-muted">Or go to</h2>
        <nav
          aria-label="Common places"
          className="divide-y divide-hairline-soft overflow-hidden rounded-card border border-hairline bg-surface shadow-e2"
        >
          <LogMealRow />
          <NavRow icon={MessageSquare} tone="coach" label="Message Coach" meta="Ask about your day" href="/app/coach" />
          <NavRow icon={BookOpen} label="Recipes" meta="Ideas that fit what is left" href="/app/recipes" />
          <NavRow icon={Settings} label="Settings" meta="Account, units and data" href="/app/settings" />
        </nav>
      </div>
    </div>
  );
}
