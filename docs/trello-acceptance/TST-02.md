# TST-02 | Repair stale Coach and workout browser-test selectors

- Commit: 88e3dc8149cca07a07fa23ac00e728f9769c717f
- Account mode: none (preview sample user and local fixtures only; no hosted account, no provider key)

Environment: Worktree /Users/robert.barbieri/Developer/fw-lanes/lane-1, Node 22.20.0, `npm run build` first, then `FUELWELL_PLAYWRIGHT_SERVER_COMMAND='npm run start:test' FUELWELL_PLAYWRIGHT_REUSE_SERVER=0` on ports 3510 to 3514.

## Commands run
| Command | Result |
|---|---|
| `npm run test:mock -- --workers=2` (build, standalone) | 5 passed |
| `npm run test:preview -- --workers=2` | 37 passed |
| `npm run test:mock -- --workers=1 tests/coach.spec.ts -g "Coach contains rich"` | 1 passed (coach.spec.ts:34) |
| `npm run test:preview -- --workers=1 tests/smoke.spec.ts -g "Workouts: two paths"` | 1 passed (smoke.spec.ts:146) |
| Regression a: TodaysPlateCard.tsx grid-cols-1 to grid-cols-2, mock coach test, dev server | 1 failed at coach.spec.ts:137 (mealsStacked false). Reverted. |
| Regression b: workouts-view.tsx:451 matchesBodyPart forced true, smoke workouts test | 1 failed at helpers/workout-results.ts:10 (Expected Upper body, got Full body). Reverted. |
| Regression c: workouts-view.tsx:452 matchesType forced true, same test | 1 PASSED, so the type-filter regression is not caught. Probe: Upper with and without the Strength click gives 74 rows, all Strength. Reverted. |
| `git status --short` in the worktree after the regressions | empty |

## Items
| ID | State | Evidence | Gap or unblocker |
|---|---|---|---|
| TST-02.01 | verified | tests/coach.spec.ts:105-107 meal cards are queried inside [data-testid="artifact-todays_plate"] button[aria-label^="Tell me about my "] (src/components/coach/artifacts/TodaysPlateCard.tsx:82 renders that label); tests/helpers/workout-results.ts:4-12 scopes to getByTestId("workout-results-scroll") and a link named /^Upper push base\b/ with href check; used at tests/smoke.spec.ts:153; npm run test:mock (5 passed) and npm run test:preview (37 passed), --workers=2, built standalone app |  |
| TST-02.02 | verified | tests/coach.spec.ts:134-139 keep documentFits, 48px attach/send touch targets, mealsStacked, actionsStacked and scrollersContained at 320 and 430 px; ran in test:mock, passed; tests/helpers/workout-results.ts:7-12 keeps link href, row body-part and type behaviour; ran in test:preview, passed; tests/workouts-progressive-disclosure.spec.ts:24,65 keep the focus assertion but sit in the staging suite, not run here; Focus and the 20-row containment assertions for Workouts live only in the staging-only spec, which was not run. The two original scenarios have no focus assertion. |  |
| TST-02.03 | verified | Ran the two original scenarios alone first on the build: `npm run test:mock -- tests/coach.spec.ts -g "Coach contains rich"` 1 passed (coach.spec.ts:34); `npm run test:preview -- tests/smoke.spec.ts -g "Workouts: two paths"` 1 passed (smoke.spec.ts:146) |  |
| TST-02.04 | gap | Temporary regressions in the worktree, reverted, git status clean. (a) TodaysPlateCard grid-cols-1 changed to grid-cols-2: coach.spec.ts:137 failed (mealsStacked false). (b) workouts-view.tsx:451 matchesBodyPart forced true: smoke.spec.ts:146 failed at workout-results.ts:10 (Expected Upper body, Received Full body). (c) workouts-view.tsx:452 matchesType forced true: smoke.spec.ts:146 PASSED; browser probe shows Upper with and without the Strength click both give 74 rows, all Strength. | Meal-grid regression fails the test (verified), and a dropped body-part filter fails it, but removing the workout type filter entirely still passes because every one of the 74 Upper workouts is already Strength, so Upper+Strength cannot detect it. Test needed: Add a workout-filter case whose type changes the result set (for example All body parts + Cardio, or Strength with Lower, asserting every row on every page matches and the total count differs from the unfiltered total); then re-run with matchesType forced true in src/components/workouts/workouts-view.tsx:452 and see it fail. |
| TST-02.05 | verified | Record: docs/trello-acceptance/TST-02.md lists commit 88e3dc8149cca07a07fa23ac00e728f9769c717f, account mode, every command with its result and the skipped or blocked checks |  |

## Skipped or blocked checks
- `test:staging` and `test:live` not run (hard limit); the Workouts focus and containment assertions in tests/workouts-progressive-disclosure.spec.ts are staging-only and were not run.
- Preview 37 of 37 was run once, not three times in a row.
- No visual baseline refreshed.
