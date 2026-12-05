import Link from "next/link";
import { buttonBaseStyles, buttonSizeStyles, buttonVariantStyles } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";

export default function NotFound() {
  return (
    <section className="flex min-h-dvh items-center justify-center bg-page px-4 py-12">
      <div className="w-full max-w-md text-center">
        <p className="type-eyebrow text-primary-700">404</p>
        <h1 className="mt-3 type-display text-ink">Page not found</h1>
        <p className="mx-auto mt-3 max-w-sm text-[15px] leading-normal text-ink-muted">
          The page you&apos;re looking for doesn&apos;t exist or has been moved.
          Let&apos;s get you back on track.
        </p>
        <div className="mt-7 flex flex-col items-stretch justify-center gap-2.5 sm:flex-row sm:items-center">
          <Link href="/" className={cn(buttonBaseStyles, buttonVariantStyles.primary, buttonSizeStyles.lg)}>
            Go Home
          </Link>
          <Link href="/features" className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.lg)}>
            View Features
          </Link>
        </div>
      </div>
    </section>
  );
}
