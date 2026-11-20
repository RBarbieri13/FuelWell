# Theme ownership and component states

| Surface | Maintainer role | Source and scope |
| --- | --- | --- |
| Public marketing | Public website maintainer | The marketing layout applies `.fw-legacy-marketing` to its subtree. Its marketing.css owns Inter body and control text, Outfit headings, primary #34D399 and public component styles. |
| Public redesign preview | Marketing preview maintainer | The `.v2` wrapper under `src/app/(marketing-preview)/v2` owns its Plus Jakarta Sans and Inter scales and prefixed colors. |
| Product, authentication and /preview | Web app maintainer | `src/app/layout.tsx` loads Hanken Grotesk, Quicksand and Geist Mono. `src/app/globals.css` owns their semantic roles, primary #15916C, component colors and application focus treatment. `src/lib/design/tones.ts` maps product data to these roles. The reference palette in `src/lib/design-tokens.ts` supports design production. |
| Native SwiftUI | iOS DesignSystem maintainer | `docs/ios-guide/DESIGN.md` and `ios/scripts/generate-theme.sh` produce Theme.swift. Run `ios/scripts/check-theme-drift.sh` after changes. Embedded web screens follow their web route's theme. |

## Reachable states

The Daily Review summary disclosure begins collapsed at 320 px and expanded at 1280 px. The keyboard moves focus to the full header control. Space toggles the panel, preserves focus and updates its announced expanded state. The target, focus ring and open/closed content use the same shared component. The existing preview snapshots in `docs/ui-loop/after-polish/` record historical desktop and mobile product appearance.

Run `npm run test:preview -- tests/theme-ownership.spec.ts tests/daily-review-ledger.spec.ts` for the scope and responsive control assertions. The compact ingredient sheet has separate keyboard, tab order and modal focus coverage in `tests/log-ingredient-drawer-accessibility.spec.ts`.

The following reference captures show the full clickable header before and after Space. The browser regression compares the disclosure indicator's pixels, checks the panel's visibility and confirms that keyboard focus stays on the header.

| Viewport | Initial header | After Space |
| --- | --- | --- |
| 320 px | [Collapsed](ui-loop/daily-review-states/summary-320-initial.png) | [Expanded](ui-loop/daily-review-states/summary-320-toggled.png) |
| 1280 px | [Expanded](ui-loop/daily-review-states/summary-1280-initial.png) | [Collapsed](ui-loop/daily-review-states/summary-1280-toggled.png) |
