import { isPreviewSuite, suites } from "./tests/helpers/suites";
import { defineConfig, devices } from "@playwright/test";

const candidateBaseURL = process.env.FUELWELL_PLAYWRIGHT_BASE_URL;
const browserChannel = process.env.FUELWELL_PLAYWRIGHT_BROWSER_CHANNEL;
const includeMobileWebKit = process.env.FUELWELL_PLAYWRIGHT_MOBILE_WEBKIT === "1";
const serverCommand = process.env.FUELWELL_PLAYWRIGHT_SERVER_COMMAND ?? "npm run dev";
const serverPort = process.env.FUELWELL_PLAYWRIGHT_PORT ?? "3000";
const localBaseURL = `http://localhost:${serverPort}`;
const reuseExistingServer = process.env.FUELWELL_PLAYWRIGHT_REUSE_SERVER !== "0";

const suite = process.env.FUELWELL_TEST_SUITE ?? "preview";
if (!Object.hasOwn(suites, suite)) throw new Error("Unknown FUELWELL_TEST_SUITE: " + suite);
const startPreviewServer = isPreviewSuite(suite);

export default defineConfig({
  testDir: "./tests",
  // Vitest owns tests/unit/**/*.test.ts; Playwright only collects specs.
  testMatch: suites[suite].map(name => "**/" + name + ".spec.ts"),
  grep: suite === "live" ? /@live|TestFlight live Coach/ : undefined,
  grepInvert: suite === "mock" ? /@live/ : undefined,
  globalSetup: "./tests/helpers/suite-setup.ts",
  expect: { toHaveScreenshot: { pathTemplate: "{testDir}/{testFilePath}-snapshots/{arg}-{projectName}{ext}" } },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [["list"]],
  outputDir: process.env.FUELWELL_PLAYWRIGHT_OUTPUT_DIR ?? "test-results",
  preserveOutput: process.env.FUELWELL_PLAYWRIGHT_OUTPUT_DIR ? "always" : "failures-only",
  use: {
    baseURL: candidateBaseURL ?? localBaseURL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        ...(browserChannel ? { channel: browserChannel } : {}),
      },
    },
    ...(includeMobileWebKit
      ? [
          {
            name: "mobile-webkit",
            use: {
              ...devices["iPhone 13"],
            },
          },
        ]
      : []),
  ],
  webServer: !startPreviewServer || candidateBaseURL
    ? undefined
    : {
        command: serverCommand,
        env: { VERCEL_ENV: "preview", FUELWELL_PREVIEW_MODE: "1" },
        url: localBaseURL,
        reuseExistingServer,
        timeout: 120_000,
      },
});
