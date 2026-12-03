# DES-01 | Document scoped theme ownership and component-state baselines

- Commit: 88e3dc8149cca07a07fa23ac00e728f9769c717f
- Account mode: none (preview sample user and local fixtures only; no hosted account, no provider key)

Environment: Worktree /Users/robert.barbieri/Developer/fw-lanes/lane-1, Node 22.20.0, `npm run build` first, then `FUELWELL_PLAYWRIGHT_SERVER_COMMAND='npm run start:test' FUELWELL_PLAYWRIGHT_REUSE_SERVER=0` on ports 3510 to 3514.

## Commands run
| Command | Result |
|---|---|
| `npm run test:preview -- --workers=2` | 37 passed, including tests/theme-ownership.spec.ts x2 |
| `npm run test:mobile:bounded -- --workers=2` (port 3107) | 38 passed (chromium and mobile-webkit) |
| Browser probe of / and /app/log on the built app, stylesheet scan for `fw-legacy-marketing` | / 1 sheet, /app/log 0 sheets |
| Pixel compare of docs/ui-loop/daily-review-states/*.png with this run's captures | same size, thousands of pixels differ (font), illustrative only |
| `git diff --stat 6c39b511 HEAD -- src` | 1 file, 5 insertions, 1 deletion |

## Items
| ID | State | Evidence | Gap or unblocker |
|---|---|---|---|
| DES-01.01 | gap | docs/ui-loop/daily-review-states/*.png (header captures) differ from today's render by thousands of pixels because the captures used a fallback font; they are illustrative, not enforced. Only the chevron crop is compared (theme-ownership.spec.ts:31). | Token ownership is documented (docs/THEME-OWNERSHIP.md), but the only visual baselines are four 16x16 crops of one component, the Daily Review disclosure chevron, so there are no baselines for other reachable product components; the unused or contradictory definition cleanup could not be established. Test needed: Add toHaveScreenshot baselines at 320 and 1280 px for a short list of reachable product components (for example meal card, workout row, ingredient sheet, primary button states) and document each in THEME-OWNERSHIP.md; docs part goes to lane 8. |
| DES-01.02 | verified | git diff --stat 6c39b511 HEAD -- src shows one file, src/components/daily-detail/daily-review-section.tsx, 5 insertions 1 deletion; no restyling pass in this commit range; Negative item; proof is limited to the diff since 6c39b511. |  |
| DES-01.03 | verified | docs/THEME-OWNERSHIP.md table lists four layers with maintainer role and scope; checked against code: src/app/(marketing)/layout.tsx:51 applies fw-legacy-marketing, :2 loads Inter and Outfit; src/app/(marketing)/marketing.css:56,64 scope --primary #34D399; src/app/(marketing-preview)/v2/layout.tsx:2 Plus Jakarta Sans and Inter, globals-v2.css:4,6 .v2 and --v2-primary; src/app/layout.tsx:2 Hanken Grotesk, Quicksand, Geist Mono; src/app/globals.css:211 --primary #15916c; src/lib/design/tones.ts, src/lib/design-tokens.ts, docs/ios-guide/DESIGN.md, ios/scripts/generate-theme.sh, ios/scripts/check-theme-drift.sh and ios/Packages/DesignSystem/.../Theme.swift all exist; .github/workflows/ios-ci.yml:62-63 runs the drift check |  |
| DES-01.04 | verified | tests/theme-ownership.spec.ts:4-27 ran in test:preview, 2 passed: / has .fw-legacy-marketing with --primary #34d399; /preview and /app/daily-review have none and resolve --primary #15916c; Browser probe on the built app: /app/log loaded 0 stylesheets containing fw-legacy-marketing, / loaded 1; marketing.css also defines unscoped utility classes (.font-heading, .gradient-brand, .animate-*, .glass) inside @layer utilities; a direct load of /app/log did not include that sheet, but client-side navigation from a marketing page into /app was not exercised. |  |
| DES-01.05 | verified | tests/theme-ownership.spec.ts:4,31-34 toHaveScreenshot of the chevron, maxDiffPixels 3, at 320 and 1280 px, initial and toggled; four baselines in tests/theme-ownership.spec.ts-snapshots/; test:preview 37 passed; test:mobile:bounded 38 passed (chromium and mobile-webkit) for compact layout; Pixel baselines cover one 16x16 element; broader component coverage is the DES-01.01 gap. |  |
| DES-01.06 | verified | Record: docs/trello-acceptance/DES-01.md lists commit 88e3dc8149cca07a07fa23ac00e728f9769c717f, account mode, every command with its result and the skipped or blocked checks |  |

## Skipped or blocked checks
- Cross-navigation from a marketing page into /app (client-side) was not exercised; marketing.css has unscoped utility classes.
- The cleanup of unused or contradictory token definitions was not audited.
- No visual baseline refreshed.
