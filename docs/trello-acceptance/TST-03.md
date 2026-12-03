# TST-03 | Separate preview staging live-provider and candidate test suites

- Commit: 88e3dc8149cca07a07fa23ac00e728f9769c717f
- Account mode: none (preview sample user and local fixtures only; no hosted account, no provider key)

Environment: Worktree /Users/robert.barbieri/Developer/fw-lanes/lane-1, Node 22.20.0, `npm run build` first, then `FUELWELL_PLAYWRIGHT_SERVER_COMMAND='npm run start:test' FUELWELL_PLAYWRIGHT_REUSE_SERVER=0` on ports 3510 to 3514.

## Commands run
| Command | Result |
|---|---|
| `npm run test:preview -- --workers=2`, `npm run test:mock -- --workers=2` | 37 passed, 5 passed, no credentials set |
| `npm run test:mobile:bounded -- --workers=2` | 38 passed |
| `npx vitest run tests/unit/browser-suite-selection.test.ts` | 8 passed |
| `npm run test:staging` with no FUELWELL_* variables | BLOCKED message, exit 1, no tests run |
| `npm run test:live` with no FUELWELL_* variables | BLOCKED message, exit 1, no tests run |
| `FUELWELL_TEST_SUITE=candidate npx playwright test --project=chromium`, no variables | BLOCKED message, exit 1, no tests run |

## Items
| ID | State | Evidence | Gap or unblocker |
|---|---|---|---|
| TST-03.01 | verified | tests/helpers/suites.ts:1-12 defines preview, mobile, mock, staging, live and candidate; playwright.config.ts:14-21,53 maps each suite to testMatch, the live and mock grep rules and the local webServer for preview-class suites only; tests/unit/browser-suite-selection.test.ts passed (8 tests) including that every spec belongs to a suite; Ran test:preview 37, test:mock 5, test:mobile:bounded 38, all passed |  |
| TST-03.02 | verified | src/app/api/coach/provider-health/route.ts:5 uses resolveCoachProviderConfig(), the same resolver as src/app/api/coach/turn/route.ts:459, src/lib/launch-preflight.ts:60, src/lib/live-launch-preflight.ts:52 and src/lib/release-observations.ts:21; tests/helpers/suite-setup.ts:28-35 blocks the live suite unless that endpoint reports configured true; tests/unit/browser-suite-selection.test.ts live case passed |  |
| TST-03.03 | verified | `npm run test:staging`, `npm run test:live` and `FUELWELL_TEST_SUITE=candidate npx playwright test --project=chromium`, run with no FUELWELL_* variables and no target: each printed "BLOCKED - Set a dedicated test account and FUELWELL_PLAYWRIGHT_BASE_URL for the <suite> suite" and exited 1 before any test ran; tests/helpers/suite-setup.ts:12-35; tests/helpers/authenticate.ts:9-10,43-45 still require a real signed-in session |  |
| TST-03.04 | verified | docs/WEB-VERIFICATION.md Browser commands table gives inputs and side effects for preview, mock, mobile:bounded, staging, live and the candidate script; checked against package.json:11-21, playwright.config.ts, suite-setup.ts, .github/workflows/web-staging.yml and root-web-ci.yml:57-59, no mismatch found |  |
| TST-03.05 | verified | test:preview, test:mock and test:mobile:bounded ran with no FUELWELL_UI_TEST_* variables and no provider keys, all passed; tests/helpers/suite-setup.ts:15-19 and the unit test reject a non-loopback base URL for preview-class suites; Only ANTHROPIC_BASE_URL was present in the shell, no key. |  |
| TST-03.06 | verified | tests/helpers/suite-setup.ts:22-24 blocks staging, live and candidate without base URL, email and password (observed for all three); tests/helpers/authenticate.ts:9-10 and 43-45 fail unless the session probe returns signedIn true; every staging, live and candidate spec calls authenticateCandidate except tests/auth-returns.spec.ts which signs in with the same account variables |  |
| TST-03.07 | verified | Blocked is its own outcome: BLOCKED message, exit 1, no test counts (observed three times); suite-setup.ts:6-8 appends it to GITHUB_STEP_SUMMARY; playwright.config.ts:27 uses the list reporter, whose final line reports passed and failed (seen: 37 passed, 5 passed, 38 passed, and 1 failed in the regression runs); grep finds no test.skip or fixme in tests/*.ts, so skipped tests cannot appear silently; A skipped count was not observed because no spec skips. Passed and failed counts come only from the list reporter, not a CI summary. |  |
| TST-03.08 | verified | Record: docs/trello-acceptance/TST-03.md lists commit 88e3dc8149cca07a07fa23ac00e728f9769c717f, account mode, every command with its result and the skipped or blocked checks |  |

## Skipped or blocked checks
- The skipped outcome was not observed because no spec calls test.skip.
- Staging and live suites were run only with no credentials and no target, as allowed.
