import Link from "next/link";
import { Camera, Plus } from "lucide-react";
import { MintBlock } from "@/components/ui/mint-block";
import { buttonBaseStyles, buttonSizeStyles, buttonVariantStyles } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";

export const PRIMARY_LINK = cn(buttonBaseStyles, buttonVariantStyles.primary, buttonSizeStyles.lg);
export const SECONDARY_LINK = cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.lg);
export const SMALL_LINK = cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.sm, "md:min-h-11");

/** TDY-01: the screen's one mint block, naming the next open meal and what it should do. */
export function NextStepMint({
  eyebrow,
  statement,
  primary,
  secondary,
  className,
}: {
  eyebrow: string;
  statement: string;
  primary: { href: string; label: string };
  secondary: { href: string; label: string; photo?: boolean };
  className?: string;
}) {
  return (
    <MintBlock as="section" aria-label="Next step" eyebrow={eyebrow} statement={statement} className={className}>
      <div className="mt-4 flex flex-wrap gap-2.5">
        <Link href={primary.href} className={cn(PRIMARY_LINK, "flex-1 whitespace-nowrap px-4")}>
          <Plus aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.6} />
          {primary.label}
        </Link>
        <Link href={secondary.href} className={cn(SECONDARY_LINK, "flex-1 whitespace-nowrap px-4")}>
          {secondary.photo && <Camera aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.2} />}
          {secondary.label}
        </Link>
      </div>
    </MintBlock>
  );
}
