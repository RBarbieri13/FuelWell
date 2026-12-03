# SEC-09 | Isolate Coach chat caches across browser accounts

- Commit: 88e3dc8149cca07a07fa23ac00e728f9769c717f
- Account mode: local fixture accounts (synthetic users inside throwaway local Postgres 17 clusters and mocked sessions in vitest); no hosted accounts

## Commands run
| Command | Result |
|---|---|
| `npx vitest run tests/unit/coach-*.test.ts tests/unit/tools.test.ts tests/unit/apply-mutation.test.ts tests/unit/account-switch-isolation.test.ts tests/unit/persistence.test.ts tests/unit/preview-session.test.ts tests/unit/grocery-repository.test.ts` (19 files, 221 tests passed) | pass |
| `npm run test:unit` (77 files, 586 tests passed) | pass |
| `npx vitest run --config /private/tmp/fw-lane-3/scratch/vitest.config.mts` (verifier probes in /private/tmp/fw-lane-3/scratch: token tampering, SEC-09 hydration, malformed snapshots, post-commit write failure; 11 + 17 passed) | pass; hydration for user B with failed history, empty history and foreign-account history shows no user A text |

## Items
| ID | State | Evidence | Gap or unblocker |
|---|---|---|---|
| SEC-09.01 | verified | src/lib/coach/client-store.ts:517-533 only the preview scope is written to browser storage (sessionStorage); signed-in history is never stored; src/lib/coach/client-store.ts:400-413 resetForIdentity clears items, queue, conversation and cursor on identity change; :415-425 starts from an empty, unhydrated state until history resolves; src/lib/coach/client-store.ts:149-164 authenticated history, including an empty list, is authoritative; src/lib/coach/chat-storage.ts:5-38 keys are scoped by user id or preview; tests/unit/coach-client-store.test.ts ran, passed (empty history authoritative, mismatched history refused) | No cache is kept for signed-in chat, so scoping is by absence. |
| SEC-09.02 | verified | src/lib/coach/client-store.ts:166-181 a failed history read shows an error item and never substitutes local content; src/lib/coach/client-store.ts:848-857 retry uses lastTurnRef, which is cleared on identity change (:404); tests/unit/authenticated-storage-authority.test.ts:152 ran, passed (local history not used after server failure) |  |
| SEC-09.03 | gap | Partial proof only: authenticated-storage-authority.test.ts:297 (guard aborts on A to B), :152 (history failure shows no local text), coach-client-store.test.ts (empty and mismatched history), and the scratch probe all pass | No test drives the A to logout to B or A to expired session to B sequence through useCoachChat; only the pure hydration function and identity guard are tested, and the hook's reset on identity change is unexercised. (P1, lane 3; test: A hook-level or browser test that signs in as A with messages, signs out, signs in as B with an empty history and with a failing history request, and asserts no A text; plus the expired-session variant.) |
| SEC-09.04 | gap | Partial proof only: client-store.ts:122-136 and :462-468 read the preview key from sessionStorage and only in preview authority mode; scratch probe shows the hydration function uses local content only when unauthenticated | No repository test covers Coach preview history staying separate from signed-in accounts; the preview isolation tests cover preferences, units and goals, not chat. (P1, lane 3; test: A test that stores a preview chat, switches to a signed-in user and back, and asserts neither side sees the other's messages.) |
| SEC-09.05 | verified | This file records the commit, account mode, commands and skipped checks |  |

## Skipped or blocked checks
- Browser run of A to logout to B (needs the Playwright suite and fixture sessions): not run, lane notes exclude browser suites.
- No jsdom or React hook test harness exists in package.json, so hook behaviour was read, not executed.
