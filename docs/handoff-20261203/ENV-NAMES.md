# Configuration: names only
VERIFIED NOW: this is a static inventory of literal references in candidate source, workflow files, operator scripts and examples, not an assertion that a value exists. Optional flags, CI variables and script locals are included so they are not mistaken for missing app secrets. The maintained docs/ENVIRONMENT.md distinguishes required, optional and derived values. Dynamic lookups are not always enumerable. None of the secret stores were exported.
VERIFIED NOW: local owner file /Users/robert.barbieri/.fuelwell/apple-testflight.env contains signing configuration; /Users/robert.barbieri/.fuelwell/supabase-staging.env contains a URL/anon-key pair only. Neither is a production env file. The git checkout has no tracked production dotenv. Which current secret version backs each hosted runtime: unknown; inspect provider configuration names and scopes without copying values. No provider secret is needed for the fixture suites.
| Name | Where to resolve it | Example reference |
|---|---|---|
| `ACCOUNT_DELETE_CONFIRMATION_SECRET` | Web server / AI or security owner; hosting environment, not iOS | `.env.local.example` |
| `AI_GATEWAY_API_KEY` | Web server / AI or security owner; hosting environment, not iOS | `.env.local.example` |
| `ANTHROPIC_API_KEY` | Web server / AI or security owner; hosting environment, not iOS | `.env.local.example` |
| `ANTHROPIC_DAILY_BUDGET_USD` | Web server / AI or security owner; hosting environment, not iOS | `src/lib/coach/cost.ts` |
| `ANTHROPIC_HARD_KILL_USD` | Web server / AI or security owner; hosting environment, not iOS | `src/lib/coach/cost.ts` |
| `ASC_ISSUER_ID` | Apple/signing owners; protected CI or local Apple env | `ios/fastlane/Fastfile` |
| `ASC_KEY_ID` | Apple/signing owners; protected CI or local Apple env | `ios/fastlane/Fastfile` |
| `ASC_KEY_P8_BASE64` | Apple/signing owners; protected CI or local Apple env | `ios/fastlane/Fastfile` |
| `COACH_ALLOW_DIRECT_ANTHROPIC` | Web server / AI or security owner; hosting environment, not iOS | `docs/ENVIRONMENT.md` |
| `COACH_CONFIRMATION_SECRET` | Web server / AI or security owner; hosting environment, not iOS | `.env.local.example` |
| `COACH_ENABLE_WEB_SEARCH` | Web server / AI or security owner; hosting environment, not iOS | `src/app/api/coach/turn/route.ts` |
| `COACH_GATEWAY_FALLBACK_MODELS` | Web server / AI or security owner; hosting environment, not iOS | `src/lib/coach/provider-client.ts` |
| `COACH_MODEL` | Web server / AI or security owner; hosting environment, not iOS | `src/app/api/coach/turn/route.ts` |
| `COACH_PREFER_DIRECT_ANTHROPIC` | Web server / AI or security owner; hosting environment, not iOS | `docs/ENVIRONMENT.md` |
| `COACH_VERIFY_SMOKE` | Web server / AI or security owner; hosting environment, not iOS | `scripts/verify-coach-engine.mjs` |
| `CODE_SIGNING_ALLOWED` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/release/test-ios-candidate-ui.sh` |
| `DASHBOARD_PASSWORD` | Separate build dashboard environment; see its README | `tools/build-dashboard/lib/access.ts` |
| `DASHBOARD_USER` | Separate build dashboard environment; see its README | `tools/build-dashboard/lib/access.ts` |
| `DESIGN_PATH` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `ios/scripts/generate-theme.sh` |
| `DEVELOPER_DIR` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/release/test-ios-candidate-ui.sh` |
| `ENV_FILE` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/operate/check-operate-readiness.sh` |
| `FEATURES_DIR` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `ios/scripts/check-feature-imports.sh` |
| `FLY_API_TOKEN` | Host/build identity or explicitly approved environment setting | `.github/workflows/deploy.yml` |
| `FLY_APP_NAME` | Host/build identity or explicitly approved environment setting | `src/app/api/signup/route.ts` |
| `FLY_IMAGE_REF` | Host/build identity or explicitly approved environment setting | `docs/ENVIRONMENT.md` |
| `FOUNDERS_EMAIL_CC` | Marketing owner; server-side host settings or verified mail provider | `src/lib/email.ts` |
| `FOUNDERS_EMAIL_FROM` | Marketing owner; server-side host settings or verified mail provider | `src/lib/email.ts` |
| `FOUNDERS_EMAIL_REPLY_TO` | Marketing owner; server-side host settings or verified mail provider | `src/lib/email.ts` |
| `FUELWELL_ANTHROPIC_PROXY_URL` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `ios/Packages/AnthropicClient/Sources/AnthropicClient/AnthropicClient.swift` |
| `FUELWELL_APPLE_ID` | Apple/signing owners; protected CI or local Apple env | `ios/fastlane/Appfile` |
| `FUELWELL_APPLE_TEAM_ID` | Apple/signing owners; protected CI or local Apple env | `ios/fastlane/Appfile` |
| `FUELWELL_APP_IDENTIFIER` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `ios/fastlane/Appfile` |
| `FUELWELL_APP_STORE_CONNECT_TEAM_ID` | Apple/signing owners; protected CI or local Apple env | `ios/fastlane/Appfile` |
| `FUELWELL_ARCHIVE_SHA256` | Host/build identity or explicitly approved environment setting | `docs/ENVIRONMENT.md` |
| `FUELWELL_ASC_ISSUER_ID` | Apple/signing owners; protected CI or local Apple env | `ios/fastlane/Fastfile` |
| `FUELWELL_ASC_KEY_ID` | Apple/signing owners; protected CI or local Apple env | `ios/fastlane/Fastfile` |
| `FUELWELL_ASC_KEY_P8_BASE64` | Apple/signing owners; protected CI or local Apple env | `ios/fastlane/Fastfile` |
| `FUELWELL_BUILD_NUMBER` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `ios/fastlane/Fastfile` |
| `FUELWELL_BUNDLE_ID` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/simulator-live/rebuild-and-launch.sh` |
| `FUELWELL_CANDIDATE_DEPLOYMENT_ID` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `ios/fastlane/Fastfile` |
| `FUELWELL_CANDIDATE_ENVIRONMENT` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `ios/fastlane/Fastfile` |
| `FUELWELL_CANDIDATE_GIT_SHA` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `ios/fastlane/Fastfile` |
| `FUELWELL_CANDIDATE_URL` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/release/test-ios-candidate-ui.sh` |
| `FUELWELL_COMPILED_GIT_SHA` | Host/build identity or explicitly approved environment setting | `src/lib/release-manifest.ts` |
| `FUELWELL_COVERAGE_FLOOR_PERCENT` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/release/check-coverage-floor.sh` |
| `FUELWELL_DERIVED_DATA_PATH` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/simulator-live/rebuild-and-launch.sh` |
| `FUELWELL_EXPECTED_DEPLOYMENT_ID` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/release/test-ios-candidate-ui.sh` |
| `FUELWELL_EXPECTED_DEPLOYMENT_URL` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/release/test-ios-candidate-ui.sh` |
| `FUELWELL_EXPECTED_ENVIRONMENT` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/release/test-ios-candidate-ui.sh` |
| `FUELWELL_EXPECTED_GIT_SHA` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/release/test-ios-candidate-ui.sh` |
| `FUELWELL_EXPECTED_PACKAGE_VERSION` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/release/test-ios-candidate-ui.sh` |
| `FUELWELL_FOUNDING100_PRICE_ID` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/release/check-phase7-founding100.sh` |
| `FUELWELL_LIVE_BRANCH` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/simulator-live/watch-main.sh` |
| `FUELWELL_LIVE_ROOT` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/simulator-live/watch-main.sh` |
| `FUELWELL_MATCH_GIT_URL` | Apple/signing owners; protected CI or local Apple env | `ios/fastlane/Matchfile` |
| `FUELWELL_MATCH_READONLY` | Apple/signing owners; protected CI or local Apple env | `ios/fastlane/Matchfile` |
| `FUELWELL_MOBILE_OVERFLOW_RESULT_PATH` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/release/test-ios-candidate-ui.sh` |
| `FUELWELL_PLAYWRIGHT_BASE_URL` | QA runner / protected staging environment; synthetic accounts only | `playwright.config.ts` |
| `FUELWELL_PLAYWRIGHT_BROWSER_CHANNEL` | QA runner / protected staging environment; synthetic accounts only | `playwright.config.ts` |
| `FUELWELL_PLAYWRIGHT_MOBILE_WEBKIT` | QA runner / protected staging environment; synthetic accounts only | `playwright.config.ts` |
| `FUELWELL_PLAYWRIGHT_OUTPUT_DIR` | QA runner / protected staging environment; synthetic accounts only | `playwright.config.ts` |
| `FUELWELL_PLAYWRIGHT_PORT` | QA runner / protected staging environment; synthetic accounts only | `playwright.config.ts` |
| `FUELWELL_PLAYWRIGHT_REUSE_SERVER` | QA runner / protected staging environment; synthetic accounts only | `playwright.config.ts` |
| `FUELWELL_PLAYWRIGHT_SERVER_COMMAND` | QA runner / protected staging environment; synthetic accounts only | `playwright.config.ts` |
| `FUELWELL_POSTHOG_API_KEY` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/operate/check-operate-readiness.sh` |
| `FUELWELL_PREVIEW_MODE` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `src/lib/preview-session.ts` |
| `FUELWELL_RELEASE_GIT_SHA` | Host/build identity or explicitly approved environment setting | `docs/ENVIRONMENT.md` |
| `FUELWELL_RELEASE_SCHEMA_VERSION` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/release/test-ios-candidate-ui.sh` |
| `FUELWELL_RELEASE_TEST_DEVICE` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `.github/workflows/ios-testflight.yml` |
| `FUELWELL_RELEASE_TEST_DEVICES` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/release/test-ios-candidate-ui.sh` |
| `FUELWELL_REVENUECAT_API_KEY` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/release/check-phase7-founding100.sh` |
| `FUELWELL_RUN_LIVE_COACH_BENCHMARK` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tests/helpers/suite-setup.ts` |
| `FUELWELL_SCHEME` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/simulator-live/rebuild-and-launch.sh` |
| `FUELWELL_SCREENSHOT_ATTESTATION_KEY` | Apple/signing owners; protected CI or local Apple env | `tools/release/generate-app-store-readiness.mjs` |
| `FUELWELL_SENTRY_DSN` | Sentry project settings / protected release job; installed value unverified | `ios/Packages/CrashReporting/Sources/CrashReporting/CrashReporting.swift` |
| `FUELWELL_SHOT_INTERVAL_MS` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/simulator-live/server.js` |
| `FUELWELL_SIMULATOR_NAME` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/simulator-live/rebuild-and-launch.sh` |
| `FUELWELL_SNAPSHOT_IOS_VERSION` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `ios/fastlane/Fastfile` |
| `FUELWELL_STAGING_BASE_URL` | QA runner / protected staging environment; synthetic accounts only | `.github/workflows/web-staging.yml` |
| `FUELWELL_START_URL` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/release/test-ios-candidate-ui.sh` |
| `FUELWELL_SUPABASE_ACCESS_TOKEN` | Supabase owner / staging env or disposable PostgreSQL fixture; never publicize server credentials | `ios/Packages/SupabaseClient/Sources/SupabaseClient/SupabaseClient.swift` |
| `FUELWELL_SUPABASE_ALLOW_PRODUCTION_APPLY` | Supabase owner / staging env or disposable PostgreSQL fixture; never publicize server credentials | `tools/supabase/apply-migrations.sh` |
| `FUELWELL_SUPABASE_ANON_KEY` | Supabase owner / staging env or disposable PostgreSQL fixture; never publicize server credentials | `tools/operate/triage-feedback.js` |
| `FUELWELL_SUPABASE_DB_URL` | Supabase owner / staging env or disposable PostgreSQL fixture; never publicize server credentials | `tools/supabase/apply-migrations.sh` |
| `FUELWELL_SUPABASE_ENV_FILE` | Supabase owner / staging env or disposable PostgreSQL fixture; never publicize server credentials | `tools/operate/triage-feedback.js` |
| `FUELWELL_SUPABASE_MANIFEST_FILE` | Supabase owner / staging env or disposable PostgreSQL fixture; never publicize server credentials | `tools/supabase/apply-migrations.sh` |
| `FUELWELL_SUPABASE_MIGRATIONS_DIR` | Supabase owner / staging env or disposable PostgreSQL fixture; never publicize server credentials | `tools/supabase/apply-migrations.sh` |
| `FUELWELL_SUPABASE_SERVICE_ROLE_KEY` | Supabase owner / staging env or disposable PostgreSQL fixture; never publicize server credentials | `tools/operate/triage-feedback.js` |
| `FUELWELL_SUPABASE_TARGET` | Supabase owner / staging env or disposable PostgreSQL fixture; never publicize server credentials | `tools/supabase/apply-migrations.sh` |
| `FUELWELL_SUPABASE_URL` | Supabase owner / staging env or disposable PostgreSQL fixture; never publicize server credentials | `ios/fastlane/Fastfile` |
| `FUELWELL_TESTFLIGHT_CHANGELOG` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `ios/fastlane/Fastfile` |
| `FUELWELL_TESTFLIGHT_ENV_FILE` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/release/run-testflight-beta.sh` |
| `FUELWELL_TEST_SUITE` | QA runner / protected staging environment; synthetic accounts only | `playwright.config.ts` |
| `FUELWELL_UI_TEST_ALLOW_ANONYMOUS` | QA runner / protected staging environment; synthetic accounts only | `tools/release/test-ios-candidate-ui.sh` |
| `FUELWELL_UI_TEST_EMAIL` | QA runner / protected staging environment; synthetic accounts only | `.github/workflows/web-staging.yml` |
| `FUELWELL_UI_TEST_PASSWORD` | QA runner / protected staging environment; synthetic accounts only | `.github/workflows/web-staging.yml` |
| `FUELWELL_UI_TEST_RESULT_PATH` | QA runner / protected staging environment; synthetic accounts only | `tools/release/test-ios-candidate-ui.sh` |
| `FUELWELL_UI_TEST_SECOND_EMAIL` | QA runner / protected staging environment; synthetic accounts only | `.github/workflows/ios-testflight.yml` |
| `FUELWELL_UI_TEST_SECOND_PASSWORD` | QA runner / protected staging environment; synthetic accounts only | `.github/workflows/ios-testflight.yml` |
| `FUELWELL_WATCH_INTERVAL_SECONDS` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/simulator-live/watch-main.sh` |
| `FW_PLAN_PATH` | Separate build dashboard environment; see its README | `tools/build-dashboard/lib/config.ts` |
| `FW_REPO_BRANCH` | Separate build dashboard environment; see its README | `tools/build-dashboard/lib/config.ts` |
| `FW_REPO_NAME` | Separate build dashboard environment; see its README | `tools/build-dashboard/lib/config.ts` |
| `FW_REPO_OWNER` | Separate build dashboard environment; see its README | `tools/build-dashboard/lib/config.ts` |
| `GITHUB_RUN_ATTEMPT` | GitHub Actions or restricted dashboard integration | `ios/fastlane/Fastfile` |
| `GITHUB_RUN_ID` | GitHub Actions or restricted dashboard integration | `ios/fastlane/Fastfile` |
| `GITHUB_STEP_SUMMARY` | GitHub Actions or restricted dashboard integration | `tests/helpers/suite-setup.ts` |
| `GITHUB_TOKEN` | GitHub Actions or restricted dashboard integration | `tools/build-dashboard/lib/github.ts` |
| `HOME` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/operate/triage-feedback.js` |
| `HOST` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/simulator-live/server.js` |
| `IFS` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/release/test-ios-candidate-ui.sh` |
| `INFOPLIST_FILE` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/release/test-ios-candidate-ui.sh` |
| `IOS_ROOT` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `ios/scripts/generate-theme.sh` |
| `LAUNCH_PREFLIGHT_BILLING_USER_ID` | Web server / AI or security owner; hosting environment, not iOS | `.env.local.example` |
| `LAUNCH_PREFLIGHT_LIVE_SECRET` | Web server / AI or security owner; hosting environment, not iOS | `.env.local.example` |
| `MATCH_DEPLOY_KEY` | Apple/signing owners; protected CI or local Apple env | `.github/workflows/ios-testflight.yml` |
| `MATCH_PASSWORD` | Apple/signing owners; protected CI or local Apple env | `.github/workflows/ios-testflight.yml` |
| `NEXT_PUBLIC_APP_URL` | Host/build identity or explicitly approved environment setting | `src/app/layout.tsx` |
| `NEXT_PUBLIC_FUELWELL_PREVIEW_MODE` | Host/build identity or explicitly approved environment setting | `tests/unit/authenticated-storage-authority.test.ts` |
| `NEXT_PUBLIC_SITE_URL` | Host/build identity or explicitly approved environment setting | `src/app/layout.tsx` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase owner / staging env or disposable PostgreSQL fixture; never publicize server credentials | `.env.local.example` |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase owner / staging env or disposable PostgreSQL fixture; never publicize server credentials | `.env.local.example` |
| `NODE_ENV` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `src/lib/preview-session.ts` |
| `OUTPUT_PATH` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `ios/scripts/generate-theme.sh` |
| `PACKAGES_DIR` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `ios/scripts/check-feature-imports.sh` |
| `PHOTO_CLIENT_IP_HEADER` | Web server / AI or security owner; hosting environment, not iOS | `.env.local.example` |
| `PHOTO_LOGGING_ENABLED` | Web server / AI or security owner; hosting environment, not iOS | `src/lib/food/photo-estimate.ts` |
| `PHOTO_LOGGING_MODEL` | Web server / AI or security owner; hosting environment, not iOS | `src/lib/food/photo-estimate.ts` |
| `PHOTO_RATE_LIMIT_SECRET` | Web server / AI or security owner; hosting environment, not iOS | `.env.local.example` |
| `PORT` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/simulator-live/server.js` |
| `REPO_ROOT` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `ios/scripts/generate-theme.sh` |
| `RESEND_API_KEY` | Marketing owner; server-side host settings or verified mail provider | `src/lib/email.ts` |
| `ROOT_DIR` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/supabase/check-staging-schema.sh` |
| `SCRIPT_DIR` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `ios/scripts/generate-theme.sh` |
| `SENTRY_AUTH_TOKEN` | Sentry project settings / protected release job; installed value unverified | `ios/fastlane/Fastfile` |
| `SENTRY_ORG` | Sentry project settings / protected release job; installed value unverified | `ios/fastlane/Fastfile` |
| `SENTRY_PROJECT` | Sentry project settings / protected release job; installed value unverified | `ios/fastlane/Fastfile` |
| `SIMULATOR_DEVICE_NAME` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `ios/FuelWellUITests/SnapshotHelper.swift` |
| `SIMULATOR_HOST_HOME` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `ios/FuelWellUITests/SnapshotHelper.swift` |
| `STRICT` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `tools/operate/check-operate-readiness.sh` |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase owner / staging env or disposable PostgreSQL fixture; never publicize server credentials | `.env.local.example` |
| `THEME_PATH` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `ios/scripts/check-theme-drift.sh` |
| `TMP_DIR` | Operator, platform, test harness or script-local setting; see listed consumer (not necessarily a credential) | `ios/scripts/check-theme-drift.sh` |
| `VERCEL` | Host/build identity or explicitly approved environment setting | `next.config.ts` |
| `VERCEL_DEPLOYMENT_ID` | Host/build identity or explicitly approved environment setting | `docs/ENVIRONMENT.md` |
| `VERCEL_ENV` | Host/build identity or explicitly approved environment setting | `src/lib/preview-session.ts` |
| `VERCEL_GIT_COMMIT_SHA` | Host/build identity or explicitly approved environment setting | `docs/ENVIRONMENT.md` |
| `VERCEL_OIDC_TOKEN` | Host/build identity or explicitly approved environment setting | `docs/ENVIRONMENT.md` |
| `VERCEL_URL` | Host/build identity or explicitly approved environment setting | `docs/ENVIRONMENT.md` |
