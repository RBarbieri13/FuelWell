# DEV-01 | Extract cohesive feature modules after regression coverage exists

- Commit: 88e3dc8149cca07a07fa23ac00e728f9769c717f
- Account mode: none (preview sample user and local fixtures only; no hosted account, no provider key)

Environment: Worktree /Users/robert.barbieri/Developer/fw-lanes/lane-1, Node 22.20.0, `npm run build` first, then `FUELWELL_PLAYWRIGHT_SERVER_COMMAND='npm run start:test' FUELWELL_PLAYWRIGHT_REUSE_SERVER=0` on ports 3510 to 3514.

## Commands run
| Command | Result |
|---|---|
| `npm run test:preview -- --workers=2` | 37 passed, including daily-review-ledger.spec.ts x7 and theme-ownership.spec.ts x2 |
| `git show --stat 8bac1e1e`, `git diff --stat 6c39b511 HEAD -- src` | one source file, 6 lines |
| Read calorie-balance-chart.tsx:144-193 and :289 | generator embedded in the view file |

## Items
| ID | State | Evidence | Gap or unblocker |
|---|---|---|---|
| DEV-01.01 | verified | src/components/daily-detail/daily-review-section.tsx:7-88 is a self-contained disclosure view section, used at src/components/daily-detail/detail-surfaces.tsx:578,618,679; behaviour covered by tests/daily-review-ledger.spec.ts (7 passed) and tests/theme-ownership.spec.ts (2 passed) in test:preview; Only a view section was extracted. The phone-media-query subscription (detail-surfaces.tsx:311-323) and other logic stay inside the 1307-line detail-surfaces.tsx. |  |
| DEV-01.02 | gap | calorie-balance-chart.tsx:144-193 generator, called at :289. | The Daily Review chart component still embeds its own sample-history generator (buildSampleHistory, 29 synthetic days) in a 1099-line view file, while Progress keeps the equivalent in src/components/progress/sample-history.ts. Test needed: Move buildSampleHistory and macroSegmentsForTotals to a separate module, then run npm run test:unit plus test:preview daily-review-ledger.spec.ts and confirm the chart output is unchanged (unit test over the generator). |
| DEV-01.03 | verified | git show --stat 8bac1e1e: the only Daily Review source file touched is daily-review-section.tsx (6 lines); git diff --stat 6c39b511 HEAD -- src shows nothing else in src, so no repository-wide refactor |  |
| DEV-01.04 | verified | Diff to the selected module is 5 insertions and 1 deletion in daily-review-section.tsx (git diff --stat 6c39b511 HEAD -- src); tests/daily-review-ledger.spec.ts and tests/theme-ownership.spec.ts exercise it; both passed in test:preview |  |
| DEV-01.05 | verified | tests/daily-review-ledger.spec.ts:13-103 (aria-expanded, collapse and expand, no document overflow at 320/375/390/430) and tests/theme-ownership.spec.ts:36-45 (Space key toggles, focus stays, aria-expanded flips, chevron pixels) passed in test:preview; src/components/daily-detail/daily-review-section.tsx:44-45 keeps aria-expanded and aria-controls |  |
| DEV-01.06 | verified | Record: docs/trello-acceptance/DEV-01.md lists commit 88e3dc8149cca07a07fa23ac00e728f9769c717f, account mode, every command with its result and the skipped or blocked checks |  |

## Skipped or blocked checks
- Mobile WebKit and the staging-only Daily Review specs (daily-review-mobile) were not run beyond test:mobile:bounded.
