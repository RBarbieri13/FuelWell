# DAT-06 | Preserve grocery source and category metadata through Coach changes

- Commit: 88e3dc8149cca07a07fa23ac00e728f9769c717f
- Account mode: local fixture accounts (synthetic users inside throwaway local Postgres 17 clusters and mocked sessions in vitest); no hosted accounts

## Commands run
| Command | Result |
|---|---|
| `run-db-gate.sh W 54403` (all 14 fixtures, PG 17.12, 33 migrations: 14 PASS, 0 FAIL) | pass |
| `npx vitest run tests/unit/coach-*.test.ts tests/unit/tools.test.ts tests/unit/apply-mutation.test.ts tests/unit/account-switch-isolation.test.ts tests/unit/persistence.test.ts tests/unit/preview-session.test.ts tests/unit/grocery-repository.test.ts` (19 files, 221 tests passed) | pass |
| `npm run test:unit` (77 files, 586 tests passed) | pass |

## Items
| ID | State | Evidence | Gap or unblocker |
|---|---|---|---|
| DAT-06.01 | verified | supabase/migrations/20261118000200_coach_atomic_confirmations.sql:239-251 save_coach_grocery_change updates only name, quantity, unit, quantity_text, checked and position on conflict, leaving category, notes and source_recipe_id untouched; src/lib/use-grocery-list.ts:415-436 applyCoachGrocery spreads the existing rich item before applying the Coach fields; tests/database/coach-undo.sql:46-51 ran, PASS | Mechanism is a whole-list replace guarded by the revision, with a lossless column subset, not per-item commands. |
| DAT-06.02 | verified | src/lib/coach/types.ts:38-43 and src/lib/coach/tools/lifestyle-tools.ts:108-111 the model sees name, quantity and checked only; src/lib/use-grocery-list.ts:438-450 toCoachGrocery is the projection; the SQL function owns the persisted columns |  |
| DAT-06.03 | verified | tests/database/coach-undo.sql:43-51 a recipe-derived item (category Pantry, notes with source, servingSize, classification, vitaminBenefit) survives a Coach add that checks it and adds Milk, ran, PASS | The regression is at SQL level, not through the route or a recipe tool. |
| DAT-06.04 | verified | tests/database/coach-undo.sql:47-65 add and check keep category and notes; undo restores the same original rows (before_rows equals after_rows), ran, PASS; tests/unit/coach-mutation-persistence.test.ts ran, passed (grocery inverse preserved) | Check is the same SQL function as add. |
| DAT-06.05 | gap | Partial proof: tests/database/coach-undo.sql keeps notes.source and category in the database; src/lib/grocery-repository.ts:65-80 maps them back; src/app/app/grocery-list/page.tsx:229-267 filters by source | No test chains a Coach add or check to a reload and the recipe filter result; the browser recipe-filter test uses no Coach change and the SQL fixture does not run the mapper. (P2, lane 5; test: A test that saves a Coach grocery change over rich rows, reloads with loadGroceryList, and asserts the per-source item sets match those before the change.) |
| DAT-06.06 | verified | This file records the commit, account mode, commands and skipped checks |  |

## Skipped or blocked checks
- Browser recipe filter after reload (tests/grocery-mobile.spec.ts): not run.
- Items Coach newly adds get category Other and source Coach by design (migration :242-244); no recipe category is carried for them.
