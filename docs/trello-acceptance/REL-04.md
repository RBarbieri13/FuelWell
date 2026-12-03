# REL-04 | Establish the newest installable TestFlight build and source provenance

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
| REL-04.01 | owner-blocked | docs/RELEASE-RUNBOOK.md step 5 describes the App Store Connect inspection; this Mac has no App Store Connect access and no ASC key was used | Unblocker: New TestFlight build on a real iPhone. Read-only App Store Connect inspection needs Apple credentials. |
| REL-04.02 | owner-blocked | docs/RELEASE-RUNBOOK.md step 5 describes the App Store Connect inspection; this Mac has no App Store Connect access and no ASC key was used; Runbook step 5 lists the fields to record: version, build, upload time, Git SHA, six manifest fields, group, device/OS, install time | Unblocker: New TestFlight build on a real iPhone. Needs a real build and a tester device. |
| REL-04.03 | owner-blocked | Runbook steps 3 and 5 keep upload to an authorized manual dispatch and describe inspection separately; no fastlane lane, upload or archive was run in this pass | Unblocker: New TestFlight build on a real iPhone. Constraint on a hosted inspection that has not happened. |
| REL-04.04 | owner-blocked | docs/RELEASE-RUNBOOK.md step 5 describes the App Store Connect inspection; this Mac has no App Store Connect access and no ASC key was used | Unblocker: New TestFlight build on a real iPhone. Needs a tester-installable build matched to the candidate. |
| REL-04.05 | owner-blocked | docs/RELEASE-RUNBOOK.md step 5 describes the App Store Connect inspection; this Mac has no App Store Connect access and no ASC key was used; Runbook dated register: Apple build processing and tester installation are recorded as unverified, not inferred | Unblocker: New TestFlight build on a real iPhone. Needs provider evidence from App Store Connect and a device. |
| REL-04.06 | verified | docs/trello-acceptance/REL-04.md records commit, account mode (none), commands run with results, and skipped or blocked checks |  |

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
