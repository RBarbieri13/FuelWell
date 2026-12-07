"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import {
  CreditCard,
  Download,
  LifeBuoy,
  LogIn,
  LogOut,
  Settings,
  Shield,
  Sparkles,
  User,
  UserCog,
} from "lucide-react";
import { ResponsiveSheet } from "@/components/patterns/responsive-sheet";
import { InitialsAvatar, NavRow, SoonTag } from "@/components/layout/nav-row";
import { useShellIdentity } from "@/components/layout/shell-identity";
import { useSignOut } from "@/components/layout/sign-out-sheet";
import { sessionModeLabel } from "@/components/layout/session-mode-label";
import { usePreviewKind } from "@/lib/preview-user-kind";
import { cn } from "@/lib/utils/cn";

export type UserMenuSession = "authenticated" | "preview" | "anonymous";

// Same destinations as before, same order. Each row opens its own Settings
// section (SHL-07), so the old #anchors are now ?section= values.
const accountRows = [
  { label: "Account details", href: "/app/settings?section=account", icon: UserCog },
  { label: "Coach preferences", href: "/app/settings?section=coach-preferences", icon: Sparkles },
  { label: "Privacy", href: "/app/settings?section=data", icon: Shield },
  { label: "Data export", href: "/app/settings?section=data", icon: Download },
  { label: "Subscription", href: "/app/settings?section=data", icon: CreditCard, soon: true },
  { label: "Support", href: "/app/settings?section=help", icon: LifeBuoy },
];

const tiles = [
  { label: "Profile and targets", href: "/app/profile", icon: User },
  { label: "All settings", href: "/app/settings", icon: Settings },
];

/**
 * The account sheet (SHL-09): who is signed in, Profile and Settings one tap
 * away, then the settings sections. Bottom sheet on phones, a popover under
 * the avatar from md up.
 */
export function UserMenu({ session = "anonymous" }: { session?: UserMenuSession }) {
  const { name, email, initials } = useShellIdentity();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const { requestSignOut, signOutSheet } = useSignOut();
  const close = () => setOpen(false);

  const kind = usePreviewKind();
  // Which preview user this is is known only on the device; say nothing until then.
  const modeLabel = session === "preview" && kind === null ? null : sessionModeLabel(session, kind === "new-user");
  const sampleMode = modeLabel !== null;

  return (
    <div className="relative -my-1.5 shrink-0">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Open user settings menu"
        // A 34px drawn circle inside a 44px hit area (README 8.14).
        className="fw-press group/trigger flex size-11 items-center justify-center rounded-full"
      >
        <InitialsAvatar
          initials={initials}
          className={cn(
            "transition-colors duration-150 group-hover/trigger:bg-primary-50",
            open && "bg-primary-50 ring-primary-300",
          )}
        />
      </button>

      <ResponsiveSheet
        open={open}
        onOpenChange={setOpen}
        anchor={buttonRef}
        align="end"
        closeLabel="Close account menu"
        title={
          <span className="flex min-w-0 items-center gap-3">
            <InitialsAvatar initials={initials} size="lg" className="size-12 bg-primary-100 text-base" />
            <span className="min-w-0 break-words">{name || "Your account"}</span>
          </span>
        }
        description={
          email || sampleMode ? (
            <span className="block pl-15">
              {email && <span className="block [overflow-wrap:anywhere]">{email}</span>}
              {modeLabel && <span className="block whitespace-nowrap">{modeLabel.text}</span>}
            </span>
          ) : undefined
        }
      >
        <div className="grid grid-cols-2 gap-2.5">
          {tiles.map((tile) => (
            <Link
              key={tile.href}
              href={tile.href}
              onClick={close}
              className="fw-press flex min-h-22 flex-col justify-between gap-3 rounded-card border border-hairline bg-surface p-3.5 transition-colors hover:bg-primary-50"
            >
              <span aria-hidden="true" className="flex size-9 items-center justify-center rounded-[10px] bg-primary-50 text-primary-700">
                <tile.icon className="size-[18px]" strokeWidth={2} />
              </span>
              <span className="text-[15px] font-semibold leading-snug text-ink">{tile.label}</span>
            </Link>
          ))}
        </div>

        <nav
          aria-label="Account sections"
          className="mt-3 divide-y divide-hairline-soft overflow-hidden rounded-card border border-hairline bg-surface shadow-e2 md:shadow-none"
        >
          {accountRows.map((row) => (
            <NavRow
              key={row.label}
              icon={row.icon}
              label={row.label}
              href={row.href}
              onClick={close}
              tag={row.soon ? <SoonTag /> : undefined}
            />
          ))}
          {session === "authenticated" && (
            <NavRow
              icon={LogOut}
              label="Sign out"
              tone="danger"
              action
              onClick={() => {
                close();
                requestSignOut();
              }}
            />
          )}
          {session === "anonymous" && <NavRow icon={LogIn} label="Sign in" href="/login" onClick={close} action />}
        </nav>
      </ResponsiveSheet>
      {signOutSheet}
    </div>
  );
}
