import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_TARGETS } from "@/lib/fuelwell-data";
import { loadServerDailyGoalContext } from "@/lib/server-goal-context";

type ReadResult<Row> = { data: Row | null; error: { code?: string } | null };
type ProfileTargets = {
  calorie_target?: number | null; protein_target?: number | null;
  carbs_target?: number | null; fat_target?: number | null;
};
type DailyLogTotals = {
  calories_consumed?: number | null; protein_consumed?: number | null;
  carbs_consumed?: number | null; fat_consumed?: number | null;
};

// PostgREST reports a missing row through .single() as PGRST116. That is a new
// account without a profile, not a failed read.
const NO_ROW = "PGRST116";

export function resolveDashboardInputs<Profile extends ProfileTargets>(
  profileResult: ReadResult<Profile>,
  logResult: ReadResult<DailyLogTotals>,
) {
  if ((profileResult.error && profileResult.error.code !== NO_ROW) || logResult.error) {
    return { unavailable: true as const };
  }
  const profile = profileResult.data;
  const log = logResult.data;
  return {
    unavailable: false as const,
    profile,
    profileTargets: {
      calories: profile?.calorie_target ?? DEFAULT_TARGETS.calories,
      protein: profile?.protein_target ?? DEFAULT_TARGETS.protein,
      carbs: profile?.carbs_target ?? DEFAULT_TARGETS.carbs,
      fat: profile?.fat_target ?? DEFAULT_TARGETS.fat,
    },
    fallbackTotals: {
      calories: Number(log?.calories_consumed ?? 0),
      protein: Number(log?.protein_consumed ?? 0),
      carbs: Number(log?.carbs_consumed ?? 0),
      fat: Number(log?.fat_consumed ?? 0),
    },
  };
}

// A goal_plans read error must not fall back to profile targets; a missing
// active plan still does, because that read succeeds with no row.
export async function loadDashboardGoalContext(
  supabase: SupabaseClient,
  input: Omit<Parameters<typeof loadServerDailyGoalContext>[1], "requireSuccessfulReads">,
) {
  try {
    return { unavailable: false as const, goalContext: await loadServerDailyGoalContext(supabase, { ...input, requireSuccessfulReads: true }) };
  } catch {
    return { unavailable: true as const };
  }
}
