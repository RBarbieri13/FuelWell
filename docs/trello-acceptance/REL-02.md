# REL-02 | Pin native release checkout to the approved candidate commit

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
| REL-02.01 | verified | .github/workflows/ios-testflight.yml:82-85 validates `^[0-9a-f]{40}$` before checkout; ios-testflight.yml:86-91 checkout `ref: inputs.candidate_git_sha`, fetch-depth 0; ios-testflight.yml:93-104 requires the SHA to be contained in a refs/remotes/origin/ branch and asserts `git rev-parse HEAD` equals it; this step precedes Select Xcode (line 106) and every build step; `npx vitest run tests/unit/release-manifest.test.ts tests/unit/release-build-provenance.test.ts tests/unit/ci-release-gates.test.ts tests/unit/release-observations.test.ts tests/unit/release/` ran: 9 files, 87 tests passed; Deliberate regression in .github/workflows/ios-testflight.yml (the `git rev-parse HEAD` comparison replaced with `if false`): tests/unit/ci-release-gates.test.ts "builds the exact candidate SHA" and tests/unit/release-build-provenance.test.ts "applies the workflow checkout gate" both failed; reverted, `git status --short` empty |  |
| REL-02.02 | verified | ios-testflight.yml:61-64 and 86-90 use one candidate SHA for both the native checkout and the expected web manifest SHA, so web and native provenance are identical by construction; docs/RELEASE-RUNBOOK.md candidate step 3: "A full SHA must be reachable from an origin branch and match the native checkout"; ios/fastlane/Fastfile:229-237 testflight_candidate_markers records git SHA, deployment ID, URL, environment and package version |  |
| REL-02.03 | verified | tests/unit/release-build-provenance.test.ts "applies the workflow checkout gate to a mismatched dispatch and an unreferenced candidate" extracts the gate from ios-testflight.yml, runs it with bash against a repo whose HEAD differs from the candidate and against an unreferenced SHA; both throw, the matching detached checkout passes; `npx vitest run tests/unit/release-manifest.test.ts tests/unit/release-build-provenance.test.ts tests/unit/ci-release-gates.test.ts tests/unit/release-observations.test.ts tests/unit/release/` ran: 9 files, 87 tests passed; Deliberate regression in .github/workflows/ios-testflight.yml (the `git rev-parse HEAD` comparison replaced with `if false`): tests/unit/ci-release-gates.test.ts "builds the exact candidate SHA" and tests/unit/release-build-provenance.test.ts "applies the workflow checkout gate" both failed; reverted, `git status --short` empty |  |
| REL-02.04 | owner-blocked | ios/fastlane/Fastfile:87-93 writes ios/build/reports/testflight-upload.json from testflight_candidate_markers (git SHA, deployment ID, URL, environment, package version) plus build number, upload time and workflow run; ios-testflight.yml:209-214 uploads it with if-no-files-found: error; tests/unit/release/app-store-foundations.test.ts:89-91 asserts the markers are used for the changelog and reviewed-build check (string checks only; no test builds the receipt) | Unblocker: New TestFlight build on a real iPhone. The receipt exists only after a real authorized upload; the code that writes it is read, not exercised. |
| REL-02.05 | verified | docs/trello-acceptance/REL-02.md records commit, account mode (none), commands run with results, and skipped or blocked checks |  |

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
