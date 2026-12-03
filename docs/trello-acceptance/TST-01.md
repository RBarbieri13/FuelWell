# TST-01 | Add required web pull-request quality checks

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
| TST-01.01 | verified | .github/workflows/root-web-ci.yml:3-7 triggers on pull_request (no path filter), workflow_dispatch and push to main; matrix jobs web-build, web-lint, web-typecheck, web-unit, web-account-isolation, web-security; database job; browser checks run credential-free against `npm run start:test` with FUELWELL_PREVIEW_MODE; .github/workflows/web-staging.yml:3-6,17-18 workflow_dispatch only, `environment: staging`, credentials from secrets, concurrency group; tests/unit/ci-release-gates.test.ts "runs root web quality gates" passed in `npx vitest run tests/unit/release-manifest.test.ts tests/unit/release-build-provenance.test.ts tests/unit/ci-release-gates.test.ts tests/unit/release-observations.test.ts tests/unit/release/` ran: 9 files, 87 tests passed |  |
| TST-01.02 | owner-blocked | Check names to require exist in root-web-ci.yml:25-35 (web-build, web-lint, web-typecheck, web-unit, web-account-isolation, web-security) and in the database job; the protected-branch rule itself is a GitHub repository setting not visible or settable here | Unblocker: Branch protection setting. A repository admin must mark those checks required. |
| TST-01.03 | verified | .github/workflows/deploy.yml:3-12,14-22 deploy runs only as workflow_run after Root Web CI succeeded on a main push (or manual dispatch on main) and re-verifies the passing run; root-web-ci.yml and web-staging.yml contain no deploy step; tests/unit/ci-release-gates.test.ts "blocks deploys unless Root Web CI has already passed on main" passed |  |
| TST-01.04 | owner-blocked | root-web-ci.yml:3-7 has pull_request with no paths filter and tests/unit/ci-release-gates.test.ts asserts `not.toContain("paths:")` (passed); an actual PR run needs a pushed branch and a hosted runner | Unblocker: Push and pull request approval. A pull request must be opened to see the checks run. |
| TST-01.05 | owner-blocked | Each check is a separate matrix entry with fail-fast false and a nonzero exit on failure (root-web-ci.yml:20-36); blocking merge depends on branch protection requiring them | Unblocker: Branch protection setting. Merge blocking is enforced by the required-check rule, not by the workflow file. |
| TST-01.06 | verified | tests/helpers/suite-setup.ts:4-26 missing base URL or account makes the staging, live and candidate suites throw "BLOCKED — ..." and append it to GITHUB_STEP_SUMMARY; the failure is nonzero, never a pass; tests/unit/browser-suite-selection.test.ts: staging, live and candidate report missing accounts as blocked; `npx vitest run tests/unit/browser-suite-selection.test.ts tests/unit/ci-release-gates.test.ts`: 2 files, 17 tests passed; docs/WEB-VERIFICATION.md:18 states blocked suites provide no passing evidence; web-staging.yml is a separate workflow so its blocked state is not counted in Root Web CI | The staging suite itself was not run; the blocked behavior is proven by the setup unit tests. |
| TST-01.07 | verified | docs/trello-acceptance/TST-01.md records commit, account mode (none), commands run with results, and skipped or blocked checks |  |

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
