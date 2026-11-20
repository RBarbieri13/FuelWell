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
| `ANTHROPIC_DAILY_BUDGET_USD`, `ANTHROPIC_HARD_KILL_USD` | Billing owner, server | Soft budget defaults to USD 5 and hard cap to USD 10. Durable shared-plan limits, model rates and member assignments also apply. |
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
| `FUELWELL_RELEASE_TEST_DEVICE`, `FUELWELL_RELEASE_TEST_DEVICES` | QA owner. CI targets iPhone 17 for unit tests and iPhone 16e and iPhone 17 Pro Max for the candidate journeys. |
| `FUELWELL_UI_TEST_RESULT_PATH`, `FUELWELL_MOBILE_OVERFLOW_RESULT_PATH` | QA owner. Local result overrides default to directories under ios/build/reports. `FUELWELL_UI_TEST_ALLOW_ANONYMOUS=1` disqualifies a TestFlight candidate. |
| `FUELWELL_TESTFLIGHT_ENV_FILE`, `DEVELOPER_DIR`, `FUELWELL_SNAPSHOT_IOS_VERSION` | Mac operator. Local Fastlane env file defaults to ~/.fuelwell/apple-testflight.env. Xcode defaults to /Applications/Xcode.app/Contents/Developer for local verifier scripts. Snapshot runtime defaults to the installed runtime. |
| `FUELWELL_START_URL`, `FUELWELL_EXPECTED_PACKAGE_VERSION`, `FUELWELL_EXPECTED_GIT_SHA`, `FUELWELL_EXPECTED_DEPLOYMENT_ID`, `FUELWELL_EXPECTED_DEPLOYMENT_URL`, `FUELWELL_EXPECTED_ENVIRONMENT`, `FUELWELL_RELEASE_SCHEMA_VERSION` | Derived native build settings. Fastlane writes the verified candidate data and schema 1 to the binary. |
| `FUELWELL_SCREENSHOT_ATTESTATION_KEY`, `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` | Release owner, App Store lanes. A screenshot attestation requires its private signing key. Promotion selects a reviewed build. Sentry release tagging runs only if credentials are configured. |
| `FUELWELL_TEST_SUITE`, `FUELWELL_PLAYWRIGHT_BASE_URL`, `FUELWELL_PLAYWRIGHT_BROWSER_CHANNEL`, `FUELWELL_PLAYWRIGHT_MOBILE_WEBKIT`, `FUELWELL_PLAYWRIGHT_SERVER_COMMAND`, `FUELWELL_PLAYWRIGHT_PORT`, `FUELWELL_PLAYWRIGHT_REUSE_SERVER`, `FUELWELL_PLAYWRIGHT_OUTPUT_DIR` | QA owner, test process only. Defaults to preview, local server on port 3000, Chromium, WebKit off, npm run dev, server reuse enabled and test-results. Hosted suites require an explicit test origin. |

For dashboard-specific variables and access ownership, see [dashboard setup](../tools/build-dashboard/README.md). For database apply variables, see the [runner’s usage](../tools/supabase/apply-migrations.sh). For specialized operator overrides, consult the invoked CLI’s help and its versioned source at the candidate SHA.
