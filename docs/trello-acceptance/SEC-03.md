# SEC-03 | Require account authorization and metering for photo inference

- Commit: 88e3dc8149cca07a07fa23ac00e728f9769c717f
- Account mode: local fixture accounts (synthetic rows in a throwaway local Postgres 17, plus unit mocks; no real sign-in, no provider key, preview sample user never reaches metering)

## Commands run
| Command | Result |
|---|---|
| export PATH=/Users/robert.barbieri/.nvm/versions/node/v22.20.0/bin:$PATH; cd W; `npx vitest run` on 12 lane files (launch-preflight-route, launch-preflight, live-launch-preflight, paid-usage, photo-estimate-route, photo-estimate, provider-health, release-observations, coach-turn-provider-access, coach-provider-client, coach-client-store, ci-release-gates) | 12 files, 74 tests passed |
| `npm run test:unit` in W | 77 files, 586 tests passed |
| `run-db-gate.sh W 54404 tests/database/coach-metering.sh tests/database/release-probes.sh` | migrations applied: 33, Postgres 17.12; coach-metering.sh PASS, release-probes.sh PASS |
| Mutation: removed `FOR UPDATE` locks in coach_reserve_usage (W, reverted with `git checkout`), reran coach-metering.sh | FAIL `Unexpected concurrent results: reserved reserved`, so the gate detects a lost lock |
| Mutation: appended `GRANT INSERT, UPDATE ON public.coach_usage TO authenticated` (W, reverted), reran coach-metering.sh | FAIL `Untrusted write access or mutable audit log` |
| `vitest run --config /private/tmp/fw-lane-4/scratch/vitest.config.ts` (scratch extra.test.ts, probe.test.ts, not in repo) | 2 files, 21 tests passed |
| `run-db-gate.sh W 54404 /private/tmp/fw-lane-4/scratch/db-extra.sh` (scratch, not in repo) | PASS; six racing sessions gave 2 reserved, 4 budget |
| `run-db-gate.sh W 54404 /private/tmp/fw-lane-4/scratch/db-delete.sh` (scratch, not in repo) | FAIL by design: after a confirmed account deletion another plan member can reserve spend that was refused before |
| `git -C W status --short` | prints nothing after the mutation runs |

## Items
| ID | State | Evidence | Gap or unblocker |
|---|---|---|---|
| SEC-03.01 | verified | src/app/api/food/photo-estimate/route.ts:47-48 readBoundedJson caps the body at 7.01 MB before parse; :84-90 requires a signed-in user for image inference; src/app/api/food/photo-estimate/route.ts:92 per-network throttle, then :93 estimateFromImage; src/lib/food/photo-estimate.ts:108 every image call goes through meteredProviderCall('photo'); src/lib/coach/photo-network-limit.ts:8-18 trusted client-IP header and HMAC secret are required, otherwise 'unavailable'; supabase/migrations/20261120000200_photo_network_limit.sql:11-30 server-only counter; tests/database/coach-metering.sh:64-69 network quota ran, PASS; account throttle: coach_reserve_usage per-member per-minute limit (migration 20261118090000:107-109) | Per-network throttle depends on the deployment ingress overwriting PHOTO_CLIENT_IP_HEADER with one client address. That is a hosted setting, not checked here. |
| SEC-03.02 | verified | src/app/api/food/photo-estimate/route.ts:71-78 image inference needs PHOTO_LOGGING_ENABLED === 'true'; src/lib/food/photo-estimate.ts:67-76 repeats the check; docs/ENVIRONMENT.md:18 documents the switch as off unless explicitly true; the variable is not set in fly.toml, Dockerfile, .env.local.example or any workflow (grep); tests/unit/photo-estimate-route.test.ts 'keeps description-only and disabled-mode requests deterministic', tests/unit/photo-estimate.test.ts 'honors the kill switch' ran, passed |  |
| SEC-03.03 | verified | tests/unit/photo-estimate-route.test.ts 'rejects unauthenticated paid image inference with zero provider calls' ran, passed (401); scratch extra.test.ts: an auth lookup that returns an error with a user is treated as anonymous, 401, estimateFromImage not called (ran, passed); src/app/api/food/photo-estimate/route.ts:86-90 |  |
| SEC-03.04 | verified | tests/unit/photo-estimate-route.test.ts disabled-mode case: createClient and estimateFromImage not called (ran, passed); tests/unit/photo-estimate.test.ts 'honors the kill switch': provider create not called (ran, passed); scratch extra.test.ts: kill switch unset, image request returns without createClient or estimateFromImage (ran, passed) |  |
| SEC-03.05 | verified | tests/unit/photo-estimate.test.ts 'reports successful vision usage': rpc call 1 reserve, call 2 coach_settle_usage with p_user, p_input 120, p_output 30 (ran, passed); tests/database/coach-metering.sh:78-82 settle writes exactly one coach_usage row (PASS); src/lib/coach/paid-usage.ts:53-76 reserve before call, settle after | Mock provider and local Postgres only. No real metered call was made. |
| SEC-03.06 | verified | tests/unit/photo-estimate-route.test.ts 'rejects invalid and oversized input before auth or provider work': 413, createClient not called (ran, passed); scratch extra.test.ts: a chunked 7.1 MB body with no Content-Length returns 413 and never reaches createClient or estimateFromImage (ran, passed); src/lib/bounded-json.ts:3-18 counts bytes while reading and cancels the stream |  |
| SEC-03.07 | verified | /Users/robert.barbieri/Developer/FuelWell-Claude-Handoff-20261203/docs/trello-acceptance/SEC-03.md records full SHA 88e3dc8149cca07a07fa23ac00e728f9769c717f, account mode, commands with results and blocked checks |  |

## Skipped or blocked checks
- No real photo inference ran. Provider, kill-switch value and PHOTO_CLIENT_IP_HEADER on the hosted deployment were not checked (Provider spending ceiling and funded gateway; Approved immutable deployment).
- Scratch evidence lives under /private/tmp/fw-lane-4/scratch and is not part of the repo; items that rest only on it carry a note or a gap.
- Rule used for owner-blocked: only where the item text itself needs real inference or a hosted account.
