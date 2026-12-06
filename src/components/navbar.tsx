"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/ui/logo";
import { buttonBaseStyles, buttonSizeStyles, buttonVariantStyles } from "@/components/ui/button";
import { SITE_LINKS, type SiteLinks } from "@/components/marketing/public-ui";
import { cn } from "@/lib/utils/cn";

export function Navbar({ links = SITE_LINKS }: { links?: SiteLinks }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);

  const navLinks = [
    { label: "Home", href: links.home },
    { label: "Features", href: links.features },
    { label: "Founders 100", href: links.founders },
    { label: "About", href: links.about },
  ];

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      toggleRef.current?.focus();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const linkClass = (active: boolean) =>
    cn(
      "inline-flex min-h-11 items-center rounded-full px-3.5 text-[15px] font-semibold transition-colors",
      active ? "bg-mint-block text-primary-800" : "text-ink hover:bg-primary-50"
    );

  return (
    <header className="sticky top-0 z-50 w-full border-b border-hairline bg-page">
      <div className="mx-auto flex h-[68px] max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-9">
        <Logo href={links.home} size="sm" className="md:text-2xl" />

        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={pathname === link.href ? "page" : undefined}
              className={linkClass(pathname === link.href)}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <Link href="/login" className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.md, "hidden lg:inline-flex")}>
            Sign in
          </Link>
          <Link href={links.founders} className={cn(buttonBaseStyles, buttonVariantStyles.primary, buttonSizeStyles.md)}>
            Join Founders 100
          </Link>
        </div>

        <button
          ref={toggleRef}
          type="button"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          aria-controls={menuId}
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-ink ring-1 ring-inset ring-hairline-strong transition-colors hover:bg-primary-50 md:hidden"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
        </button>
      </div>

      <nav id={menuId} aria-label="Menu" hidden={!open} className="border-t border-hairline bg-page md:hidden">
        <div className="space-y-1 px-4 pb-6 pt-3">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              aria-current={pathname === link.href ? "page" : undefined}
              className={cn(linkClass(pathname === link.href), "flex w-full")}
            >
              {link.label}
            </Link>
          ))}
          <div className="grid gap-2 pt-4">
            <Link
              href={links.founders}
              onClick={() => setOpen(false)}
              className={cn(buttonBaseStyles, buttonVariantStyles.primary, buttonSizeStyles.lg, "w-full")}
            >
              Join Founders 100
            </Link>
            <Link
              href="/login"
              onClick={() => setOpen(false)}
              className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.lg, "w-full")}
            >
              Sign in
            </Link>
          </div>
        </div>
      </nav>
    </header>
  );
}
