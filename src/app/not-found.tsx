import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Logo } from "@/components/ui/logo";
import { buttonBaseStyles, buttonSizeStyles, buttonVariantStyles } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";

// Unmatched URLs outside /app. App URLs get src/app/app/not-found.tsx inside
// the shell instead.
export default function NotFound() {
  return (
    <section className="flex min-h-dvh flex-col bg-page px-4 pt-[max(env(safe-area-inset-top),1.5rem)] pb-12">
      <Logo href="/" size="sm" className="md:text-2xl" />
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center">
        <p className="type-eyebrow text-primary-700">Page not found</p>
        <h1 className="type-display mt-2 text-ink">This page moved or never existed</h1>
        <p className="mt-2 text-[15px] leading-normal text-ink-muted">
          Check the address, or pick up from one of these.
        </p>
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <Link href="/app/dashboard" className={cn(buttonBaseStyles, buttonVariantStyles.primary, buttonSizeStyles.lg)}>
            Open FuelWell
            <ArrowRight aria-hidden="true" className="size-4" strokeWidth={2.4} />
          </Link>
          <Link href="/" className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.lg)}>
            Go to the home page
          </Link>
        </div>
      </div>
    </section>
  );
}
