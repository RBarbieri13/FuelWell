# SEC-01 | Triage and upgrade vulnerable production dependencies

- Commit: 88e3dc8149cca07a07fa23ac00e728f9769c717f
- Account mode: none (no sign-in; simulator shell fixture and local unit tests only)

## Commands run
| Command | Result |
|---|---|
| `npx vitest run tests/unit/release-manifest.test.ts tests/unit/release-build-provenance.test.ts tests/unit/ci-release-gates.test.ts tests/unit/release-observations.test.ts tests/unit/release/` | 9 files, 87 tests passed |
| `npm run test:unit (W)` | 77 files, 586 tests passed |
| `npm run lint; npm run typecheck; npm run build (W)` | all exit 0 |
| `xcodebuild -project ios/FuelWellApp.xcodeproj -scheme FuelWellApp -configuration Debug -destination 'platform=iOS Simulator,name=iPhone 17' -derivedDataPath /private/tmp/fw-lane-7/DerivedData CODE_SIGNING_ALLOWED=NO build` | BUILD SUCCEEDED |
| `same, with -only-testing:FuelWellAppTests test` | TEST SUCCEEDED, 15 tests, 0 failures |
| `same, with -only-testing:FuelWellUITests/FuelWellCriticalPathUITests/{testExternalLinksAreRoutedOutsideTheFuelWellWebView, testNativeOAuthRequestLeavesTheEmbeddedWebView, testDeepLinkCallbackReturnsIntoTheBoundWebSession, testNativeBackControlReturnsThroughWebHistory} test` | TEST SUCCEEDED, 4 tests passed |
| `FUELWELL_RELEASE_TEST_DEVICE='iPhone 17' tools/release/verify-release-binding.sh` | PASS |
| `npm audit --omit=dev (W)` | 1 high (ws), 0 critical, exit 1 |
| `npm audit (W)` | 1 critical (cross-spawn, dev), 1 high (ws), exit 1 |
| `npm audit (tools/build-dashboard); npm audit (tools/pdf)` | 0 vulnerabilities; 0 critical, 0 high, 1 moderate, 2 low |
| `npx vitest run tests/unit/browser-suite-selection.test.ts tests/unit/ci-release-gates.test.ts` | 2 files, 17 tests passed |

Deliberate regressions (edited in W, reverted, `git status --short` empty afterwards): src/lib/release-manifest.ts SHA checks removed, 3 of 22 manifest tests failed; ios-testflight.yml SHA comparison replaced with `if false`, 2 CI-contract tests failed.

## Items
| ID | State | Evidence | Gap or unblocker |
|---|---|---|---|
| SEC-01.01 | gap | `npm audit --omit=dev` in W (2026-12-03): 1 high (ws 8.21.0, GHSA-37g9-w4hg-h9qr via @supabase/realtime-js), 0 critical, 0 moderate, 0 low, exit 1; `npm audit`: 1 critical (cross-spawn 7.0.6, GHSA-ghv9-86vm-4v8m, dev only via eslint), 1 high (ws), exit 1; 200 prod and 679 total entries; docs/DEPENDENCY-REVIEW.md register covers 16 baseline packages; its lock versions match package-lock.json (next 16.4.6, sharp 0.35.5, zod 4.6.7, postcss 8.5.23 prod, nanoid 3.3.20, source-map-js 1.2.2, vite 8.3.8 dev, browserslist 4.29.6 dev, js-yaml 4.3.2 dev, brace-expansion 1.1.22 and 5.0.13 dev) | Gap: Two advisories published since the 20 November triage (ws high, cross-spawn critical) have no triage or upgrade. |
| SEC-01.02 | verified | package.json dependencies and devDependencies contain no CLI-only package (shadcn, @modelcontextprotocol/sdk and their trees); package-lock.json has no entries for shadcn, @modelcontextprotocol/sdk, body-parser, fast-uri, ip-address, proxy-addr; docs/DEPENDENCY-REVIEW.md register rows for those packages |  |
| SEC-01.03 | verified | package-lock.json lockfileVersion 3 holds the reviewed versions listed in the register (checked with node); `npm ls` in W exit 0; package.json pins next 16.4.6 and react 19.2.9; the register records explicit per-package versions, no blanket force fix |  |
| SEC-01.04 | gap | `npm audit --omit=dev` in W (2026-12-03): 1 high (ws 8.21.0, GHSA-37g9-w4hg-h9qr via @supabase/realtime-js), 0 critical, 0 moderate, 0 low, exit 1; `npm audit`: 1 critical (cross-spawn 7.0.6, GHSA-ghv9-86vm-4v8m, dev only via eslint), 1 high (ws), exit 1; 200 prod and 679 total entries; `npm run test:unit` ran in W: 77 files, 586 tests passed; In W: `npm run lint` exit 0, `npm run typecheck` exit 0, `npm run build` exit 0 (next 16.4.6); `npm audit --audit-level=high` is the web-security job (root-web-ci.yml:35-36) and the TestFlight install step (ios-testflight.yml:138); both would fail today, and deploy.yml only runs after Root Web CI succeeds | Gap: The web-security gate fails on today's audit, so the gates cannot be called green, and the deployed version is not verified. |
| SEC-01.05 | gap | `npm audit --omit=dev` in W (2026-12-03): 1 high (ws 8.21.0, GHSA-37g9-w4hg-h9qr via @supabase/realtime-js), 0 critical, 0 moderate, 0 low, exit 1; `npm audit`: 1 critical (cross-spawn 7.0.6, GHSA-ghv9-86vm-4v8m, dev only via eslint), 1 high (ws), exit 1; 200 prod and 679 total entries; docs/DEPENDENCY-REVIEW.md:7-9 says the 20 November production and full scans returned zero; the register has no row for ws or cross-spawn | Gap: The advisory register omits ws (high, runtime) and cross-spawn (critical, dev) that npm audit reports now. |
| SEC-01.06 | owner-blocked | `npm run test:unit` ran in W: 77 files, 586 tests passed; In W: `npm run lint` exit 0, `npm run typecheck` exit 0, `npm run build` exit 0 (next 16.4.6); Authenticated regressions need a staging account and the mobile browser suite was not run in this lane (no browser suites in lane 7) | Unblocker: Staging database and two test accounts. Local unit, lint, typecheck and build pass; authenticated regression needs a staging database and accounts. |
| SEC-01.07 | owner-blocked | Dockerfile:18-20 `npm ci` from /verified/package-lock.json and deploy.yml archive digest bind the production build to the committed lock; no image built here | Unblocker: Approved immutable deployment. Proving the shipped artifact needs an approved built image or deployment. |
| SEC-01.08 | verified | docs/trello-acceptance/SEC-01.md records commit, account mode (none), commands run with results, and skipped or blocked checks |  |

## Skipped or blocked checks
- No push, pull request, deploy, TestFlight upload, fastlane lane, archive, signing, hosted database, staging or live suite, or provider call was made. `gh` has no token and was not used.
- Hosted manifest HTTP status, immutable deployment logs and rollback target: provider access only.
- App Store Connect build processing, groups and tester installation: no Apple access.
- Real iPhone OAuth, back and denied-URL checks: no device.
- Authenticated regression and mobile browser suites: staging accounts needed; no browser suites run in lane 7.
- Branch protection, a green pull request and required checks: GitHub admin and pushed branch.
- Private-repository dashboard behavior: repository is not private; stubbed fetch only.
- Swift ReleaseBinding.fetchAndValidate HTTP branch (non-200, redirect, undecodable JSON) is proven by code read only; no Swift test stubs the network.
- Off-origin server redirects in the WKWebView delegate are proven by code read only; no test drives a redirect.
- The checked-in ios/FuelWellApp.xcodeproj lacks the ReleaseBindingTests and CandidateUITests schemes that ios/project.yml declares (tools/release scripts generate a temporary project with xcodegen); tests were run through the FuelWellApp scheme with -only-testing.
- tools/release/test-ios-candidate-ui.sh was read in full and not run; it needs a live candidate, two test accounts and a Supabase project.
- xcodebuild FuelWellApp scheme tests other than FuelWellAppTests and the four shell fixture UI tests were not run (package and snapshot suites belong to other gates).
