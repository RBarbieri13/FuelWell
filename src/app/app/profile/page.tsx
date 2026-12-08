import { resolveAppIdentity } from "@/lib/app-identity";
import { ProfileClient } from "./profile-client";
import { getPreviewDay } from "@/lib/preview-session";
import { serverPreviewKind } from "@/lib/server-preview-kind";
import { DashboardRetryButton } from "../dashboard/dashboard-client";

// PostgREST reports a missing row through .single() as PGRST116: a new account, not a failed read.
const NO_ROW = "PGRST116";

export default async function ProfilePage() {
  const identity = await resolveAppIdentity();
  if (identity.mode === "preview") {
    const sample = getPreviewDay(await serverPreviewKind(identity.mode));
    return (
      <ProfileClient
        email={sample.user.email}
        displayName={sample.user.displayName}
        calorieTarget={sample.targets.calories}
        proteinTarget={sample.targets.protein}
        carbsTarget={sample.targets.carbs}
        fatTarget={sample.targets.fat}
        goal={sample.user.goal}
        activityLevel={sample.user.activityLevel}
        weightKg={sample.user.weightKg}
        heightCm={sample.user.heightCm}
        onboardingComplete
        isPreview
      />
    );
  }

  const { supabase, user } = identity;

  const { data: profile, error } = await supabase
    .from("profiles")
    .select(
      "display_name, calorie_target, protein_target, carbs_target, fat_target, goal, activity_level, weight_kg, height_cm, onboarding_complete"
    )
    .eq("id", user.id)
    .single();

  if (error && error.code !== NO_ROW) {
    return (
      <div className="px-4 pt-2 md:px-9 md:py-8">
        <main className="max-w-[680px]">
          <h1 className="type-display text-ink">Profile is unavailable</h1>
          <p className="mt-1.5 text-sm leading-normal text-ink-muted" role="alert">
            We could not load your profile, so none of it is shown. Nothing was changed.
          </p>
          <DashboardRetryButton />
        </main>
      </div>
    );
  }

  return (
    <ProfileClient
      email={user?.email ?? ""}
      displayName={profile?.display_name ?? ""}
      calorieTarget={profile?.calorie_target ?? 2000}
      proteinTarget={profile?.protein_target ?? 150}
      carbsTarget={profile?.carbs_target ?? 250}
      fatTarget={profile?.fat_target ?? 65}
      goal={profile?.goal ?? "maintain"}
      activityLevel={profile?.activity_level ?? "moderate"}
      weightKg={profile?.weight_kg ?? null}
      heightCm={profile?.height_cm ?? null}
      onboardingComplete={profile?.onboarding_complete ?? false}
      isPreview={false}
    />
  );
}
