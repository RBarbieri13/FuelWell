"use client";

import { useSessionOwner } from "@/components/auth/preview-identity";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Activity, Check, LogOut, Pencil, RefreshCw, Ruler, Scale, Settings, Target, X } from "lucide-react";
import { confirmSessionOwner, IDENTITY_UNAVAILABLE_MESSAGE } from "@/lib/client-identity";
import { createClient } from "@/lib/supabase/client";
import { Card } from "@/components/ui/card";
import { Button, buttonBaseStyles, buttonSizeStyles, buttonVariantStyles } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Ring } from "@/components/ui/ring";
import { EmptyState } from "@/components/ui/empty-state";
import { InitialsAvatar, NavRow } from "@/components/layout/nav-row";
import { useSignOut } from "@/components/layout/sign-out-sheet";
import { toneFor, toneStyles } from "@/lib/design/tones";
import { initialsFor } from "@/lib/initials";
import { cn } from "@/lib/utils/cn";
import { useUnits } from "@/components/settings/use-units";
import { useLatestWeight } from "@/lib/latest-weight";
import { goalLabel } from "@/lib/goal-labels";
import { lbIn } from "@/lib/progress-view";
import {
  readPreviewOnboardingOverride,
  usePreviewOnboardingOverride,
  writePreviewOnboardingOverride,
} from "@/lib/preview-onboarding";
import {
  normalizeDisplayName,
  updateProfileAndVerify,
  type ProfileUpdateClient,
} from "@/lib/profile-preferences";

interface ProfileClientProps {
  email: string;
  displayName: string;
  calorieTarget: number;
  proteinTarget: number;
  carbsTarget: number;
  fatTarget: number;
  goal: string;
  activityLevel: string;
  weightKg: number | null;
  heightCm: number | null;
  onboardingComplete: boolean;
  isPreview?: boolean;
}

export function ProfileClient({
  email,
  displayName,
  calorieTarget,
  proteinTarget,
  carbsTarget,
  fatTarget,
  goal,
  activityLevel,
  weightKg,
  heightCm,
  onboardingComplete,
  isPreview = false,
}: ProfileClientProps) {
  const router = useRouter();
  const expectedOwner = useSessionOwner();
  const { units } = useUnits();
  const [editingName, setEditingName] = useState(false);
  const [nameValue, setNameValue] = useState(displayName);
  const [currentDisplayName, setCurrentDisplayName] = useState(displayName);
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);

  // In preview mode the completed intake quiz is the source of truth, so the
  // quiz visibly takes effect here (name, goal, activity, targets).
  const previewOverride = usePreviewOnboardingOverride();
  const override = isPreview ? previewOverride : null;
  const effectiveDisplayName = override?.data?.displayName?.trim() || currentDisplayName;
  const effectiveGoal = override?.data?.goal || goal;
  const effectiveActivityLevel = override?.data?.activityLevel || activityLevel;
  const effectiveCalorieTarget = Number(override?.macros?.calories) || calorieTarget;
  const effectiveProteinTarget = Number(override?.macros?.protein) || proteinTarget;
  const effectiveCarbsTarget = Number(override?.macros?.carbs) || carbsTarget;
  const effectiveFatTarget = Number(override?.macros?.fat) || fatTarget;
  // Lead decision B: the latest weigh-in, as Today and Settings show it.
  const { weight: latestWeight, unit: weightUnit } = useLatestWeight(isPreview ? null : weightKg);
  // A new preview user's height is their setup answer, never the sample person's.
  const setupHeightIn = Number(override?.data?.heightIn) || null;
  const effectiveHeightCm = setupHeightIn ? setupHeightIn * 2.54 : heightCm;

  async function handleSaveName() {
    const normalizedName = normalizeDisplayName(nameValue);
    if (isPreview) {
      const existing = readPreviewOnboardingOverride() ?? {};
      writePreviewOnboardingOverride({
        ...existing,
        data: { ...existing.data, displayName: normalizedName ?? "" },
      });
      setCurrentDisplayName(normalizedName ?? "");
      setNameValue(normalizedName ?? "");
      setNameError(null);
      setEditingName(false);
      return;
    }

    setSavingName(true);
    setNameError(null);
    const supabase = createClient();
    const owner = await confirmSessionOwner(expectedOwner, supabase);
    if (!owner.ok) {
      setNameError(owner.reason === "unavailable" ? IDENTITY_UNAVAILABLE_MESSAGE : "Your session expired. Please sign in again.");
      setSavingName(false);
      return;
    }
    try {
      await updateProfileAndVerify(
        supabase as unknown as ProfileUpdateClient,
        owner.userId,
        { display_name: normalizedName }
      );
      setCurrentDisplayName(normalizedName ?? "");
      setNameValue(normalizedName ?? "");
      setEditingName(false);
      router.refresh();
    } catch (saveError) {
      setNameError(saveError instanceof Error ? saveError.message : "Name save failed.");
    } finally {
      setSavingName(false);
    }
  }

  const { requestSignOut, signOutSheet } = useSignOut({ preview: isPreview });
  const initials = initialsFor(effectiveDisplayName, email);
  const metric = units === "metric";

  return (
    <div className="flex flex-col gap-4 px-4 pt-2 md:gap-6 md:px-9 md:py-8">
      <PageHeader title="Profile" />

      <div className="grid min-w-0 gap-5 md:gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-10">
        {/* SHL-08: you, your tags and your targets in one card, so every edit
            is one tap from the number it changes. */}
        <Card className="min-w-0">
          <div className="flex min-w-0 items-center gap-3.5">
            <InitialsAvatar initials={initials} size="lg" className="max-[359px]:size-11 max-[359px]:text-[15px]" />
            <div className="min-w-0 flex-1">
              {editingName ? (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                  <div className="min-w-0 flex-1">
                    <Input
                      value={nameValue}
                      onChange={(e) => setNameValue(e.target.value)}
                      placeholder="Your name"
                      aria-label="Your name"
                      autoFocus
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button size="icon" onClick={handleSaveName} loading={savingName} aria-label="Save name">
                      <Check className="size-4" strokeWidth={2.4} />
                    </Button>
                    <Button
                      size="icon"
                      variant="secondary"
                      onClick={() => {
                        setEditingName(false);
                        setNameValue(effectiveDisplayName);
                        setNameError(null);
                      }}
                      aria-label="Cancel name edit"
                    >
                      <X className="size-4" strokeWidth={2.4} />
                    </Button>
                  </div>
                </div>
              ) : (
                <h2 className="min-w-0 break-words type-sheet-title text-ink">
                  {effectiveDisplayName || "Set your name"}
                </h2>
              )}
              <p className="mt-0.5 text-sm text-ink-muted [overflow-wrap:anywhere]">{email}</p>
            </div>
            {!editingName && (
              <button
                onClick={() => {
                  setNameValue(effectiveDisplayName);
                  setEditingName(true);
                }}
                className="fw-press flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50"
                aria-label="Edit name"
              >
                <Pencil className="size-4" strokeWidth={2} />
              </button>
            )}
          </div>
          {nameError && (
            <p role="alert" className="mt-3 rounded-inner border border-accent-200 bg-accent-50 px-3.5 py-2.5 text-sm text-accent-700">
              {nameError}
            </p>
          )}

          <ul className="mt-4 flex flex-wrap gap-2" aria-label="Your plan">
            <ProfileTag>{formatGoal(effectiveGoal)}</ProfileTag>
            <ProfileTag>{formatActivity(effectiveActivityLevel)}</ProfileTag>
            {/* The only place an unfinished setup shows on this page, so it
                reads as a state in the alert colour, not as a plain tag. */}
            <ProfileTag attention={!onboardingComplete}>{onboardingComplete ? "Setup complete" : "Needs setup"}</ProfileTag>
          </ul>

          <div className="my-4 h-px bg-hairline-soft" />

          {onboardingComplete ? (
            <TargetSummary
              calories={effectiveCalorieTarget}
              protein={effectiveProteinTarget}
              carbs={effectiveCarbsTarget}
              fat={effectiveFatTarget}
            />
          ) : (
            <EmptyState
              size="inline"
              icon={Target}
              title="Targets are not finalized yet."
              description="Finish setup to calculate the targets FuelWell uses for every daily decision."
              action={{ label: "Finish setup", href: "/app/onboarding" }}
            />
          )}

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <Link
              href="/app/settings?section=targets"
              className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.md, "w-full min-w-0 select-none whitespace-nowrap px-3 max-[359px]:gap-1.5 max-[359px]:px-2 max-[359px]:text-sm")}
            >
              <Pencil className="size-3.5 shrink-0" strokeWidth={2.4} aria-hidden="true" />
              Edit targets
            </Link>
            <Link
              href="/app/onboarding"
              className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.md, "w-full min-w-0 select-none whitespace-nowrap px-3 max-[359px]:gap-1.5 max-[359px]:px-2 max-[359px]:text-sm")}
            >
              <RefreshCw className="size-3.5 shrink-0" strokeWidth={2.4} aria-hidden="true" />
              Retake setup
            </Link>
          </div>
        </Card>

        <div className="flex min-w-0 flex-col gap-5">
          {/* Weight and height stay in the list when unrecorded. Dropping the
              rows silently shortened the panel and gave no clue that the two
              values feeding the targets were missing. */}
          <section aria-labelledby="profile-body" className="min-w-0">
            <h2 id="profile-body" className="type-eyebrow mb-2 px-1.5 text-ink-muted">Body</h2>
            <div className="divide-y divide-hairline-soft overflow-hidden rounded-card border border-hairline bg-surface shadow-e2">
              <NavRow icon={Target} label="Goal" value={<span className="font-semibold text-ink">{formatGoal(effectiveGoal)}</span>} href="/app/settings?section=targets" />
              <NavRow icon={Activity} label="Activity" value={<span className="font-semibold text-ink">{formatActivity(effectiveActivityLevel)}</span>} href="/app/settings?section=targets" />
              <NavRow
                icon={Scale}
                label="Weight"
                value={latestWeight ? <Figure value={lbIn(weightUnit, latestWeight.lb).toFixed(1)} unit={weightUnit} /> : "Not set"}
                href="/app/settings?section=targets"
              />
              <NavRow
                icon={Ruler}
                label="Height"
                value={effectiveHeightCm ? <Figure value={metric ? Math.round(effectiveHeightCm) : Math.round(effectiveHeightCm / 2.54)} unit={metric ? "cm" : "in"} /> : "Not set"}
                href="/app/settings?section=targets"
              />
            </div>
          </section>

          <section aria-labelledby="profile-account" className="min-w-0">
            <h2 id="profile-account" className="type-eyebrow mb-2 px-1.5 text-ink-muted">Account</h2>
            <div className="divide-y divide-hairline-soft overflow-hidden rounded-card border border-hairline bg-surface shadow-e2">
              <NavRow icon={Settings} label="All settings" href="/app/settings" />
              <NavRow icon={LogOut} label="Sign out" tone="danger" action onClick={requestSignOut} />
            </div>
          </section>
        </div>
      </div>
      {signOutSheet}
    </div>
  );
}

function ProfileTag({ children, attention = false }: { children: React.ReactNode; attention?: boolean }) {
  return (
    <li
      className={cn(
        "inline-flex min-h-8 items-center rounded-full border px-3 text-[13px] font-bold",
        attention ? "border-accent-200 bg-accent-50 text-accent-700" : "border-hairline-strong bg-surface text-ink",
      )}
    >
      {children}
    </li>
  );
}

function Figure({ value, unit }: { value: number | string; unit: string }) {
  return (
    <span className="whitespace-nowrap text-ink">
      <span className="type-figure text-[19px]">{value}</span>{" "}
      <span className="font-heading text-[13px] text-ink-muted">{unit}</span>
    </span>
  );
}

/**
 * Calorie ring, gram targets and the share of calories (4/4/9 kcal per gram).
 * The split comes from the targets themselves; there is no separate series.
 */
function TargetSummary({
  calories,
  protein,
  carbs,
  fat,
}: {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}) {
  const split = macroSplit(protein, carbs, fat);
  const macros = [
    { label: "Protein", grams: protein, tone: toneStyles[toneFor("protein")] },
    { label: "Carbs", grams: carbs, tone: toneStyles[toneFor("carbs")] },
    { label: "Fat", grams: fat, tone: toneStyles[toneFor("fat")] },
  ];
  return (
    <div>
      <div className="flex min-w-0 items-center gap-4 sm:gap-6">
        <Ring value={calories} target={calories} label={`Daily calorie target ${calories} kcal`} className="size-26 shrink-0 sm:size-28">
          <span className="type-figure text-[24px] leading-none text-ink">{calories.toLocaleString("en-US")}</span>
          <span className="mt-1 text-[11px] font-semibold text-ink-muted">kcal a day</span>
        </Ring>
        <dl className="min-w-0 flex-1 space-y-2">
          {macros.map((macro) => (
            <div key={macro.label} className="flex min-w-0 items-baseline justify-between gap-2">
              <dt className="flex min-w-0 items-center gap-2 text-[15px] font-semibold text-ink">
                <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", macro.tone.dot)} />
                {macro.label}
              </dt>
              <dd className="shrink-0 text-ink">
                <span className="type-figure text-[19px]">{macro.grams}</span>{" "}
                <span className="font-heading text-[13px] text-ink-muted">g</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
      {split && (
        <div className="mt-4">
          <div
            role="img"
            aria-label={`Calorie split: ${split[0]}% protein, ${split[1]}% carbs, ${split[2]}% fat.`}
            className="flex h-2 gap-1"
          >
            {macros.map((macro, index) => (
              <span
                key={macro.label}
                className="min-w-1 rounded-full"
                style={{ width: `${split[index]}%`, backgroundColor: macro.tone.meter }}
              />
            ))}
          </div>
          <div aria-hidden="true" className="mt-1.5 flex justify-between text-xs text-ink-muted">
            <span>{split[0]}% protein</span>
            <span>{split[1]}% carbs</span>
            <span>{split[2]}% fat</span>
          </div>
        </div>
      )}
    </div>
  );
}

function macroSplit(protein: number, carbs: number, fat: number): [number, number, number] | null {
  const kcal = [protein * 4, carbs * 4, fat * 9];
  const total = kcal[0] + kcal[1] + kcal[2];
  if (total <= 0) return null;
  const [p, c] = kcal.map((value) => Math.round((value / total) * 100));
  return [p, c, 100 - p - c];
}

function formatGoal(goal: string): string {
  return goalLabel(goal) ?? goal;
}

function formatActivity(level: string): string {
  const map: Record<string, string> = {
    sedentary: "Mostly seated",
    light: "Lightly active",
    moderate: "Moderately active",
    active: "Active",
    very_active: "Very active",
  };
  return map[level] || level;
}
