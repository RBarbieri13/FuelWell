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
  // Pages that read no daily_logs row pass only the profile read.
  logResult: ReadResult<DailyLogTotals> = { data: null, error: null },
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

// Garmin is optional, so its read error is reported to onError and handed to
// the strict loader as no row; passed through, it would blank all of Today.
function optionalGarmin(supabase: SupabaseClient, onError: () => void): SupabaseClient {
  const quiet = <T extends object>(target: T): T => new Proxy(target, {
    get(object, key) {
      const value = Reflect.get(object, key);
      if (typeof value !== "function") return value;
      if (key === "then") {
        return (resolve: (result: unknown) => unknown, reject: (reason: unknown) => unknown) =>
          value.call(object, (result: ReadResult<unknown>) => {
            if (!result.error) return resolve(result);
            onError();
            return resolve({ ...result, data: null, error: null });
          }, reject);
      }
      return (...args: unknown[]) => {
        const next = value.apply(object, args);
        return next && typeof next === "object" ? quiet(next) : next;
      };
    },
  });
  return new Proxy(supabase, {
    get(client, key) {
      if (key !== "from") return Reflect.get(client, key);
      return (table: string) => table === "integration_daily_summaries" ? quiet(client.from(table)) : client.from(table);
    },
  });
}

// A goal_plans read error must not fall back to profile targets; a missing
// active plan still does, because that read succeeds with no row.
export async function loadDashboardGoalContext(
  supabase: SupabaseClient,
  input: Omit<Parameters<typeof loadServerDailyGoalContext>[1], "requireSuccessfulReads">,
) {
  // Widened so the callback's reassignment is not narrowed away from the result type.
  let garmin = "available" as "available" | "unavailable";
  try {
    const goalContext = await loadServerDailyGoalContext(
      optionalGarmin(supabase, () => { garmin = "unavailable"; }),
      { ...input, requireSuccessfulReads: true },
    );
    return { unavailable: false as const, goalContext, garmin };
  } catch {
    return { unavailable: true as const };
  }
}
