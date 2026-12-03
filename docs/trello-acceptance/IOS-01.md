# IOS-01 | Decide and document the web-first versus native iOS roadmap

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
| IOS-01.01 | gap | docs/RELEASE-RUNBOOK.md:3-13 states a web-first qualification position, a surface table and a native-only packages row; ios/project.yml FuelWellApp target depends only on DesignSystem (the shipping graph); the founder decision itself is not recorded | Gap: The 33 ios/HANDOFF-REPORT-*.md files describing native features, and the ios/Features and ios/Packages trees, carry no native-only or future label. |
| IOS-01.02 | owner-blocked | docs/RELEASE-RUNBOOK.md:3 "Retain the native prototypes while that decision is pending" | Unblocker: Web-first or native iOS decision. Keep or archive follows the founder decision. |
| IOS-01.03 | owner-blocked | `xcodebuild ... -scheme FuelWellApp -configuration Debug -destination 'platform=iOS Simulator,name=iPhone 17' CODE_SIGNING_ALLOWED=NO build` ran: BUILD SUCCEEDED; `xcodebuild -project ios/FuelWellApp.xcodeproj -scheme FuelWellApp -destination 'platform=iOS Simulator,name=iPhone 17' CODE_SIGNING_ALLOWED=NO -only-testing:FuelWellAppTests test` ran: TEST SUCCEEDED, 15 tests (FuelWellShellRoutingTests 7, ReleaseManifestTests 8), 0 failures; `xcodebuild ... -scheme FuelWellApp -only-testing:FuelWellUITests/FuelWellCriticalPathUITests/<test> test` (credential-free shell fixture, `--fuelwell-shell-ui-test`, real WKWebView delegate) on iPhone 17 simulator: testExternalLinksAreRoutedOutsideTheFuelWellWebView, testNativeOAuthRequestLeavesTheEmbeddedWebView, testDeepLinkCallbackReturnsIntoTheBoundWebSession, testNativeBackControlReturnsThroughWebHistory all passed, TEST SUCCEEDED; `FUELWELL_RELEASE_TEST_DEVICE='iPhone 17' tools/release/verify-release-binding.sh` ran: vitest 22 passed, ruby -c Fastfile OK, xcodegen generate OK, simulator binding test OK, printed PASS; The shell fixture serves a local fuelwell-test:// page, so it proves shell behavior only; the reachable web product through the bound shell is exercised by tools/release/test-ios-candidate-ui.sh, which needs a live candidate and two test accounts and was not run | Unblocker: Approved immutable deployment. Testing the reachable web experience in the shell needs an approved immutable candidate and test accounts. |
| IOS-01.04 | gap | docs/RELEASE-RUNBOOK.md:7-12 maps web routes and native-only packages to surfaces, but ios/HANDOFF-REPORT-PHASE3-*.md and PHASE4-7 reports (33 files) describe native Nutrition, grocery, recipe, Health and subscription features with no reachable-screen or future/native-only marker, and no README exists under ios/Features or ios/Packages | Gap: Native feature claims in the 33 ios handoff reports are not marked future or native-only. |
| IOS-01.05 | verified | tools/release/test-ios-candidate-ui.sh (read in full): lines 62-87 fetch the candidate manifest and require schema 1 and exact SHA, deployment ID, environment, origin and package version; 114-160 sign in and prove OAuth and two-account isolation; 169-210 run authenticated Coach, persistence and mobile containment against the candidate origin; 250-256 run FuelWellUITests through the CandidateUITests scheme on iPhone 16e and iPhone 17 Pro Max with the six binding build settings and FUELWELL_START_URL set to the candidate origin (not executed here, it needs a live candidate and accounts); tests/unit/ci-release-gates.test.ts "runs candidate UI journeys on compact and large iPhones" and the TestFlight mobile containment test passed in `npx vitest run tests/unit/release-manifest.test.ts tests/unit/release-build-provenance.test.ts tests/unit/ci-release-gates.test.ts tests/unit/release-observations.test.ts tests/unit/release/` ran: 9 files, 87 tests passed; .github/workflows/ios-testflight.yml:198-204 runs verify-release-binding.sh then test-ios-candidate-ui.sh before upload; `FUELWELL_RELEASE_TEST_DEVICE='iPhone 17' tools/release/verify-release-binding.sh` ran: vitest 22 passed, ruby -c Fastfile OK, xcodegen generate OK, simulator binding test OK, printed PASS |  |
| IOS-01.06 | verified | docs/trello-acceptance/IOS-01.md records commit, account mode (none), commands run with results, and skipped or blocked checks |  |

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
