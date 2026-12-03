# PRD-02 | Remove sample activity from authenticated user timelines

- Commit: 88e3dc8149cca07a07fa23ac00e728f9769c717f
- Account mode: preview sample user and mocked signed-in context in unit test; no real account

## Commands run
| Command | Result |
|---|---|
| `npx vitest run tests/unit/activity-timeline.test.ts` | 1 passed |
| `npx vitest run tests/unit/barcode-adapter.test.ts photo-estimate.test.ts photo-estimate-route.test.ts seed-data-verifier.test.ts` | 4 files, 18 passed |
| Scratch vitest probes in /private/tmp/fw-lane-8 (estimateFromDescription unknowns, recipe energy check, barcode unknown) | kimchi stew -> Ribeye steak; dragon fruit -> Apple; 12 recipes energy-inconsistent; real UPC null |
| `npm run build` | exit 0 |
| `npm run lint` | exit 0 |
| `npm run typecheck` | exit 0 |
| `npm run test:unit` | 77 files, 586 passed |
| `npm ci --dry-run` | ok |
| `FUELWELL_TEST_SUITE=preview ... playwright test tests/smoke.spec.ts -g 'Log: barcode|Log: photo'` on port 3580 | 2 passed |
| secret-pattern scan of 956 tracked files with planted control | control hit, 0 real hits |
| NEXT_PUBLIC and client-bundle greps (.next/static) | no secret names in client chunks; control hit |
| `curl api.github.com/repos/RBarbieri13/FuelWell` (no auth) | HTTP 200 |
| `git ls-remote --heads origin handoff/claude-code-20261203` | 6c39b511 |

## Items
| ID | State | Evidence | Gap or unblocker |
|---|---|---|---|
| PRD-02.01 | gap | src/components/daily-detail/detail-surfaces.tsx:84,189-191 baseActivityLog appended unconditionally; src/components/daily-detail/calorie-balance-chart.tsx:289,292 buildSampleHistory always used; hasRealData true once activity signals exist; src/app/app/daily-review/page.tsx:17-27 preview vs signed-in split passes no gate into the surface; Activity page itself is gated: src/app/app/activity/page.tsx:131-133,140 | The sample timeline is gated on the activity page, but /app/fitness and Daily review append three hard-coded sample activities (Morning walk, Zone 2 ride, Mobility reset) to every account, and the energy chart renders 29 synthetic history days once any of them exists. (lane 1, P2) |
| PRD-02.02 | gap | src/components/daily-detail/detail-surfaces.tsx:189-191; Activity page is correct: src/app/app/activity/page.tsx:140-163 authenticated branch uses persisted workouts, loading, error alert and empty state; src/app/api/workout-log/route.ts:48-62 returns owner rows only | Signed-in /app/fitness and Daily review derive their list from persisted workouts plus the hard-coded sample rows, not from persisted events alone. (lane 1, P2) |
| PRD-02.03 | gap | src/app/app/activity/page.tsx:72 source: 'Logged'; src/components/daily-detail/detail-surfaces.tsx:174 maps source to Logged or Estimated; src/lib/coach/types.ts:33 source values | Signed-in activity timeline hard-codes the 'Logged' label on every row, including estimated-calorie and manual_activity entries, and shows no disconnected-signal state; the fitness view maps source separately. (lane 8, P3) |
| PRD-02.04 | gap | tests/unit/activity-timeline.test.ts ran, 1 passed (empty authenticated timeline, activity page only); src/components/daily-detail/detail-surfaces.tsx:84-100,191 | An empty signed-in account is clean on /app/activity but still sees sample activity on /app/fitness and Daily review (Morning walk 118 kcal counted as completed). (lane 1, P2) |
| PRD-02.05 | gap | tests/unit/activity-timeline.test.ts ran: owner-a events shown, owner-b not; activity page only; src/components/daily-detail/detail-surfaces.tsx:191 | On /app/activity a populated account sees only its own events, but fitness and Daily review add the sample rows beside them. (lane 1, P2) |
| PRD-02.06 | verified | tests/unit/activity-timeline.test.ts ran, 1 passed; preview render contains 'Walk detected' (sample rows); src/app/app/activity/page.tsx:55-60,131-133 sample rows shown only when preview, labeled Sample (SourceBadge at :103-112) | Page-level preview browser check not run in this pass. |
| PRD-02.07 | verified | docs/trello-acceptance/PRD-02.md records SHA, account mode, commands and skipped checks |  |

## Skipped or blocked checks
- No signed-in browser run (no accounts); signed-in behavior read from code and unit test with mocked hooks.
- I did not run a render test for fitness or daily review; the gap is from reading detail-surfaces.tsx:189-191.
