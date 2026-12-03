# FuelWell release and rollback

## Shipping path and architecture decision

For this stabilization candidate, qualify the web-first product. A future migration to native screens requires a founder decision, a target dependency change, data-migration ownership and new on-device acceptance. Retain the native prototypes while that decision is pending.

| Surface | Current entry and acceptance |
| --- | --- |
| iOS launch and failure screen | The [app entry](../ios/FuelWellApp/Sources/FuelWellApp.swift) validates the six [binding fields](../ios/FuelWellApp/Sources/ReleaseManifest.swift) before opening the immutable origin. The [app target](../ios/project.yml) directly depends on DesignSystem. |
| Meals, plans, workouts, progress, groceries, settings and Coach | The [web app routes](../src/app/app) run inside WKWebView. Check actual sign-in, persistence, account switching and navigation in the candidate shell. Sample and mocked journeys carry separate evidence. |
| Browser handoff and sign-in | Same-origin navigations stay in the shell. Ordinary external links open outside it. The [native bridge](../ios/FuelWellApp/Sources/FuelWellWebView.swift) uses ASWebAuthenticationSession and maps its approved callback back to the bound origin. Verify OAuth cancellation, success, external handoff and history on a real iPhone. |
| Native-only packages | The SwiftUI tab hierarchy, HealthKit, native nutrition and subscription packages appear in the project graph. Their package tests qualify future native work. Inclusion in the shipping app requires a reachable screen, integration and device evidence. |

## Dated release register

Each row carries the date it was observed. Rows dated 2026-11-20 are historical observations, not current evidence. Nothing here is refreshed by a test; a test only checks that every row is dated and that no private mailbox link appears.

| Observed | Evidence | Interpretation |
| --- | --- | --- |
| 2026-11-20 (historical) | The [November 18 integration record](ALPHA-STABILIZATION.md) identifies GitHub main, the App Store branch and the earlier combined candidate. | Source and package versions identify code. A shipment additionally needs the provider release and build binding. |
| 2026-11-20 (historical) | Vercel’s deployment list returned `dpl_9xQ5jCFR2qMbAH4jWmPxqZbr8Mwu`, READY, created August 16. The listing supplied no SHA. On November 20 the immutable Vercel deployment, Vercel alias and Fly app manifest each returned FuelWell JSON with HTTP 503 and Cache-Control no-store. | No verified current immutable web candidate or rollback target. Record a new six-field manifest response from its generated origin alongside the deployment record. |
| 2026-11-20 (historical) | Apple’s invitation (owner’s mailbox, not linked) identifies 1.4.0 (202608120749) on August 12. The [August workflow](https://github.com/RBarbieri13/FuelWell/actions/runs/31574518323) was cancelled. The [July workflow](https://github.com/RBarbieri13/FuelWell/actions/runs/29476657493) succeeded. | Apple’s current build processing, group assignment, newest installable build and installation on a tester device remain unverified. |
| 2026-12-03 | Local acceptance evidence for the working tree is in [docs/trello-acceptance](trello-acceptance/): the acceptance ledger and per-card notes from local unit, build, database and simulator runs. | Local checks only. It does not replace a provider observation. |
| 2026-12-03 | Not observed: the hosted release manifest response and immutable deployment record, a current rollback target, App Store Connect build processing, group assignment and tester installation, real-iPhone OAuth and back-navigation, authenticated staging regression, and branch protection with a green pull request. | Each needs provider, Apple, device or GitHub access. Record a new dated row when it is observed. |

## Candidate verification

1. Record the repository, full source SHA, expected package version and intended deployment. For a Vercel Git build, the clean checkout must agree with the provider SHA. A CLI prebuild requires a clean checkout of the reviewed SHA and `FUELWELL_RELEASE_GIT_SHA` at build time. Match the preview or production target across build and publish. A remote archive must contain the expanded [commit stamp](../tools/release/source-commit.txt). The [build verifier](../tools/release/build-provenance.mjs) checks the source.
2. On the generated immutable deployment origin, request `/.well-known/fuelwell-release`. Require HTTP 200, schema 1, the package version and source SHA from the checkout, and the exact ID, origin and environment from Vercel. An HTTP 503 means a binding prerequisite failed. The [manifest route](../src/app/.well-known/fuelwell-release/route.ts) keeps the public response generic. The operator can inspect the matching deployment log. Fly schema 2 identifies its own app and image and cannot be used for the iOS binding.
3. Review the default branch’s [TestFlight workflow](../.github/workflows/ios-testflight.yml) and use its authorized manual dispatch only for an approved upload. A non-uploading Mac check can run [verify-release-binding.sh](../tools/release/verify-release-binding.sh) followed by [test-ios-candidate-ui.sh](../tools/release/test-ios-candidate-ui.sh) with the dedicated accounts and approved provider allowance. The latter performs live, metered checks and synthetic account writes. A full SHA must be reachable from an origin branch and match the native checkout.
4. Public health GETs only read existing evidence. An authorized preflight POST checks the database schema and performs one metered provider probe. It stores the sanitized result against deployment, built SHA and provider. After the two-account, browser and shell checks, the release operator attests that run’s probe ID. Missing, failed or two-hour-old evidence cannot qualify the workflow. The database owner must apply the [probe migration](../supabase/migrations/20261120121500_release_probe_observations.sql) to the approved environment first.
5. For an authorized upload, retain the workflow ID and `testflight-upload.json` artifact. In App Store Connect, inspect the app and platform, select the newest processed build available to the intended group, check its expiration and group assignment, and compare its What to Test markers against the receipt. Record version, build, upload time, Git SHA, all six manifest fields, group, device/OS and time of successful installation. Keep private account details out of the receipt.

## Rollback

Before promoting a candidate, record the previous working deployment’s immutable URL, ID, SHA, package version, environment, manifest HTTP status and associated installable build. Recheck that exact target from a tester device. The August deployment and invitation above lack the evidence required to name either as a rollback target. Hold promotion until a verified target is available. A web alias rollback updates web traffic only. An installed shell remains bound to its immutable origin and needs that artifact to remain available. Replacing or redistributing an iOS build is a separate release decision.
