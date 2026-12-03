import { resolveAppIdentity } from "@/lib/app-identity";
import { getSampleDay } from "@/lib/preview-session";
import { SettingsClient } from "@/components/settings/settings-client";
import { Card } from "@/components/ui/card";
import { DashboardRetryButton } from "../dashboard/dashboard-client";
import packageMetadata from "../../../../package.json";

// Single source of truth: bump package.json to release the next version (1.4+).
const APP_VERSION = packageMetadata.version;

// PostgREST reports a missing row through .single() as PGRST116: a new account, not a failed read.
const NO_ROW = "PGRST116";

export default async function SettingsPage() {
  const identity = await resolveAppIdentity();
  if (identity.mode === "preview") {
    const sample = getSampleDay();
    return (
      <SettingsClient
        email={sample.user.email}
        displayName={sample.user.displayName}
        isPreview
        appVersion={APP_VERSION}
        initialIntakePreferences={undefined}
        initialProfileInputs={{
          dateOfBirth: "1988-05-01",
          gender: "other",
          heightIn: 71,
          weightLb: Math.round((sample.user.weightKg ?? 82) * 2.20462),
          activityLevel: "moderate",
          goal: "lose",
          dietaryPreference: sample.user.dietaryPreference,
          allergies: sample.user.allergies.join(", "),
          mealsPerDay: 3,
          experienceLevel: "intermediate",
        }}
      />
    );
  }

  const { supabase, user } = identity;

  const { data: profile, error } = user
    ? await supabase
        .from("profiles")
        .select("display_name, preferences_jsonb, date_of_birth, gender, height_cm, weight_kg, activity_level, goal, dietary_preference, allergies, meals_per_day, experience_level")
        .eq("id", user.id)
        .single()
    : { data: null, error: null };
  // The form fills fields it was not given with built-in defaults, so after a failed
  // read a Save would store those defaults over the member's answers.
  if (error && error.code !== NO_ROW) {
    return (
      <div className="fw-app-surface min-h-full">
        <main className="fw-page-inner py-8">
          <Card className="mx-auto max-w-2xl p-6 text-center md:p-10">
            <h1 className="fw-heading text-xl md:text-2xl">Settings are unavailable</h1>
            <p className="fw-muted mx-auto mt-2 max-w-md text-sm md:text-base" role="alert">
              We could not load your profile, so none of it is shown. Nothing was changed.
            </p>
            <DashboardRetryButton />
          </Card>
        </main>
      </div>
    );
  }
  const preferences = (profile?.preferences_jsonb ?? {}) as {
    onboarding?: Record<string, unknown>;
  };

  return (
    <SettingsClient
      email={user?.email ?? ""}
      displayName={profile?.display_name ?? ""}
      isPreview={false}
      appVersion={APP_VERSION}
      initialIntakePreferences={preferences.onboarding}
      initialProfileInputs={{
        dateOfBirth: profile?.date_of_birth ?? undefined,
        gender: profile?.gender ?? undefined,
        heightIn: profile?.height_cm ? Math.round(Number(profile.height_cm) / 2.54) : undefined,
        weightLb: profile?.weight_kg ? Math.round(Number(profile.weight_kg) * 2.20462) : undefined,
        activityLevel: profile?.activity_level ?? undefined,
        goal: profile?.goal ?? undefined,
        dietaryPreference: profile?.dietary_preference ?? undefined,
        allergies: Array.isArray(profile?.allergies) ? profile.allergies.join(", ") : "",
        mealsPerDay: profile?.meals_per_day ?? undefined,
        experienceLevel: profile?.experience_level ?? undefined,
      }}
    />
  );
}
