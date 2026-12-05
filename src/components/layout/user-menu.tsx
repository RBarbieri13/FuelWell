"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ChevronRight,
  CreditCard,
  Download,
  HelpCircle,
  LogIn,
  LogOut,
  Shield,
  Sparkles,
  User,
  UserCog,
} from "lucide-react";
import { useSessionOwner } from "@/components/auth/preview-identity";
import { createClient } from "@/lib/supabase/client";
import { clearUserScopedIdentityCaches } from "@/lib/profile-preferences";
import { clearPreferencesForUser } from "@/lib/use-preferences";
import { cn } from "@/lib/utils/cn";

export type UserMenuSession = "authenticated" | "preview" | "anonymous";

// 44px rows so the menu is usable with a thumb, shared by links and buttons
// so the two never drift apart.
const itemClass =
  "group/item flex min-h-11 items-center gap-3 rounded-inner px-3 text-sm font-semibold transition-colors duration-150 hover:bg-primary-50 active:bg-primary-100";

// Same seven destinations, same order — split at the natural seam so "who I
// am" and "how the app behaves" stop reading as one seven-item wall.
const menuGroups = [
  {
    label: "Account",
    items: [
      { label: "Profile", href: "/app/profile", icon: User },
      { label: "Account Details", href: "/app/settings#account", icon: UserCog },
      { label: "Privacy", href: "/app/settings#privacy", icon: Shield },
    ],
  },
  {
    label: "Preferences & data",
    items: [
      { label: "Coach Preferences", href: "/app/settings#coach-preferences", icon: Sparkles },
      { label: "Data Export", href: "/app/settings#data", icon: Download },
      { label: "Subscription", href: "/app/settings#subscription", icon: CreditCard },
      { label: "Support", href: "/app/settings#support", icon: HelpCircle },
    ],
  },
];

export function UserMenu({ session = "anonymous" }: { session?: UserMenuSession }) {
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const router = useRouter();
  const owner = useSessionOwner();
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  async function handleSignOut() {
    setSigningOut(true);
    const supabase = createClient();
    // The account the server resolved for this page, so the clear cannot be
    // skipped by a lookup that fails.
    if (owner) {
      clearUserScopedIdentityCaches(owner);
      clearPreferencesForUser(owner);
    }
    await supabase.auth.signOut();
    setOpen(false);
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="relative -my-1.5 shrink-0">
      <div ref={containerRef}>
        <button
          ref={buttonRef}
          type="button"
          onClick={() => setOpen((current) => !current)}
          aria-expanded={open}
          aria-haspopup="menu"
          aria-label="Open user settings menu"
          // A 34px drawn circle inside a 44px hit area (README 8.14).
          className="fw-press group/trigger flex size-11 items-center justify-center rounded-full"
        >
          <span
            aria-hidden="true"
            className={cn(
              "flex size-8.5 items-center justify-center rounded-full text-primary-700 ring-1 ring-inset transition-colors duration-150",
              "group-hover/trigger:bg-primary-50 group-active/trigger:bg-primary-100",
              open ? "bg-primary-50 ring-primary-300" : "bg-surface ring-hairline-strong"
            )}
          >
            <User className="size-4" strokeWidth={2} />
          </span>
        </button>

        {open && (
          <div
            role="menu"
            aria-orientation="vertical"
            aria-label="User settings"
            className="fw-anim-pop absolute right-0 top-[calc(100%+0.5rem)] z-50 w-64 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-card border border-hairline bg-surface p-2 shadow-e4"
          >
            <p className="type-eyebrow px-3 pb-2 pt-2 text-primary-700">
              User Settings
            </p>
            {menuGroups.map((group, groupIndex) => (
              <div
                key={group.label}
                role="group"
                aria-label={group.label}
                className={
                  groupIndex > 0 ? "mt-1.5 border-t border-hairline-soft pt-1.5" : undefined
                }
              >
                {groupIndex > 0 && (
                  <p className="type-eyebrow px-3 pb-1.5 pt-1 text-ink-muted">
                    {group.label}
                  </p>
                )}
                <div className="grid gap-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.label}
                        href={item.href}
                        role="menuitem"
                        onClick={() => setOpen(false)}
                        className={cn(itemClass, "text-ink")}
                      >
                        <Icon
                          className="size-4 shrink-0 text-primary-700"
                          strokeWidth={2}
                        />
                        <span className="min-w-0 flex-1 truncate">{item.label}</span>
                        {/* Confirms the row navigates rather than toggles.
                            Hidden until the row is engaged so seven arrows
                            don't add seven competing marks at rest. */}
                        <ChevronRight
                          aria-hidden="true"
                          className="size-3.5 shrink-0 text-primary-700 opacity-0 transition-all duration-150 ease-out-soft group-hover/item:translate-x-0.5 group-hover/item:opacity-100 group-focus-visible/item:opacity-100"
                          strokeWidth={2.5}
                        />
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}

            {/* Session actions are a separate group — a hairline keeps "Sign
                out" from reading as one more settings destination. */}
            {(session === "authenticated" || session === "anonymous") && (
              <div className="mt-1.5 border-t border-hairline-soft pt-1.5">
                {session === "authenticated" && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleSignOut}
                    disabled={signingOut}
                    aria-busy={signingOut || undefined}
                    className={cn(
                      itemClass,
                      "w-full text-left text-accent-700 hover:bg-accent-50 active:bg-accent-100 disabled:pointer-events-none disabled:opacity-50"
                    )}
                  >
                    <LogOut className="size-4 shrink-0" strokeWidth={2} />
                    <span className="truncate">
                      {signingOut ? "Signing out…" : "Sign out"}
                    </span>
                  </button>
                )}
                {session === "anonymous" && (
                  <Link
                    href="/login"
                    role="menuitem"
                    onClick={() => setOpen(false)}
                    className={cn(itemClass, "text-primary-800")}
                  >
                    <LogIn className="size-4 shrink-0" strokeWidth={2} />
                    <span className="truncate">Sign in</span>
                  </Link>
                )}
              </div>
            )}

            <div className="mt-1.5 space-y-1.5 border-t border-hairline-soft pt-1.5">
              {session === "preview" && (
                <p className="rounded-inner bg-lemon-50 px-3 py-2 text-xs font-semibold leading-5 text-lemon-700">
                  Preview session — changes stay on this device.
                </p>
              )}
              <p className="rounded-inner bg-page px-3 py-2 text-xs leading-5 text-ink-muted">
                Account deletion, data export, connected apps, coach memory, and notification preferences live in Settings.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
