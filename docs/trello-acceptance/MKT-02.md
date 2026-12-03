# MKT-02 | Deduplicate and rate-limit founder welcome emails

- Commit: 88e3dc8149cca07a07fa23ac00e728f9769c717f
- Account mode: none (mocked providers, throwaway local Postgres 17)

## Commands run
| Command | Result |
|---|---|
| npx vitest run tests/unit/founders-signup.test.ts tests/unit/founders-email.test.ts | 2 files, 20 tests passed |
| run-db-gate.sh W 54406 marketing-signup.sql marketing-welcome-race.sh marketing-legacy-link.sql | 33 migrations, 3 passed, 0 failed |
| Regression: caller/recipient limits raised in migration, rerun marketing-signup.sql | FAIL `recipient quota missing`, reverted |
| Regression: founders insert conflict target changed, rerun two fixtures | both FAIL (unique violation), reverted; git status clean |

## Items
| ID | State | Evidence | Gap or unblocker |
|---|---|---|---|
| MKT-02.01 | verified | src/app/api/signup/route.ts:28 validate first, :37-43 capture RPC with caller and recipient hashes, :44-49 429 with Retry-After, :51-55 send only when the RPC returned a delivery_id<br>supabase/migrations/20261120110000_marketing_signup_delivery.sql:61-63 delivery row created only when the founders_100 insert returned an id<br>`run-db-gate.sh W 54406 tests/database/marketing-signup.sql tests/database/marketing-welcome-race.sh tests/database/marketing-legacy-link.sql`: 33 migrations applied, 3 fixtures passed, 0 failed; tests/unit/founders-signup.test.ts send-once and 429 tests passed<br>No explicit resend path exists; the item allows send only for a new signup, so none is needed | Abuse protection is rate limits only; no captcha or honeypot. Outside Vercel and Fly all callers share one bucket of 20 per hour (src/app/api/signup/route.ts:16-24, documented in docs/FOUNDERS-SIGNUP.md). |
| MKT-02.02 | verified | supabase/migrations/20261120110000_marketing_signup_delivery.sql:9-15 founders_welcome_deliveries with unique founder_id and state pending/accepted/failed<br>src/lib/email.ts:135 provider idempotencyKey founders-welcome/<job id>; src/app/api/signup/route.ts:53-66 outcome written to the ledger after the send and a ledger failure does not fail the signup<br>tests/unit/founders-signup.test.ts delivery-failure test passed: signup 200 and state failed (`npx vitest run tests/unit/founders-signup.test.ts tests/unit/founders-email.test.ts`: 2 files, 20 tests passed) | A pending job is never retried by code; docs/FOUNDERS-SIGNUP.md assigns reconciliation to an operator. |
| MKT-02.03 | verified | `run-db-gate.sh W 54406 tests/database/marketing-signup.sql tests/database/marketing-welcome-race.sh tests/database/marketing-legacy-link.sql`: 33 migrations applied, 3 fixtures passed, 0 failed; tests/database/marketing-signup.sql:10-16 second identical capture returns null delivery_id and founders_100 count stays 1<br>tests/unit/founders-signup.test.ts sends only for the transaction that inserted the new founder: sendFoundersWelcomeEmail called exactly once (`npx vitest run tests/unit/founders-signup.test.ts tests/unit/founders-email.test.ts`: 2 files, 20 tests passed) |  |
| MKT-02.04 | verified | tests/database/marketing-welcome-race.sh passed in the gate run (two concurrent transactions, exactly one delivery id and one duplicate); the script needs rg and ran<br>Deliberate regression in W (founders insert conflict target changed to (id)) made the race fixture fail with a unique-violation, then reverted with git checkout; git status clean |  |
| MKT-02.05 | verified | supabase/migrations/20261120110000_marketing_signup_delivery.sql:50-55 caller limit 20 and recipient limit 3 per UTC hour, counters stored in Postgres so every app instance shares them<br>tests/database/marketing-signup.sql:17-24 recipient limit and 21-call caller limit pass in the gate run<br>Deliberate regression in W (limits raised to 2000 and 300) made marketing-signup.sql fail with `recipient quota missing`, then reverted; git status clean |  |
| MKT-02.06 | verified | Only tests/unit/founders-email.test.ts references resend and it mocks the module with vi.mock; founders-signup.test.ts mocks @/lib/email; the key used is the string local-fixture<br>No provider key was set or used in this pass; tests passed (`npx vitest run tests/unit/founders-signup.test.ts tests/unit/founders-email.test.ts`: 2 files, 20 tests passed) |  |
| MKT-02.07 | verified | docs/trello-acceptance/MKT-02.md records commit, account mode none, commands with results and skipped checks |  |

## Skipped or blocked checks
Real delivery through Resend not run: owner-blocked (Provider spending ceiling and funded gateway). No provider key set. Multi-instance behaviour inferred from state living in Postgres, not run on two servers.
