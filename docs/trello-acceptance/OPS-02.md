# OPS-02 | Align tested and shipped dependency resolution and tool ownership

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
| OPS-02.01 | verified | docs/WEB-VERIFICATION.md:3 and 28-32: npm ci beside each package-lock.json; root, build dashboard and pdf have independent locks; Dockerfile and CI use npm; `git ls-files`: package-lock.json, tools/build-dashboard/package-lock.json, tools/pdf/package-lock.json; no pnpm or yarn lock |  |
| OPS-02.02 | gap | Dockerfile:1,18-20 node:22 and `npm ci` from the verified archive package-lock.json; .github/workflows/root-web-ci.yml:41-43 and web-staging.yml:23-25 setup-node 22 and `npm ci`; `npm ls` in W exit 0; package.json has no engines field, the repo has no .nvmrc and no vercel.json (`ls` confirmed), and docs/WEB-VERIFICATION.md:3 is the only place Node 22 is declared | Gap: Node major and install command are pinned for CI and the Fly image only; the Vercel build that the iOS shell binds to has no declared Node version or install command in the repository, so tested and shipped resolution is not proven identical for it. |
| OPS-02.03 | verified | package.json dependencies contain none of shadcn, @modelcontextprotocol/sdk, body-parser, fast-uri, ip-address, proxy-addr; package-lock.json has no node_modules entry for them (checked with node); src/app/globals.css:3 imports the vendored src/styles/vendor/shadcn/tailwind.css; docs/DEPENDENCY-REVIEW.md register rows for those packages |  |
| OPS-02.04 | verified | .github/workflows/tool-dependencies.yml: matrix over tools/build-dashboard and tools/pdf, npm ci, npm audit --audit-level=high, dashboard build, pdf fixture render; paths filter on tools/**; docs/WEB-VERIFICATION.md:28-32 owner table; docs/DEPENDENCY-REVIEW.md "Independent tools"; `npm audit` in tools/build-dashboard: 0 vulnerabilities; `npm audit` in tools/pdf: 0 critical, 0 high, 1 moderate (uuid), 2 low (katex, mermaid), matching the documented residuals |  |
| OPS-02.05 | owner-blocked | Dockerfile:8-20,25-54: deps stage `npm ci` from the verified archive package-lock.json; runner copies only .next/standalone built from that node_modules; .github/workflows/deploy.yml binds the archive by SHA-256; tests/unit/ci-release-gates.test.ts asserts the `sha256sum -c -` check; No image was built or inspected; docs/DEPENDENCY-REVIEW.md itself says a built and deployed image remains open | Unblocker: Approved immutable deployment. Tracing a real production image to the lockfile needs an approved built and deployed image. |
| OPS-02.06 | verified | docs/WEB-VERIFICATION.md:28-32 gives install and gate commands for root, tools/build-dashboard and tools/pdf; tools/build-dashboard/README.md gives setup and environment; tool-dependencies.yml runs exactly those commands |  |
| OPS-02.07 | verified | In W: `npm run lint` exit 0, `npm run typecheck` exit 0, `npm run build` exit 0 (next 16.4.6); `npm run test:unit` ran in W: 77 files, 586 tests passed; src/app/globals.css:3 and src/app/(marketing)/marketing.css:3 import the vendored stylesheet, so the removed CLI is not needed at build time |  |
| OPS-02.08 | verified | docs/trello-acceptance/OPS-02.md records commit, account mode (none), commands run with results, and skipped or blocked checks |  |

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
