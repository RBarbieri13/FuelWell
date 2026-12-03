# OPS-01 | Support private GitHub source access in the build dashboard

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
| OPS-01.01 | owner-blocked | tools/build-dashboard/lib/github.ts:1 imports server-only; 13-22 ghHeaders reads GITHUB_TOKEN, sends it as a Bearer header and throws when unset; redirect: "error" at lines 32, 54, 85; tools/build-dashboard/lib/access.ts + proxy.ts: Basic auth with timingSafeEqual, unset DASHBOARD_PASSWORD denies every request; proxy.ts exports no config.matcher, and node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md:77 says a proxy without a matcher runs on every request; tools/build-dashboard/README.md documents a fine-grained read-only Contents token for one repository; tests/unit/release-observations.test.ts "private dashboard" (2 tests) passed in `npx vitest run tests/unit/release-manifest.test.ts tests/unit/release-build-provenance.test.ts tests/unit/ci-release-gates.test.ts tests/unit/release-observations.test.ts tests/unit/release/` ran: 9 files, 87 tests passed: no fetch without a token, Contents API call with Authorization: Bearer when set; no test calls proxy() itself | Unblocker: Repo visibility decision. Behavior once the repository is actually private cannot be shown here; only a stubbed fetch was exercised. |
| OPS-01.02 | owner-blocked | docs/ENVIRONMENT.md rows list owners and scope for FLY_API_TOKEN, Vercel deployment variables, MATCH_*, FUELWELL_ASC_* and test-account secrets; tools/build-dashboard/README.md lists its own variables; No single access inventory covering Fly, Vercel and Actions grants was found; provider consoles are not readable here | Unblocker: Repo visibility decision. The inventory of what breaks when the repository goes private depends on provider-side access and the visibility decision. |
| OPS-01.03 | owner-blocked | Code path proven: github.ts server-only Bearer read, tests/unit/release-observations.test.ts passed; No private repository exists to read; hosted verification not run | Unblocker: Repo visibility decision. Needs the repository made private and the dashboard token issued. |
| OPS-01.04 | owner-blocked | Code path proven (proxy.ts has no matcher so it covers every request per next docs proxy.md:77; no test calls proxy()): proxy.ts returns 401 with WWW-Authenticate for any request without the Basic credential; access.ts denies when DASHBOARD_PASSWORD is unset; unit test passed; Founder policy for anonymous access is not recorded anywhere in the repo | Unblocker: Repo visibility decision. The anonymous-access policy is a founder decision tied to making the repository private. |
| OPS-01.05 | verified | `grep -rn GITHUB_TOKEN tools/build-dashboard/{app,lib,components}`: only lib/github.ts:14, which imports `server-only`; No file under tools/build-dashboard/app or components declares "use client" (grep empty), and next.config.ts exposes no NEXT_PUBLIC token; tests/unit/release-observations.test.ts passed |  |
| OPS-01.06 | verified | docs/trello-acceptance/OPS-01.md records commit, account mode (none), commands run with results, and skipped or blocked checks |  |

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
