"use client";

import Link from "next/link";
import { useEffect } from "react";
import { ArrowRight, RotateCcw } from "lucide-react";
import { Button, buttonBaseStyles, buttonSizeStyles, buttonVariantStyles } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";

// Calm copy and a way back; the error itself goes to the console, never the
// screen (SHL fix 12).
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="px-4 pt-4 md:px-9 md:pt-10">
      <div role="alert" className="max-w-xl">
        <p className="type-eyebrow text-primary-700">Something went wrong</p>
        <h1 className="type-display mt-2 text-ink">This page did not load</h1>
        <p className="mt-2 text-[15px] leading-normal text-ink-muted">
          Nothing you logged is lost. Try again, or go back to Today.
        </p>
        <div className="mt-5 flex flex-col gap-2.5 md:flex-row">
          <Button size="lg" onClick={() => retry()} className="w-full md:w-auto md:px-8">
            <RotateCcw aria-hidden="true" className="size-4" strokeWidth={2.4} />
            Try again
          </Button>
          <Link
            href="/app/dashboard"
            className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.lg, "w-full md:w-auto md:px-8")}
          >
            Back to Today
            <ArrowRight aria-hidden="true" className="size-4" strokeWidth={2.4} />
          </Link>
        </div>
      </div>
    </div>
  );
}
