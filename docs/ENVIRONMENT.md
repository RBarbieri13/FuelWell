# FuelWell environment reference

Use [.env.local.example](../.env.local.example) for the root web app. The credential-free unit suite runs with the example values unset. Each hosted environment has its own credentials. Keep server-only values out of browser bundles, logs, screenshots and release receipts.

## Web and provider runtime

| Variables | Owner and scope | Default or required behavior |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Database owner, public browser build and server | Dedicated project URL and publishable/anon key for signed-in use. Unset enables credential-free local sample testing. |
| `SUPABASE_SERVICE_ROLE_KEY` | Database owner, server secret | Unset disables administrative persistence, private release checks, metering and privileged marketing capture. |
| `COACH_CONFIRMATION_SECRET`, `ACCOUNT_DELETE_CONFIRMATION_SECRET` | Security owner, server secrets | Set independent high-entropy secrets for signed confirmations in each environment. |
| `FUELWELL_PREVIEW_MODE` | Web owner, server | Off by default. Enable explicitly for review on a nonproduction preview deployment. Development localhost can preview. |
| `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SITE_URL` | Web owner, public build | Set the canonical URL. First value wins, then site URL, then fuelwell-preview.vercel.app. This controls metadata. |
| `AI_GATEWAY_API_KEY`, `VERCEL_OIDC_TOKEN`, `ANTHROPIC_API_KEY` | AI owner or Vercel, server secrets | Resolver prefers an explicit gateway key, then Vercel OIDC. Direct Anthropic is available in development or with an explicit production override. Missing credentials disable inference. |
| `COACH_ALLOW_DIRECT_ANTHROPIC`, `COACH_PREFER_DIRECT_ANTHROPIC` | AI owner, server | Both default off. First permits direct Anthropic in Vercel production. Second selects it first if permitted and configured. |
| `COACH_MODEL`, `COACH_GATEWAY_FALLBACK_MODELS`, `COACH_ENABLE_WEB_SEARCH` | AI owner, server | Without overrides, the turn router selects Haiku or Sonnet, uses the provider’s built-in fallback list and enables search for relevant requests. Set approved comma-separated fallback IDs and database tariffs before use. |
| `ANTHROPIC_DAILY_BUDGET_USD`, `ANTHROPIC_HARD_KILL_USD` | Billing owner, server | Soft budget defaults to USD 5 and hard cap to USD 10. Durable shared-plan limits, model rates and member assignments also apply. An account outside every plan is refused. A plan marked `enrols_new_accounts` enrols each new account, so new sign-ups share that plan's rolling limit. No plan is marked by default. |
| `PHOTO_LOGGING_ENABLED`, `PHOTO_LOGGING_MODEL` | Product and AI owner, server | Off unless explicitly true. The default photo model is claude-haiku-4-5. |
| `PHOTO_CLIENT_IP_HEADER`, `PHOTO_RATE_LIMIT_SECRET` | Deployment and billing owners, server | Both default unset. Billed photo inference requires the trusted ingress to replace the designated header with one client IP, and a separate secret to HMAC the address before metering. Block direct access around that ingress. |
| `RESEND_API_KEY`, `FOUNDERS_EMAIL_FROM`, `FOUNDERS_EMAIL_REPLY_TO`, `FOUNDERS_EMAIL_CC` | Marketing owner, server | Key and approved sender enable delivery. Reply-to and comma-separated CC default to unset. Capture uses the database service-role credential. The limiter allows 20 per trusted caller per hour and three per recipient per hour. Vercel uses x-vercel-forwarded-for when VERCEL=1, Fly uses fly-client-ip with FLY_APP_NAME, and other hosts share a fallback bucket. |
| `LAUNCH_PREFLIGHT_BILLING_USER_ID`, `LAUNCH_PREFLIGHT_LIVE_SECRET` | Release and billing owner, server | Live checks require a designated billable user and either its verified bearer or the operator secret. Both default unset. |
| `FUELWELL_APPLE_TEAM_ID`, `FUELWELL_APP_IDENTIFIER` | Apple owner, web server and native signing | The universal-link response requires the team ID. Its default bundle ID is com.fuelwell.app. Supply the signed IDs for releases. |
| `NODE_ENV`, `VERCEL`, `VERCEL_ENV` | Framework or host | Platform-managed lifecycle and environment. Vercel release environments are preview or production. |
| `VERCEL_GIT_COMMIT_SHA`, `VERCEL_DEPLOYMENT_ID`, `VERCEL_URL` | Vercel deployment metadata | Use the provider’s source SHA, unique deployment ID and generated deployment hostname. A CLI build can supply the approved SHA using `FUELWELL_RELEASE_GIT_SHA`. |
| `FUELWELL_RELEASE_GIT_SHA`, `FUELWELL_ARCHIVE_SHA256`, `FUELWELL_COMPILED_GIT_SHA` | Release automation, build | SHA names reviewed source. Fly verifies the source archive digest. The Next build embeds the verified SHA. Missing build provenance makes the manifest unavailable. |
| `FLY_APP_NAME`, `FLY_IMAGE_REF`, `FLY_API_TOKEN` | Fly and deployment owner, runtime or deploy job | Fly supplies app/image identity. The token is a deploy-job secret. Neither identifier is an iOS release binding. |

## Native build and test runner

The [workflow](../.github/workflows/ios-testflight.yml) and [Fastlane file](../ios/fastlane/Fastfile) bind and sign the app. The Apple owner manages signing keys and App Store Connect access. Keep credentials in protected release environments.

| Variables | Scope and defaults |
| --- | --- |
| `FUELWELL_CANDIDATE_URL`, `FUELWELL_CANDIDATE_GIT_SHA`, `FUELWELL_CANDIDATE_DEPLOYMENT_ID`, `FUELWELL_CANDIDATE_ENVIRONMENT` | Release operator dispatch. Supply verified origin, full SHA, deployment ID and environment. Dispatch defaults the environment to preview. |
| `FUELWELL_UI_TEST_EMAIL`, `FUELWELL_UI_TEST_PASSWORD`, `FUELWELL_UI_TEST_SECOND_EMAIL`, `FUELWELL_UI_TEST_SECOND_PASSWORD` | Test account owner. Two distinct disposable accounts on the candidate backend. The first is the designated preflight operator. No defaults. |
| `FUELWELL_SUPABASE_URL`, `FUELWELL_SUPABASE_ANON_KEY` | Release operator. Local runner aliases used if the public Supabase pair is unset. |
| `FUELWELL_APPLE_ID`, `FUELWELL_APPLE_TEAM_ID`, `FUELWELL_APP_IDENTIFIER`, `FUELWELL_APP_STORE_CONNECT_TEAM_ID` | Apple owner. Required signing identities. The App Store Connect team override is optional and defaults to the API key provider. |
| `FUELWELL_MATCH_GIT_URL`, `MATCH_PASSWORD`, `MATCH_DEPLOY_KEY` | Apple owner. Signing repository, decryption secret and SSH key for CI. `FUELWELL_MATCH_READONLY` defaults true. |
| `FUELWELL_ASC_KEY_ID`, `FUELWELL_ASC_ISSUER_ID`, `FUELWELL_ASC_KEY_P8_BASE64` | Apple owner. API key identifiers and secret. Local aliases are `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8_BASE64`. |
| `FUELWELL_BUILD_NUMBER`, `FUELWELL_TESTFLIGHT_CHANGELOG` | Release operator. Defaults to UTC minute timestamp and “FuelWell pilot build.” Fastlane appends provenance fields. |
| `FUELWELL_RELEASE_TEST_DEVICE`, `FUELWELL_RELEASE_TEST_DEVICES` | QA owner. CI targets iPhone 17 for unit tests and iPhone 17e and iPhone 17 Pro Max for the candidate journeys. |
| `FUELWELL_UI_TEST_RESULT_PATH`, `FUELWELL_MOBILE_OVERFLOW_RESULT_PATH` | QA owner. Local result overrides default to directories under ios/build/reports. `FUELWELL_UI_TEST_ALLOW_ANONYMOUS=1` disqualifies a TestFlight candidate. |
| `FUELWELL_GATE_STAGE`, `FUELWELL_PREFLIGHT_PROBE_ID` | Release workflow. Selects one stage of the candidate gate (default `all`); the attest stage reads the web-core probe ID. |
| `FUELWELL_TESTFLIGHT_ENV_FILE`, `DEVELOPER_DIR`, `FUELWELL_SNAPSHOT_IOS_VERSION` | Mac operator. Local Fastlane env file defaults to ~/.fuelwell/apple-testflight.env. Xcode defaults to /Applications/Xcode.app/Contents/Developer for local verifier scripts. Snapshot runtime defaults to the installed runtime. |
| `FUELWELL_START_URL`, `FUELWELL_EXPECTED_PACKAGE_VERSION`, `FUELWELL_EXPECTED_GIT_SHA`, `FUELWELL_EXPECTED_DEPLOYMENT_ID`, `FUELWELL_EXPECTED_DEPLOYMENT_URL`, `FUELWELL_EXPECTED_ENVIRONMENT`, `FUELWELL_RELEASE_SCHEMA_VERSION` | Derived native build settings. Fastlane writes the verified candidate data and schema 1 to the binary. |
| `FUELWELL_SCREENSHOT_ATTESTATION_KEY`, `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` | Release owner, App Store lanes. A screenshot attestation requires its private signing key. Promotion selects a reviewed build. Sentry release tagging runs only if credentials are configured. |
| `FUELWELL_TEST_SUITE`, `FUELWELL_PLAYWRIGHT_BASE_URL`, `FUELWELL_PLAYWRIGHT_BROWSER_CHANNEL`, `FUELWELL_PLAYWRIGHT_MOBILE_WEBKIT`, `FUELWELL_PLAYWRIGHT_SERVER_COMMAND`, `FUELWELL_PLAYWRIGHT_PORT`, `FUELWELL_PLAYWRIGHT_REUSE_SERVER`, `FUELWELL_PLAYWRIGHT_OUTPUT_DIR` | QA owner, test process only. Defaults to preview, local server on port 3000, Chromium, WebKit off, npm run dev, server reuse enabled and test-results. Hosted suites require an explicit test origin. |

## Scripts, tools and test runners

These names are read by the repository's scripts, operator tools and test configuration, not by the deployed web app. Supply values only in the process that runs the tool. Never commit them.

| Variables | Owner and scope | Default or required behavior |
| --- | --- | --- |
| `CI` | CI provider, Playwright config | Set by GitHub Actions. When set, Playwright refuses committed `test.only`. Unset locally. |
| `GITHUB_STEP_SUMMARY` | CI provider, test setup helper | Set by GitHub Actions. When set, the suite status line is appended to the job summary. Unset locally, which skips it. |
| `COACH_VERIFY_SMOKE` | Coach owner, `scripts/verify-coach-engine.mjs` | Unset runs the credential-free checks only. `1` adds the smoke checks, as does the `--smoke` flag. |
| `FUELWELL_RUN_LIVE_COACH_BENCHMARK` | QA owner, test process only | Unset skips the live Coach benchmark. `1` runs it and needs a funded staging origin. Never set in the credential-free suites. |
| `FUELWELL_STAGING_BASE_URL` | QA owner, GitHub staging environment variable | No default. Read from the protected `staging` environment by the manual Web staging verification workflow and passed as the Playwright base URL. Supply a staging origin only. |
| `FUELWELL_SUPABASE_ENV_FILE` | Database owner, operator tools and the migration runner | Defaults to `~/.fuelwell/supabase-staging.env`. Names the local file that holds staging credentials. The file stays outside the repository. |
| `FUELWELL_SUPABASE_SERVICE_ROLE_KEY` | Database owner, operator tool `tools/operate/triage-feedback.js` | No default. Operator-only secret, read from the process or the env file above. Never place it in a browser bundle, log or receipt. |
| `FUELWELL_KILL_SWITCH_FLAG` | Database owner, `tools/supabase/kill-switch-drill.sh` | Defaults to `ai_meal_plan`. Names the `feature_flags` row the drill reads, or disables and restores in `drill` mode. Read from the process or the env file above. |
| `FUELWELL_SHOT_INTERVAL_MS` | Mac operator, `tools/simulator-live/server.js` | Defaults to 750 milliseconds between simulator screenshots. |
| `PORT`, `HOST` | Mac operator, `tools/simulator-live/server.js` | Default to 8787 and 127.0.0.1. Keep the host on loopback. |
| `HOME` | Operating system, operator tools | Platform-managed. Locates `~/.fuelwell/supabase-staging.env` in the staging evidence and feedback triage tools. |
| `NEXT_PUBLIC_FUELWELL_PREVIEW_MODE` | Web owner, unit test only | Not read by the app. A unit test clears it between cases so the storage-authority checks start clean. Use `FUELWELL_PREVIEW_MODE` above. |
| `DASHBOARD_USER`, `DASHBOARD_PASSWORD` | Dashboard owner, dashboard server secrets | Password has no default and gates access. User defaults to `fuelwell`. See [dashboard setup](../tools/build-dashboard/README.md). |
| `GITHUB_TOKEN` | Dashboard owner, dashboard server secret | Unset reads public data only. Use a read-scoped token. |
| `FW_REPO_OWNER`, `FW_REPO_NAME`, `FW_REPO_BRANCH`, `FW_PLAN_PATH` | Dashboard owner, dashboard server | Default to the project's own repository on its main branch. The plan path has no default. |
| `FUELWELL_APP_REVIEW_CONTACT_FIRST_NAME`, `FUELWELL_APP_REVIEW_CONTACT_LAST_NAME`, `FUELWELL_APP_REVIEW_CONTACT_EMAIL`, `FUELWELL_APP_REVIEW_CONTACT_PHONE` | Release owner, `tools/release/generate-app-store-readiness.mjs` | No default. Named by the `*Ref` fields in `tools/release/data/app-store-submission.json` and read by name. Unset values make the App Review contact gate a blocker. Set them outside the repository. |
| `FUELWELL_APP_REVIEW_DEMO_USERNAME`, `FUELWELL_APP_REVIEW_DEMO_PASSWORD` | Release owner, `tools/release/generate-app-store-readiness.mjs`, secret | No default. Named by the demo account `*Ref` fields in the same file. Unset values make the App Review demo account gate a blocker. Never commit or log them. |
| `FUELWELL_SUPABASE_TARGET` | Database owner, `tools/supabase/apply-migrations.sh` | `staging` or `production`. Defaults to `staging`. |
| `FUELWELL_SUPABASE_ALLOW_PRODUCTION_APPLY` | Database owner, `tools/supabase/apply-migrations.sh` | Unset. The runner refuses to apply to production unless it is `1`. |
| `FUELWELL_SUPABASE_MIGRATIONS_DIR`, `FUELWELL_SUPABASE_MANIFEST_FILE` | Database owner, `tools/supabase/apply-migrations.sh` | Default to `supabase/migrations` and `tools/supabase/data/migration-manifest.json` in the repository. |
| `FUELWELL_COVERAGE_FLOOR_PERCENT` | QA owner, `tools/release/check-coverage-floor.sh` | Defaults to 70. |
| `IOS_CI_DESTINATION` | QA owner, `tools/release/check-phase4-readiness.sh` | Defaults to the iPhone 17 simulator. |
| `FUELWELL_UI_TEST_ALLOW_ANONYMOUS` | QA owner, `tools/release/test-ios-candidate-ui.sh` | Defaults to `0`. `1` lets the UI tests run without accounts and disqualifies the run as a TestFlight candidate. |
| `FUELWELL_POSTHOG_API_KEY` | Product analytics owner, `tools/operate/check-operate-readiness.sh`, secret | No default. Only checked for presence. Unset reports the analytics check as blocked. |
| `FUELWELL_REVENUECAT_API_KEY`, `REVENUECAT_API_KEY`, `FUELWELL_FOUNDING100_PRICE_ID` | Billing owner, `tools/release/check-phase7-founding100.sh`, secret key | No defaults. Only checked for presence. Either key name satisfies the key check. Unset values report the check as blocked. |
| `FUELWELL_LIVE_ROOT`, `FUELWELL_LIVE_BRANCH`, `FUELWELL_WATCH_INTERVAL_SECONDS` | Mac operator, `tools/simulator-live/watch-main.sh` | Default to a `FuelWell-live` folder beside the source checkout, `main` and 60 seconds. |
| `FUELWELL_SIMULATOR_NAME`, `FUELWELL_SCHEME`, `FUELWELL_BUNDLE_ID`, `FUELWELL_DERIVED_DATA_PATH` | Mac operator, `tools/simulator-live/rebuild-and-launch.sh` | Default to iPhone 17, `FuelWellApp`, `com.fuelwell.app` and `/tmp/fuelwell-live-derived`. |

## Environments and migration targets

Each environment has its own database target and its own migration record. Hosted credentials are named in the sections above and never appear in the repository. The [migration manifest](SUPABASE-MIGRATION-MANIFEST.md) lists every reviewed migration and its checksum. The [migration runner](../tools/supabase/apply-migrations.sh) reads `supabase_migrations.schema_migrations` and refuses to apply when that table is missing or a checksum differs.

| Environment | Database target, by variable | Migration ledger source | Who applies migrations |
| --- | --- | --- | --- |
| Local fixture database | A throwaway Postgres 17 instance. No Supabase variable is read. The CI job `Apply migrations and check account isolation` and `tests/database` use `PG*` connection settings for a local test cluster. | None. The files in `supabase/migrations/` are replayed in name order and no `supabase_migrations.schema_migrations` table is created. | The developer or CI job, automatically, on every run. The instance is discarded. |
| Preview | `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` unset gives the credential-free sample mode. Which hosted project, if any, a preview deployment uses: not designated, owner decision. | Not applicable in sample mode. A hosted preview database: not designated, owner decision. | No one. Sample mode has no database. A hosted preview database: not designated, owner decision. |
| Staging | `FUELWELL_SUPABASE_DB_URL` with `FUELWELL_SUPABASE_TARGET=staging`, which is the runner default, plus the credentials in the file named by `FUELWELL_SUPABASE_ENV_FILE`. The staging project itself: not designated, owner decision. The FuelWell Supabase project read as inactive on 2026-12-03 in the [live services record](handoff-20261203/SERVICES.md). Re-check its status before any apply. | `supabase_migrations.schema_migrations` on the staging database. It must exist before the runner will continue. | The database owner, with `apply-migrations.sh plan` reviewed first. Which person holds that role for staging: not designated, owner decision. |
| Production | `FUELWELL_SUPABASE_DB_URL` with `FUELWELL_SUPABASE_TARGET=production`. The production project: not designated, owner decision. | `supabase_migrations.schema_migrations` on the production database, same rule as staging. | The database owner, only after the `founders_100` export and Robert's approval, then `FUELWELL_SUPABASE_ALLOW_PRODUCTION_APPLY=1`. The runner refuses production without it. |

For dashboard-specific variables and access ownership, see [dashboard setup](../tools/build-dashboard/README.md). For database apply variables, see the [runner’s usage](../tools/supabase/apply-migrations.sh). For specialized operator overrides, consult the invoked CLI’s help and its versioned source at the candidate SHA.
