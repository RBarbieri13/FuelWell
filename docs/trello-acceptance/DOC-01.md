# DOC-01 | Publish current setup environment and release documentation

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
| DOC-01.01 | verified | README.md:1-38 current (version 1.4.0 matches package.json:3), docs/ENVIRONMENT.md, docs/RELEASE-RUNBOOK.md:14 'Dated release register'; /.env.local.example: 13 variables, all values empty (awk length check); tests/unit/maintained-doc-links.test.ts ran in full unit suite, 586 passed |  |
| DOC-01.02 | gap | README.md:38 generic sentence only; docs/ios-guide and docs/ui-loop not checked | Only 7 of ~30 top-level and docs/*.md files carry a historical label in their first 15 lines; the June 2026 handoffs, orchestration plan, coach audit and deployment runbook, goal-loop plan, DESIGN_PASS_REPORT and SURF_REPORT_* have none and are not named in the README index. (lane 8, P2) |
| DOC-01.03 | verified | README.md:28-36 'Current documentation' table is the index; tests/unit/maintained-doc-links.test.ts:5-14 checks links in README, ENVIRONMENT, RELEASE-RUNBOOK, build-dashboard README; passed in full suite; Manual link check of docs/WEB-VERIFICATION.md and docs/SUPABASE-MIGRATION-MANIFEST.md: no broken relative links | The test does not cover those two indexed docs. |
| DOC-01.04 | verified | Pattern scan of 956 tracked text files outside docs/handoff-20261203/private: 0 hits for JWT, sk-, AKIA, private key, ghp_, xox, re_, sb_secret, sbp_ patterns; positive control (planted AKIA file) was detected; /.env.local.example values all empty |  |
| DOC-01.05 | verified | Ran in lane-8 worktree at 88e3dc81 with no .env.local and no app credentials set: `npm run lint` exit 0, `npm run typecheck` exit 0, `npm run test:unit` 77 files 586 tests passed, `npm run build` exit 0; `npm ci --dry-run` succeeded (lockfile in sync); real npm ci not run | Full test:preview and /preview exploration not run; npx playwright install not run. Only 2 smoke specs ran. |
| DOC-01.06 | gap | src/ names: 37 distinct process.env names, all present in docs/ENVIRONMENT.md except CI (read at playwright.config.ts:25); comm of ENVIRONMENT.md names vs code names; tools/release/check-phase4-readiness.sh:52,76; tools/simulator-live/server.js:6; scripts/verify-coach-engine.mjs:4 | Variables read by scripts and tools or the Playwright config have no owner/scope/default entry in docs/ENVIRONMENT.md: CI, COACH_VERIFY_SMOKE, FUELWELL_SHOT_INTERVAL_MS, FUELWELL_SUPABASE_ENV_FILE, FUELWELL_SUPABASE_SERVICE_ROLE_KEY, FUELWELL_STAGING_BASE_URL (only listed in the historical-folder ENV-NAMES.md). (lane 8, P2) |
| DOC-01.07 | gap | docs/RELEASE-RUNBOOK.md:14-20; tests/unit/maintained-doc-links.test.ts:11 skips ^[a-z]+: links | The dated release register cites evidence as a private Gmail URL and GitHub run links, dated November 20, and the doc test skips external links, so nothing machine-checks or refreshes that evidence at this commit. (lane 7, P3) |
| DOC-01.08 | gap | head of each file read; no historical marker | Unlabeled June runbooks and handoffs still contain migration and deploy instructions (COACH-ENGINE-DEPLOYMENT-RUNBOOK-2026-06-20.md:12-15 'Required migration is present'; HANDOFF-COACH-AGENTIC-2026-06-12.md:68 'Migrations applied via MCP') with no banner pointing to docs/SUPABASE-MIGRATION-MANIFEST.md. (lane 8, P2) |
| DOC-01.09 | verified | docs/trello-acceptance/DOC-01.md records SHA, account mode, commands and skipped checks |  |

## Skipped or blocked checks
- npm ci real install, npx playwright install, full test:preview, /preview walkthrough.
- Hosted release evidence not rechecked (no sign-in).
