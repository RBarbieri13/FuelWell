import { resolveAppIdentity } from "@/lib/app-identity";
import { ProfileClient } from "./profile-client";
import { getSampleDay } from "@/lib/preview-session";
import { Card } from "@/components/ui/card";
import { DashboardRetryButton } from "../dashboard/dashboard-client";

// PostgREST reports a missing row through .single() as PGRST116: a new account, not a failed read.
const NO_ROW = "PGRST116";

export default async function ProfilePage() {
  const identity = await resolveAppIdentity();
  if (identity.mode === "preview") {
    const sample = getSampleDay();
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
      <div className="fw-app-surface min-h-full">
        <main className="fw-page-inner py-8">
          <Card className="mx-auto max-w-2xl p-6 text-center md:p-10">
            <h1 className="fw-heading text-xl md:text-2xl">Profile is unavailable</h1>
            <p className="fw-muted mx-auto mt-2 max-w-md text-sm md:text-base" role="alert">
              We could not load your profile, so none of it is shown. Nothing was changed.
            </p>
            <DashboardRetryButton />
          </Card>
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
