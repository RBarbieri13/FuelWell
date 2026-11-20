import { isPreviewSuite } from "./suites";
import { appendFileSync } from "node:fs";

function blocked(reason: string): never {
  const status = "BLOCKED — " + reason;
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, status + "\n");
  }
  throw new Error(status);
}

export default async function suiteSetup() {
  const suite = process.env.FUELWELL_TEST_SUITE ?? "preview";
  const base = process.env.FUELWELL_PLAYWRIGHT_BASE_URL;
  if (isPreviewSuite(suite)) {
    if (base && !["localhost", "127.0.0.1", "[::1]"].includes(new URL(base).hostname)) {
      blocked("Credential-free suites run against a loopback review instance.");
    }
    return;
  }

  if (!base || !process.env.FUELWELL_UI_TEST_EMAIL || !process.env.FUELWELL_UI_TEST_PASSWORD) {
    blocked("Set a dedicated test account and FUELWELL_PLAYWRIGHT_BASE_URL for the " + suite + " suite.");
  }
  if (suite === "staging" && process.env.FUELWELL_RUN_LIVE_COACH_BENCHMARK === "1") {
    blocked("The staging suite uses fixture Coach turns. Unset the live benchmark flag.");
  }
  if (suite !== "live") return;
  const response = await fetch(new URL("/api/coach/provider-health", base), {
    signal: AbortSignal.timeout(10000),
  }).catch(() => null);
  const health = response?.ok ? await response.json().catch(() => null) : null;
  if (health?.configured !== true) {
    blocked("The target did not report a configured Coach provider. Check its Gateway or direct provider configuration.");
  }
}
