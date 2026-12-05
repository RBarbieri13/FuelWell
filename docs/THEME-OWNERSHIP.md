# Theme ownership and component states

| Surface | Maintainer role | Source and scope |
| --- | --- | --- |
| Public marketing | Public website maintainer | The marketing layout applies `.fw-legacy-marketing` to its subtree. Its marketing.css owns Inter body and control text, Outfit headings, primary #34D399 and public component styles. |
| Public redesign preview | Marketing preview maintainer | The `.v2` wrapper under `src/app/(marketing-preview)/v2` owns its Plus Jakarta Sans and Inter scales and prefixed colors. Its unstyled text still inherits Hanken Grotesk from the root layout, which loads it as `--font-fw-legacy-body` (not preloaded). A `:root:has(.fw-legacy-marketing)`, `:root:has(.v2)` block in `globals.css` pins the old body font, page wash, border colour, figure settings and h1 to h4 rule for both public scopes. |
| Product, authentication and /preview | Web app maintainer | `src/app/layout.tsx` loads Onest (body, `--font-fw-body`), Newsreader with the `opsz` axis (display and figures, `--font-fw-display`) and Geist Mono. `src/app/globals.css` owns their semantic roles, the Paper Lagoon tokens (flat page #F1F6F3, mint block, track, card and inner radii, e1 to e4 shadows), primary #15916C, component colors and application focus treatment. `src/lib/design/tones.ts` maps product data to these roles. The reference palette in `src/lib/design-tokens.ts` supports design production. `design_handoff_paper_lagoon/TOKENS_API.md` lists every class. |
| Native SwiftUI | iOS DesignSystem maintainer | `docs/ios-guide/DESIGN.md` and `ios/scripts/generate-theme.sh` produce Theme.swift. Run `ios/scripts/check-theme-drift.sh` after changes. Embedded web screens follow their web route's theme. |

## Reachable states

The Daily Review summary disclosure begins collapsed at 320 px and expanded at 1280 px. The keyboard moves focus to the full header control. Space toggles the panel, preserves focus and updates its announced expanded state. The target, focus ring and open/closed content use the same shared component. The existing preview snapshots in `docs/ui-loop/after-polish/` record historical desktop and mobile product appearance.

Run `npm run test:preview -- tests/theme-ownership.spec.ts tests/daily-review-ledger.spec.ts` for the scope and responsive control assertions. The compact ingredient sheet has separate keyboard, tab order and modal focus coverage in `tests/log-ingredient-drawer-accessibility.spec.ts`.

The following reference captures show the full clickable header before and after Space. The browser regression compares the disclosure indicator's pixels, checks the panel's visibility and confirms that keyboard focus stays on the header.

| Viewport | Initial header | After Space |
| --- | --- | --- |
| 320 px | [Collapsed](ui-loop/daily-review-states/summary-320-initial.png) | [Expanded](ui-loop/daily-review-states/summary-320-toggled.png) |
| 1280 px | [Expanded](ui-loop/daily-review-states/summary-1280-initial.png) | [Collapsed](ui-loop/daily-review-states/summary-1280-toggled.png) |

## Component states

These are the reachable product components and the states each has. Product tokens (primary #15916C and the semantic roles in `src/app/globals.css`) own all of them. The Daily Review disclosure chevron is the only component with pixel baselines. The others are covered by the behaviour specs named here, which assert state and layout but not pixels.

| Component | Reachable states | Covered by |
| --- | --- | --- |
| Daily Review disclosure section (`daily-review-section.tsx`) | collapsed, expanded, keyboard focus, Space toggle | `tests/theme-ownership.spec.ts` (chevron pixels at 320 and 1280 px), `tests/daily-review-ledger.spec.ts` |
| Energy ledger chart (`calorie-balance-chart.tsx`) | empty, today only (signed in), sample history (preview), intake and output shown or hidden | `tests/daily-review-ledger.spec.ts`, `tests/unit/prd-02-activity-source.test.ts` |
| Activity card and empty state (`detail-surfaces.tsx`, `ui/empty-state.tsx`) | logged, estimated, planned (preview samples), empty, loading, error | `tests/unit/prd-02-activity-source.test.ts` covers empty, populated and preview; `tests/unit/prd-02-02-loading.test.ts` and `tests/unit/trk-daily-review-load-states.test.ts` cover loading and error |
| Workout library chips and rows (`workouts-view.tsx`) | chip pressed or not, filtered, paginated | `tests/smoke.spec.ts` (Upper plus Strength, Cardio plus Recovery) |
| Ingredient sheet (`src/app/app/log/page.tsx`) | closed, open, modal focus, tab order | `tests/log-ingredient-drawer-accessibility.spec.ts` |
| Navigation links and controls | focus-visible, one interactive element per action, readable and unclipped at phone widths | `tests/semantic-link-controls.spec.ts`, `tests/mobile-component-clipping.spec.ts` |
| Meal card and buttons (`detail-surfaces.tsx`, `ui/button.tsx`) | meal card compact and full; button primary, secondary, tonal, ghost, danger, disabled, loading | no state-specific test |

Pixel baselines for these components are not committed. Baselines made on a Mac do not match the Linux renderer that CI uses, so they have to be generated by a CI run on the same renderer. That is an open owner step, not done here.

## Token audit

`tests/unit/des-01-theme-token-audit.test.ts` reads the four theme stylesheets. It fails when one token has two different values in the same scope, and it fails when a token is defined but nothing in `src` mentions it, directly or through its Tailwind utility class. `@utility` blocks are skipped for the first check because their repeated declarations are branches by value type. A token that is read only outside `src` (for example by the iOS generator) goes in the test's `KNOWN_UNUSED` list with the reason.
