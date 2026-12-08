import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils/cn";

interface LogoProps {
  href?: string;
  size?: "sm" | "md" | "lg";
  tone?: "default" | "inverse";
  className?: string;
}

const sizeStyles = {
  sm: "text-xl",
  md: "text-2xl",
  lg: "text-[1.625rem]",
};

// The logo sits straight on whatever surface is under it. Never wrap it in a
// pill, plate or card: the owner rejected that outright. Dark surfaces get the
// inverse tone instead.
export function Logo({
  href = "/",
  size = "md",
  tone = "default",
  className,
}: LogoProps) {
  const inverse = tone === "inverse";
  const content = (
    <span
      role="img"
      aria-label="FuelWell"
      className={cn(
        "inline-flex shrink-0 items-center gap-[0.3em] whitespace-nowrap font-brand font-extrabold leading-none tracking-[-0.01em]",
        sizeStyles[size],
        className
      )}
    >
      <Image
        src={
          inverse
            ? "/brand/fuelwell-emblem-ondark.png"
            : "/brand/fuelwell-emblem.png"
        }
        alt=""
        width={300}
        height={217}
        sizes="48px"
        className="h-[1.3em] w-auto shrink-0"
        priority={size === "lg"}
      />
      <span aria-hidden="true">
        <span className={inverse ? "text-brand-fuel-ondark" : "text-brand-fuel"}>
          Fuel
        </span>
        <span className={inverse ? "text-white" : "text-teal-500"}>Well</span>
      </span>
    </span>
  );

  if (href) {
    return (
      <Link
        href={href}
        aria-label="FuelWell home"
        className="inline-flex min-h-11 items-center md:min-h-0"
      >
        {content}
      </Link>
    );
  }

  return content;
}
