import { DEFAULT_TARGETS, SAMPLE_MEALS, SAMPLE_TARGETS, sumMeals, type MealRecord } from "@/lib/fuelwell-data";

export const SAMPLE_USER = {
  id: "fuelwell-preview-user",
  email: "preview@fuelwell.local",
  displayName: "Alex Preview",
  goal: "lose",
  activityLevel: "moderate",
  dietaryPreference: "none",
  allergies: ["Shellfish"],
  weightKg: 82,
  heightCm: 180,
};

const TRUTHY = new Set(["true", "1", "yes", "on"]);

export function hasSupabaseConfig() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

export function isPreviewHost(host?: string | null) {
  if (process.env.VERCEL_ENV === "production") return false;
  const development = process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test";
  if (process.env.VERCEL_ENV === "preview") {
    return TRUTHY.has((process.env.FUELWELL_PREVIEW_MODE ?? "").toLowerCase());
  }
  if (!development || !host) return false;
  const localHost = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::([0-9]{1,5}))?$/i.exec(host);
  return localHost !== null && (!localHost[1] || Number(localHost[1]) <= 65535);
}

export function getSampleDay() {
  return {
    user: SAMPLE_USER,
    targets: SAMPLE_TARGETS,
    meals: SAMPLE_MEALS,
    totals: sumMeals(SAMPLE_MEALS),
  };
}

const NO_MEALS: MealRecord[] = [];

/**
 * The server's preview day for the kind the preview cookie names. A new preview
 * user gets no sample meal, target, weight or name: their setup answers live on
 * the device, which fills them in after hydration.
 */
export function getPreviewDay(kind: "new-user" | "sample" | null) {
  if (kind !== "new-user") return getSampleDay();
  return {
    user: {
      ...SAMPLE_USER,
      displayName: "",
      allergies: [] as string[],
      weightKg: null,
      heightCm: null,
    },
    targets: DEFAULT_TARGETS,
    meals: NO_MEALS,
    totals: sumMeals(NO_MEALS),
  };
}
