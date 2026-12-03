import { meteredProviderCall } from "@/lib/coach/paid-usage";
import {
  createCoachProviderClient,
  providerModelId,
  resolveCoachProviderConfig,
} from "@/lib/coach/provider-client";
import { classifyProviderError, type ProviderFailureClass } from "@/lib/coach/provider-health";

export type LivePreflightCheck = {
  id: string;
  label: string;
  state: "pass" | "fail";
  detail: string;
  failureClass?: ProviderFailureClass;
};

export type LiveLaunchPreflight = {
  liveReady: boolean;
  liveChecks: LivePreflightCheck[];
};

const REQUIRED_TABLES = [
  "profiles",
  "meals",
  "workout_sessions",
  "grocery_lists",
  "body_log_entries",
  "goal_plans",
  "integration_daily_summaries",
  "daily_goal_contexts",
  "coach_conversations",
  "coach_messages",
  "coach_usage",
  "coach_audit",
] as const;

const SERVER_TABLES = [
  "coach_knowledge_bases", "coach_confirmation_uses", "coach_action_revisions",
  "coach_billing_plans", "coach_billing_members", "coach_provider_rates", "coach_usage_reservations",
  "release_probe_observations",
] as const;

type Dependencies = {
  billingUserId?: string;
  fetcher?: typeof fetch;
  probeProvider?: () => Promise<void>;
  env?: Record<string, string | undefined>;
};

async function defaultProviderProbe(env: Record<string, string | undefined>, userId?: string) {
  if (!userId) throw new Error("missing_probe_billing_identity");
  const config = resolveCoachProviderConfig(env);
  if (!config) throw new Error("missing_provider_config");

  const client = createCoachProviderClient(config);
  const model = providerModelId(config, "claude-haiku-4-5");
  await meteredProviderCall(userId, "preflight", model, 16, 0, (requestOptions) => client.messages.create(
    {
      model,
      max_tokens: 16,
      messages: [{ role: "user", content: "Reply OK" }],
    },
    { ...requestOptions, timeout: 15_000 },
  ));
}

export async function getLiveLaunchPreflight(
  dependencies: Dependencies = {},
): Promise<LiveLaunchPreflight> {
  const env = dependencies.env ?? process.env;
  const fetcher = dependencies.fetcher ?? fetch;
  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, "");
  const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  const serverKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const tables = [
    ...REQUIRED_TABLES.map(table => ({ table, key: anonKey })),
    ...SERVER_TABLES.map(table => ({ table, key: serverKey })),
  ];
  const schemaChecks = await Promise.all(tables.map(async ({ table, key }) => {
    if (!supabaseUrl || !key) {
      return {
        id: `live-table-${table}`,
        label: `${table} table`,
        state: "fail" as const,
        detail: "Supabase runtime configuration is missing.",
      };
    }

    try {
      const response = await fetcher(
        `${supabaseUrl}/rest/v1/${table}?select=*&limit=0`,
        {
          method: "HEAD",
          redirect: "error",
          headers: {
            apikey: key,
            ...(key.startsWith("sb_") ? {} : { Authorization: `Bearer ${key}` }),
            Accept: "application/json",
          },
          cache: "no-store",
          signal: AbortSignal.timeout(10_000),
        },
      );
      return {
        id: `live-table-${table}`,
        label: `${table} table`,
        state: response.ok ? "pass" as const : "fail" as const,
        detail: response.ok
          ? "The Data API answered a schema check without returning records."
          : `The live Data API returned HTTP ${response.status}.`,
      };
    } catch {
      return {
        id: `live-table-${table}`,
        label: `${table} table`,
        state: "fail" as const,
        detail: "The live Data API could not be reached.",
      };
    }
  }));

  if (schemaChecks.some(check => check.state === "fail")) {
    return {
      liveReady: false,
      liveChecks: [...schemaChecks, {
        id: "live-coach-provider", label: "Live Coach provider",
        state: "fail", detail: "Provider check deferred until database prerequisites pass.",
      }],
    };
  }

  let providerCheck: LivePreflightCheck;
  try {
    await (dependencies.probeProvider ?? (() => defaultProviderProbe(env, dependencies.billingUserId)))();
    providerCheck = {
      id: "live-coach-provider",
      label: "Live Coach provider",
      state: "pass",
      detail: "The configured Coach provider completed a real minimal inference request.",
    };
  } catch (error) {
    const failureClass = classifyProviderError(error);
    providerCheck = {
      id: "live-coach-provider",
      label: "Live Coach provider",
      state: "fail",
      detail: `The provider probe failed (${failureClass}).`, failureClass,
    };
  }

  const liveChecks = [...schemaChecks, providerCheck];
  return {
    liveReady: liveChecks.every((check) => check.state === "pass"),
    liveChecks,
  };
}
