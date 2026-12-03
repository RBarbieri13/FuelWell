# Build and test receipts

**VERIFIED NOW, 2026-12-03.** These were local, credential-free replays on macOS 26.4.1. The current candidate is `5c2ef45d101ad709450de6080d32479d3a9e0877`; the comparison candidate is `a810b4f441ab7cc5ce4f840a6d65ca99cc3baa0f`. No fixes, snapshot updates, signed uploads or staging writes were made.

**VERIFIED NOW, toolchain:** `node --version` v22.20.0; `npm --version` 10.9.3; `node -p "require('next/package.json').version"` 16.4.6; Vitest 4.1.12; Playwright 1.57.0; Git 2.50.1; Xcode 26.3 (17C529); XcodeGen 2.45.4; Bundler 4.1.0. Use the committed root npm lock, not a parent workspace or Bun lock. On this Mac we prepended `/Users/robert.barbieri/.nvm/versions/node/v22.20.0/bin` to PATH and set `NEXT_TELEMETRY_DISABLED=1`. The Xcode project is checked in; generation is not required to run it.

| VERIFIED NOW: exact command (candidate repo root) | Output / exit |
|---|---|
| `npm ci --no-audit --no-fund --fetch-retries=1` | 571 packages added; exit 0 |
| `npm run lint`; `npm run typecheck`; `npm run build` (separate commands) | ESLint 0; Next typegen + tsc 0; production build 0 |
| `npm run test:unit` | 77 files, **586 passed**, 0 failed/skipped |
| `npm run verify:coach` | PASS: static checks, units, lint, types and build. This is not live inference. |
| `npx --no-install playwright install chromium webkit` | exit 0 |
| `FUELWELL_PLAYWRIGHT_SERVER_COMMAND='npm run start:test' FUELWELL_PLAYWRIGHT_PORT=3327 FUELWELL_PLAYWRIGHT_REUSE_SERVER=0 npm run test:preview -- --workers=2` | **30 passed, 7 failed**, exit 1. Retried the seven with the same command plus `VERCEL_ENV=preview FUELWELL_PREVIEW_MODE=1` and `--last-failed`: **7 failed again**. |
| `FUELWELL_PLAYWRIGHT_SERVER_COMMAND='npm run start:test' FUELWELL_PLAYWRIGHT_PORT=3328 FUELWELL_PLAYWRIGHT_REUSE_SERVER=0 FUELWELL_PLAYWRIGHT_OUTPUT_DIR=/private/tmp/fuelwell-handoff-20261203.wKIwBE/mock-results npm run test:mock -- --workers=2` | **5 passed**, exit 0 |
| `FUELWELL_PLAYWRIGHT_OUTPUT_DIR=/private/tmp/fuelwell-handoff-20261203.wKIwBE/mobile-results npm run test:mobile:bounded -- --workers=2` | **38 passed** (19 Chromium + 19 mobile WebKit), exit 0 |
| `xcodebuild -project ios/FuelWellApp.xcodeproj -scheme FuelWellApp -configuration Debug -destination 'platform=iOS Simulator,name=iPhone 17' -derivedDataPath /private/tmp/fuelwell-handoff-20261203.wKIwBE/DerivedData CODE_SIGNING_ALLOWED=NO build` | **BUILD SUCCEEDED**. `xcrun simctl list devices available` also showed iPhone 16e and 17 Pro Max. No device install, archive, signature or native test result is implied. |

**VERIFIED NOW, 7 named failures on the newer candidate:** All are Chromium preview checks. Six text/label locators each matched two elements; the seventh is a screenshot size mismatch. These are observed failure modes, not proof of their root cause.

| Spec | Test | Observation |
|---|---|---|
| `tests/daily-review-ledger.spec.ts:44` | 320px contains the ledger and fully hides collapsed content | Two exact Latest 7 nodes |
| Same spec and line | 430px contains the ledger and fully hides collapsed content | Two exact Latest 7 nodes |
| `tests/smoke.spec.ts:10` | preview bypass: dashboard renders without auth | Two Today's decision nodes |
| `tests/smoke.spec.ts:133` | Coach: agentic chat surface renders | Two Message Coach labels |
| `tests/smoke.spec.ts:146` | Workouts: two paths and working category filters | Two Pick my own nodes |
| `tests/smoke.spec.ts:185` | Settings: Garmin integration preview state is honest and source-labeled | Two Garmin Connect nodes |
| `tests/theme-ownership.spec.ts:4` | 1280px scopes public tokens and keeps the Daily Review disclosure operable | Initial chevron expected 16x17, observed 17x17 |

**VERIFIED NOW, arithmetic:** 30+5+38 = **73/80 passed**, seven reproducible failures. No skips or flaky-pass classification reported by these suites; do not infer that unrelated runs can never flake. Local text logs (session files, not required for a future build): `/private/tmp/fuelwell-handoff-20261203.wKIwBE/{unit,build,lint,types,preview,preview-retry,mock,mobile,ios,coach}.log`. Durable result extract: [RESULTS.txt](RESULTS.txt). Verify duplicates and accessibility semantics in the rendered UI before considering a selector change. Diff on the intended browser/platform before rebaselining an image.

**VERIFIED NOW, comparison at the older SHA:** In the isolated comparison checkout, `npm ci --no-audit --no-fund --fetch-retries=1`, `npm run build` and `npm run test:unit` passed: 68 files, **529/529**. With `VERCEL_ENV=preview FUELWELL_PREVIEW_MODE=1`, ran `FUELWELL_PLAYWRIGHT_SERVER_COMMAND='npm run start:test' FUELWELL_PLAYWRIGHT_PORT=3331 FUELWELL_PLAYWRIGHT_REUSE_SERVER=0 npx --no-install playwright test tests/smoke.spec.ts --project=chromium --workers=2` (**13/13**) and `FUELWELL_PLAYWRIGHT_OUTPUT_DIR=/private/tmp/fuelwell-handoff-20261203.wKIwBE/old-mobile-results npm run test:mobile:bounded -- --workers=2` (**38/38**). **51/51 browser executions** on the earlier candidate, not the newer one. Two preliminary launches against the same standalone output collided while copying static assets and exited before running tests; serial suite launches resolved that harness issue. Keep suites sequential per checkout.

**REPORTED EARLIER, not rerun in this handoff:** Nov 20 Linux (Node 22.23.5): 586/586 unit and 80/80 preview/mock/mobile; 6 extra synthetic auth checks; 14 database fixtures, 33 migrations on PostgreSQL 17.11; fresh install and seeded upgrade matched. Nov 18 recorded 529/51 plus 21 additional public marketing checks. Compare the two dated VERIFICATION files; these are not hosted receipts. Real staging/live suites deliberately not run: they write account records or spend provider funds. Production OAuth, Supabase RLS/privacy, real-device behavior and paid Coach accuracy remain unverified. For future authorized staging tests see ../WEB-VERIFICATION.md; do not point those suites at live user accounts.
