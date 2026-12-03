# PRD-01 | Define production barcode photo and nutrition data provenance

- Commit: 88e3dc8149cca07a07fa23ac00e728f9769c717f
- Account mode: preview sample user (smoke specs); no signed-in account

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
| PRD-01.01 | owner-blocked | src/lib/food/barcode-adapter.ts:5,28-31 provider is only fuelwell_seed, verified:false, sourceNote says sample demo catalog; src/components/log/barcode-lookup.tsx:162 badge 'Sample barcode match'; src/lib/fuelwell-data.ts:26 label 'Sample barcode · database nutrition'; src/components/log/photo-estimate-review.tsx:95,170 no auto-log, review required; saved source persists (src/lib/day-log-repository.ts:14,37; migration 20261120000100 CHECK list); `npx vitest run tests/unit/barcode-adapter.test.ts` 2 passed; smoke 'Log: barcode lookup' and 'Log: photo draft' 2 passed on port 3580 | Food data rights approval |
| PRD-01.02 | gap | Probe (scratch vitest, not committed): 12 recipes: tofu-salad-speedy, tofu-breakfast-skillet-classic, tofu-breakfast-skillet-speedy, tofu-protein-snack-classic, tofu-protein-snack-speedy, tofu-protein-snack-high-volume, tofu-protein-snack-post-workout, tofu-soup-speedy, tofu-smoothie-classic, tofu-smoothie-speedy, tofu-smoothie-high-volume, tofu-smoothie-post-workout; tests/unit/seed-data-verifier.test.ts:24-55 ran, 4 files 18 tests passed; allergen check only at :48; Declared allergens matched my probe patterns for egg, peanut, tree nut, shellfish, fish, gluten (0 misses), so no wrong allergen was found, only missing test coverage | Seed validator does not check recipe calories against macros (12 recipes have calories more than 15% below fiber-adjusted macro energy) and asserts only 3 of 9 allergen classes against ingredients; foods carry no allergen data. (lane 8, P2) |
| PRD-01.03 | owner-blocked | src/lib/food/barcode-adapter.ts:5 provider type is the single literal fuelwell_seed; no provider integration exists; docs/GOAL-BASED-MEAL-LOGGING-LOOP-2026-06-12.md:277 lists the provider as an open question; no maintained doc records licensing as a dependency | Food data rights approval |
| PRD-01.04 | owner-blocked | Probe (scratch vitest): lookupBarcode('012345678905') returned null; catalog holds 5 sample codes at src/lib/food/barcode-adapter.ts:11-17; src/app/api/food/barcode/route.ts returns 404 'outside the sample catalog' for others | Food data rights approval |
| PRD-01.05 | gap | src/lib/food/photo-estimate.ts:25-27 searchFoods(name,1)[0] taken unconditionally; Barcode half is fine: tests/unit/barcode-adapter.test.ts unknown and malformed return null; route 404 | Photo and description estimates map an unknown food to the nearest fuzzy hit with no confidence check (probe: 'kimchi stew' -> Ribeye steak, grilled; 'dragon fruit' -> Apple); the vision path shares candidateFromName. (lane 4, P2) |
| PRD-01.06 | gap | src/app/(marketing)/features/page.tsx:67,70,71; src/lib/coach/tools/meal-tools.ts:281; In-product half read: src/components/log/photo-estimate-review.tsx:75-86 estimate() never calls onLogCandidate; only the 'Save reviewed' button at :235 does; smoke 'Log: photo draft' passed (it does not assert nothing is saved before the click) | Public features page says FuelWell 'logs your macros instantly', 'Scan packaged items for instant nutrition data' and 'Auto-estimate portions', contradicting review-before-save and a 5-code sample catalog; Coach log_custom_meal labels model-supplied macros 'manual' and I did not trace whether a photo attachment can reach it. (lane 6, P2) |
| PRD-01.07 | verified | src/components/log/photo-estimate-review.tsx:170,197 result source note and 'Assumed portion' badge per candidate; src/lib/fuelwell-data.ts:26 'Photo estimate · assumed portion'; src/components/log/logged-meals.tsx:240 label shown on saved items; tests/smoke.spec.ts:129-131 asserts label visible and after reload; ran, passed (port 3580); src/components/recipes/recipe-detail.tsx:344 recipe estimate wording |  |
| PRD-01.08 | verified | docs/trello-acceptance/PRD-01.md records SHA, account mode, commands and skipped checks |  |

## Skipped or blocked checks
- Provider choice, licensing and real product codes (Food data rights approval).
- Full test:preview and mobile suites not run; only two smoke specs.
- Coach photo-attachment logging path not traced.
