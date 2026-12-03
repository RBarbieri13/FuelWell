# GOV-01 | Make the product repository private and verify integration access

- Commit: 88e3dc8149cca07a07fa23ac00e728f9769c717f
- Account mode: none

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
| GOV-01.01 | owner-blocked | Unauthenticated `curl https://api.github.com/repos/RBarbieri13/FuelWell` returned HTTP 200 on 2026-12-03, so the repository is not private yet; git remote origin https://github.com/RBarbieri13/FuelWell.git | Repo visibility decision |
| GOV-01.02 | owner-blocked | `git ls-remote --heads origin handoff/claude-code-20261203` -> 6c39b511ff8c3e22cf8d48a2bd4c52545c5b71b9; that branch already contains docs/handoff-20261203/ audit files and 3 tracked files under docs/handoff-20261203/private/ (names not opened, .cms extension), and the repo is publicly readable (HTTP 200); docs/handoff-20261203/private is not in .gitignore (git check-ignore printed nothing). Issues not checked. | Repo visibility decision |
| GOV-01.03 | gap | No scanner installed; my regex scan of the working tree (956 files) is not a history scan | Credential history scan not yet run; the orchestrator runs gitleaks in step 7 (lane 8, P1) |
| GOV-01.04 | gap | grep -rli 'risk memo' docs README.md tools: only ZACH-45.md, Board Register, Revision Tracker, ledger files | The separate repository risk memo is not present in the tracked tree outside private/ (only referenced in the board register and tracker), so its existence is not established. (lane 8, P3) |
| GOV-01.05 | owner-blocked | Unauthenticated GET api.github.com/repos/RBarbieri13/FuelWell returned 200 on 2026-12-03 | Repo visibility decision |
| GOV-01.06 | owner-blocked | Collaborator and Vercel/Fly integration access live in hosted settings; nothing local to read. .github/workflows/*.yml use secrets by name only | GitHub sign-in |
| GOV-01.07 | verified | `grep -rhoE NEXT_PUBLIC_[A-Z0-9_]+` over repo (excl node_modules, .next, docs): only NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY (public by design), NEXT_PUBLIC_APP_URL, NEXT_PUBLIC_SITE_URL, plus NEXT_PUBLIC_FUELWELL_PREVIEW_MODE only in tests; grep for NEXT_PUBLIC_*(SECRET/SERVICE/PRIVATE/PASSWORD/TOKEN): no match; next.config.ts:9-13 env block exposes only FUELWELL_COMPILED_GIT_SHA; 'use client' files reading non-public process.env: none; client files importing supabase server/service: none; SERVICE_ROLE readers are server files only (src/app/api/signup/route.ts, src/app/api/account/shared.ts, src/lib/live-launch-preflight.ts, src/lib/supabase/service.ts, src/lib/coach/confirmation.ts); Built .next/static: 0 chunks name any of the 30 non-public env names; control string 'Sample barcode match' found in 1 chunk |  |
| GOV-01.08 | owner-blocked | No local record of an owner visibility change exists; remote still reports public (HTTP 200) | Repo visibility decision |
| GOV-01.09 | verified | docs/trello-acceptance/GOV-01.md records SHA, account mode, commands and skipped checks |  |

## Skipped or blocked checks
- gitleaks history scan (orchestrator step 7).
- Collaborator, integration and visibility settings (hosted).
- GitHub issues not checked for security detail.
- docs/handoff-20261203/private not opened.
