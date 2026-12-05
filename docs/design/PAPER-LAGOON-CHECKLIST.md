> Historical document, dated 2026-12-04. Not current instructions. Use the [current setup and release index](../../README.md) for setup, migration and release decisions.

# Paper Lagoon redesign checklist

A record of one completed run: what was converted, how it was checked and what is open.

Branch `design/paper-lagoon`, stacked on `fix/ios-shell-hide-marketing-links`. Local commits only: nothing is pushed,
no pull request is open, nothing is deployed and no TestFlight build was started.

Source of the design: the Paper Lagoon handoff (README, tokens, screenshots 01 to 14). The handoff folder
`design_handoff_paper_lagoon/` is kept out of git through `.git/info/exclude`.

## Definition of done

| Gate | Result |
| --- | --- |
| Banned class tokens in product code (`font-black`, `fw-dark-panel`, `shadow-glow`, `from-primary-500`, `to-teal-`, `backdrop-blur`, `rounded-[`, `text-[10px]`, `text-[9px]`, `text-[8px]`, `text-[0.625rem]`, `red-`, `coral-`, hex literals in class names) | 0 hits over 278 product files |
| `npx tsc --noEmit` | clean |
| `npx eslint .` | clean for the repo. `npm run lint` also scans the untracked handoff folder and reports 3 errors inside `design_handoff_paper_lagoon/design_files`, which is reference material and not part of the app |
| `npm run test:unit` | 183 files, 1943 tests pass |
| `npm run build` | exit 0 |
| Playwright `preview` suite | 42 to 45 of 45 depending on the run. The only failures are `smoke.spec.ts` :35, :52, :69 and :120, in rotation: each loses its first click on `/app/log` before hydration finishes. The same four failed before the redesign (baseline run: 41 of 45), and each passes in most runs alone |
| Playwright `mobile` suite | 19 of 19 |
| Playwright `mock` suite | 5 of 5 with `TZ=UTC`. `coach.spec.ts:34` fails in other time zones, as it did before the redesign (the test seeds a UTC date) |
| Playwright `staging`, `live`, `candidate` suites | not run: they need real credentials. Static check instead: every literal role name, label, placeholder, text and test id in those ten spec files that existed in `src` before the work still exists |
| Marketing and v2 pages | 22 captures (11 routes at 390 and 1280) are pixel-identical to the captures taken before the work, and `theme-color` is unchanged |
| Every product route at 390 and 1280 | 30 routes captured before and after; three independent QA passes compared them with the handoff screenshots and README and repaired what was off |
| Horizontal overflow | none at 390 and 1280 on any captured route; the `mobile` suite covers 320, 375, 390 and 430 |
| Controls and links | every control and link from the "before" inventory is still present, except the removals listed under Decisions |

## Files

`[x]` means converted to Paper Lagoon, or read and found to need no change (reason given).
Marketing-only files are out of scope and are listed under "Left alone".

### 1. Tokens, fonts, root

- [x] `src/app/globals.css`  (foundation-tokens)
- [x] `src/app/layout.tsx`  (foundation-tokens, shell)

### 2. Shared primitives (src/components/ui)

- [x] `src/components/ui/badge.tsx`  (primitives)
- [x] `src/components/ui/button.tsx`  (primitives)
- [x] `src/components/ui/card.tsx`  (primitives)
- [x] `src/components/ui/chip.tsx`
- [x] `src/components/ui/dialog.tsx`  (primitives)
- [x] `src/components/ui/empty-state.tsx`  (primitives)
- [x] `src/components/ui/google-icon.tsx`: reviewed, no change needed (nothing to change (brand fills are SVG attributes, no banned classes)
- [x] `src/components/ui/icon-plate.tsx`  (primitives)
- [x] `src/components/ui/input.tsx`  (primitives)
- [x] `src/components/ui/list-card.tsx`
- [x] `src/components/ui/mint-block.tsx`
- [x] `src/components/ui/page-header.tsx`
- [x] `src/components/ui/page-skeleton.tsx`  (primitives)
- [x] `src/components/ui/progress-meter.tsx`  (primitives)
- [x] `src/components/ui/ring.tsx`
- [x] `src/components/ui/section-header.tsx`  (primitives)
- [x] `src/components/ui/segmented-control.tsx`
- [x] `src/components/ui/sheet.tsx`  (recipes)
- [x] `src/components/ui/skeleton.tsx`  (primitives)
- [x] `src/components/ui/split-bar.tsx`
- [x] `src/components/ui/stat-tile.tsx`
- [x] `src/components/ui/timeline.tsx`
- [x] `src/components/ui/toast.tsx`

### 3. App shell

- [x] `src/app/app/layout.tsx`  (shell)
- [x] `src/components/layout/mobile-header.tsx`  (shell)
- [x] `src/components/layout/mobile-nav.tsx`  (shell)
- [x] `src/components/layout/quick-log-menu.tsx`  (shell)
- [x] `src/components/layout/session-mode-tag.tsx`  (shell)
- [x] `src/components/layout/sidebar.tsx`  (shell)
- [x] `src/components/layout/top-bar.tsx`  (shell)
- [x] `src/components/layout/user-menu.tsx`  (shell)
- [x] `src/lib/goal-context-sync.tsx`  (log)
- [x] `src/lib/preferences-sync.tsx`

### 4. Screens: /app/activity

- [x] `src/app/app/activity/loading.tsx`  (activity-recovery-profile)
- [x] `src/app/app/activity/page.tsx`  (activity-recovery-profile)

### 4. Screens: /app/coach

- [x] `src/app/app/coach/attachments/page.tsx`  (coach-pages)
- [x] `src/app/app/coach/loading.tsx`  (coach-pages)
- [x] `src/app/app/coach/menu-review/page.tsx`  (coach-pages)
- [x] `src/app/app/coach/page.tsx`  (coach-pages)

### 4. Screens: /app/daily-review

- [x] `src/app/app/daily-review/loading.tsx`  (daily-detail)
- [x] `src/app/app/daily-review/page.tsx`: reviewed, no change needed (no styling in the file: server wrapper or logic only)

### 4. Screens: /app/dashboard

- [x] `src/app/app/dashboard/dashboard-client.tsx`  (dashboard)
- [x] `src/app/app/dashboard/dashboard-unavailable.tsx`  (dashboard)
- [x] `src/app/app/dashboard/error.tsx`: reviewed, no change needed (no styling in the file: server wrapper or logic only)
- [x] `src/app/app/dashboard/loading.tsx`  (dashboard)
- [x] `src/app/app/dashboard/page.tsx`: reviewed, no change needed (no styling in the file: server wrapper or logic only)
- [x] `src/app/app/dashboard/score/page.tsx`  (dashboard)

### 4. Screens: /app/fitness

- [x] `src/app/app/fitness/loading.tsx`  (daily-detail)
- [x] `src/app/app/fitness/page.tsx`: reviewed, no change needed (no styling in the file: server wrapper or logic only)

### 4. Screens: /app/grocery-list

- [x] `src/app/app/grocery-list/loading.tsx`  (groceries)
- [x] `src/app/app/grocery-list/page.tsx`  (groceries)

### 4. Screens: /app/launch-preflight

- [x] `src/app/app/launch-preflight/page.tsx`  (auth-misc)

### 4. Screens: /app/log

- [x] `src/app/app/log/loading.tsx`  (log)
- [x] `src/app/app/log/page.tsx`  (log, shell)

### 4. Screens: /app/meal-plan

- [x] `src/app/app/meal-plan/loading.tsx`  (recipes)
- [x] `src/app/app/meal-plan/page.tsx`  (recipes)

### 4. Screens: /app/nutrition

- [x] `src/app/app/nutrition/loading.tsx`  (daily-detail)
- [x] `src/app/app/nutrition/page.tsx`: reviewed, no change needed (no styling in the file: server wrapper or logic only)

### 4. Screens: /app/onboarding

- [x] `src/app/app/onboarding/page.tsx`  (onboarding, workouts)

### 4. Screens: /app/profile

- [x] `src/app/app/profile/loading.tsx`  (activity-recovery-profile)
- [x] `src/app/app/profile/page.tsx`  (activity-recovery-profile)
- [x] `src/app/app/profile/profile-client.tsx`  (activity-recovery-profile)

### 4. Screens: /app/progress

- [x] `src/app/app/progress/loading.tsx`  (progress)
- [x] `src/app/app/progress/page.tsx`: reviewed, no change needed (no visual markup; nothing to change)
- [x] `src/app/app/progress/progress-client.tsx`  (progress)

### 4. Screens: /app/recipes

- [x] `src/app/app/recipes/loading.tsx`  (recipes)
- [x] `src/app/app/recipes/page.tsx`  (recipes)

### 4. Screens: /app/recovery

- [x] `src/app/app/recovery/loading.tsx`  (activity-recovery-profile)
- [x] `src/app/app/recovery/page.tsx`  (activity-recovery-profile)

### 4. Screens: /app/settings

- [x] `src/app/app/settings/loading.tsx`  (settings)
- [x] `src/app/app/settings/page.tsx`  (settings)

### 4. Screens: /app/update-password

- [x] `src/app/app/update-password/page.tsx`: reviewed, no change needed (no styling in the file: server wrapper or logic only)
- [x] `src/app/app/update-password/password-form.tsx`  (auth-misc)

### 4. Screens: /app/workouts

- [x] `src/app/app/workouts/[id]/live/page.tsx`: reviewed, no change needed (no styling in the file: server wrapper or logic only)
- [x] `src/app/app/workouts/[id]/page.tsx`  (workouts)
- [x] `src/app/app/workouts/loading.tsx`  (workouts)
- [x] `src/app/app/workouts/page.tsx`: reviewed, no change needed (no styling in the file: server wrapper or logic only)

### 5. Auth

- [x] `src/app/(auth)/forgot-password/page.tsx`  (auth-misc)
- [x] `src/app/(auth)/layout.tsx`: reviewed, no change needed (no UI, no change)
- [x] `src/app/(auth)/login/page.tsx`  (auth-misc)
- [x] `src/app/(auth)/native-auth/callback/page.tsx`  (auth-misc)
- [x] `src/app/(auth)/signup/page.tsx`  (auth-misc)

### 6. Components: auth

- [x] `src/components/auth/auth-shell.tsx`  (auth-misc)
- [x] `src/components/auth/identity-store-boundary.tsx`: reviewed, no change needed (no UI, no change)
- [x] `src/components/auth/oauth-buttons.tsx`  (auth-misc)
- [x] `src/components/auth/preview-identity.tsx`: reviewed, no change needed (no UI, no change)
- [x] `src/components/auth/provider-icons.tsx`: reviewed, no change needed (no change: brand fills are SVG attributes, not classes)

### 6. Components: coach

- [x] `src/components/coach/artifacts/BodyLogConfirmCard.tsx`
- [x] `src/components/coach/artifacts/ConfirmCard.tsx`
- [x] `src/components/coach/artifacts/DailyRecapCard.tsx`
- [x] `src/components/coach/artifacts/FoodSearchResultsCard.tsx`
- [x] `src/components/coach/artifacts/GoalProgressCard.tsx`
- [x] `src/components/coach/artifacts/GroceryListCard.tsx`
- [x] `src/components/coach/artifacts/HealthScoreChip.tsx`
- [x] `src/components/coach/artifacts/InflowsOutflowsRing.tsx`
- [x] `src/components/coach/artifacts/MacroHistoryChart.tsx`
- [x] `src/components/coach/artifacts/MealDeletedCard.tsx`
- [x] `src/components/coach/artifacts/MealLoggedCard.tsx`
- [x] `src/components/coach/artifacts/MealPlanCard.tsx`
- [x] `src/components/coach/artifacts/MealSuggestionsCard.tsx`
- [x] `src/components/coach/artifacts/MetricExplainerCard.tsx`
- [x] `src/components/coach/artifacts/OpenPageCard.tsx`
- [x] `src/components/coach/artifacts/PreferencesUpdatedCard.tsx`
- [x] `src/components/coach/artifacts/QuickReplyChips.tsx`
- [x] `src/components/coach/artifacts/RecipeDetailCard.tsx`
- [x] `src/components/coach/artifacts/RecipeListCard.tsx`
- [x] `src/components/coach/artifacts/RestaurantPicksCard.tsx`
- [x] `src/components/coach/artifacts/StreamingTextBubble.tsx`
- [x] `src/components/coach/artifacts/TargetChangeProposalCard.tsx`
- [x] `src/components/coach/artifacts/TodaysPlateCard.tsx`
- [x] `src/components/coach/artifacts/UndoConfirmCard.tsx`
- [x] `src/components/coach/artifacts/WeeklyGoalReviewCard.tsx`
- [x] `src/components/coach/artifacts/WeightTrendSpark.tsx`
- [x] `src/components/coach/artifacts/WorkoutLoggedCard.tsx`
- [x] `src/components/coach/artifacts/WorkoutPlanCard.tsx`
- [x] `src/components/coach/artifacts/WorkoutSessionCard.tsx`
- [x] `src/components/coach/artifacts/WorkoutSuggestionsCard.tsx`
- [x] `src/components/coach/artifacts/index.tsx`
- [x] `src/components/coach/log-confirm-chip.tsx`  (coach-pages)
- [x] `src/components/coach/menu-save-action.tsx`  (coach-pages)

### 6. Components: daily-detail

- [x] `src/components/daily-detail/calorie-balance-chart.tsx`  (daily-detail)
- [x] `src/components/daily-detail/daily-review-section.tsx`  (daily-detail)
- [x] `src/components/daily-detail/detail-surfaces.tsx`  (daily-detail)
- [x] `src/components/daily-detail/fitness-workout-manager.tsx`  (daily-detail)
- [x] `src/components/daily-detail/nutrition-edit-panel.tsx`  (daily-detail)

### 6. Components: dashboard

- [x] `src/components/dashboard/calorie-ring.tsx`  (dashboard, primitives)
- [x] `src/components/dashboard/macro-bar.tsx`  (dashboard)
- [x] `src/components/dashboard/quick-actions.tsx`  (dashboard)

### 6. Components: food

- [x] `src/components/food/diet-filter-chips.tsx`  (log, recipes)
- [x] `src/components/food/preference-toggle.tsx`  (log)

### 6. Components: log

- [x] `src/components/log/barcode-lookup.tsx`  (log)
- [x] `src/components/log/custom-meal-form.tsx`  (log)
- [x] `src/components/log/food-search.tsx`  (log)
- [x] `src/components/log/goal-impact-card.tsx`  (log)
- [x] `src/components/log/logged-meals.tsx`  (log)
- [x] `src/components/log/photo-estimate-review.tsx`  (log)
- [x] `src/components/log/portion-picker.tsx`  (log)
- [x] `src/components/log/restaurant-finder.tsx`  (log)
- [x] `src/components/log/totals-summary.tsx`  (log)

### 6. Components: preview

- [x] `src/components/preview/route-health-console.tsx`  (auth-misc)

### 6. Components: progress

- [x] `src/components/progress/macro-stacked-bars.tsx`  (progress)
- [x] `src/components/progress/series-toggle.tsx`  (progress)

### 6. Components: recipes

- [x] `src/components/recipes/recipe-card.tsx`  (recipes)
- [x] `src/components/recipes/recipe-detail.tsx`  (recipes)

### 6. Components: settings

- [x] `src/components/settings/coach-activity.tsx`  (settings)
- [x] `src/components/settings/settings-client.tsx`  (settings)

### 6. Components: workouts

- [x] `src/components/workouts/live-workout-session.tsx`  (workouts)
- [x] `src/components/workouts/workout-log-actions.tsx`  (workouts)
- [x] `src/components/workouts/workouts-view.tsx`  (activity-recovery-profile, auth-misc, progress, workouts)

### 7. Other product routes

- [x] `src/app/ios-preview/page.tsx`  (auth-misc)
- [x] `src/app/not-found.tsx`  (auth-misc)
- [x] `src/app/preview/new-user/page.tsx`  (auth-misc)
- [x] `src/app/preview/page.tsx`  (auth-misc, shell)
- [x] `src/app/privacy/page.tsx`: reviewed, no change needed (no change needed; restyled through public-info-page)
- [x] `src/app/support/page.tsx`  (auth-misc)
- [x] `src/components/calendar-day-sync.tsx`: reviewed, no change needed (no styling in the file: server wrapper or logic only)

## Tests changed, and why

- `tests/mobile-component-clipping.spec.ts`: five locators pointed at `.fw-dark-panel`, a class the handoff removes.
  They now point at the element that replaced each dark panel (dashboard fuel card, Activity stat tiles, the
  workout recommendation block through `data-testid="workout-recommendation"`, the workout detail header). The Coach
  intro text assertion follows the handoff copy. The assertions themselves (visible, unclipped, readable) are unchanged.
- `tests/theme-ownership.spec.ts-snapshots/*.png` (4 files): the Daily Review disclosure chevron is 20px in the
  handoff, up from 16px, so the pixel baselines were regenerated. They were made on a Mac; if CI's Linux renderer
  differs by more than 3 pixels they need regenerating there.
- `tests/unit/auth-shell-ios-home-link.test.tsx` (new): pins that the auth pages do not link to the marketing site
  inside the iOS app shell.
- `tests/unit/des-01-theme-token-audit.test.ts`: not edited. It failed during the work because removed override
  classes left seven tokens with no consumer; those tokens were deleted, as README 13 and the test's own rule require.
- `docs/ui-loop/daily-review-states/*.png` (4 files): the reference captures linked from `docs/THEME-OWNERSHIP.md`
  were retaken in the new design.

## Decisions where the handoff did not map one to one

- Quick log menu has seven rows: Log meal, Log workout, Log single item, Ask coach, Add groceries, Recipes, Check
  progress. Snap photo, Scan barcode and Meal plan stay on the dashboard as pill links; Daily review is reached by
  the Review tab and the "Review the full day" row.
- Dashboard: the "Ask coach" tile and, on phones, the "Log meal" and "Daily review" tiles are gone because the tab
  bar and the Quick log menu already carry them. The week strip sits in the right column on desktop.
- Desktop rail is the fixed 92px rail from README 10, so "Collapse menu", "Resize menu" and the "Daily decision
  system" tagline are removed. The phone header no longer carries a page title pill.
- Quick log pill: on Coach it rests above the measured composer; it hides while the Log portion picker is open,
  because on short phones one portion button always sat under it (departs from README 8.16 for that step only).
- Receipts in Coach are mint blocks (README 8.9); the confirm card keeps the real button label "Yes, do it"
  where the README shows "Yes, log it".
- Settings section picker stays a native select, the workouts library stays a table and phones keep dropdown
  filters, because existing tests assert those structures.
- Recipes keeps the verdict "Find food that fits today." and gains Fits and Over tags.
- Recovery checklist rows are links styled as checkboxes, as in the real app.
- Auth pages drop the old panel copy and feature rows; the brand rail logo sits on a white pill for contrast.
- The 404 page keeps its links to `/` and `/features`.
- Text fields, selects and textareas show one focus indicator (the 2px ring from README 8.4); buttons, links and
  scroll regions keep the global 3px outline.
- `theme_color` in the manifest is unchanged; `background_color` is `#f1f6f3`.
- The Groceries add field placeholder reads "Add an item" (was "e.g. sparkling water").
- `theme-color`: the root layout keeps the marketing value `#e8f5f1`; the app, auth, privacy and support routes set
  `#f1f6f3` themselves. Marketing and v2 pages therefore keep their old browser chrome tint.

## Changes that are not appearance only

The brief was appearance and layout. These go further and are listed so they can be reviewed on their own:

- `ConfirmCard` printed "Items: [object Object]" for meal items; it now prints the item names.
- Coach page: a ref, one state value and a `ResizeObserver` measure the composer so the action panel ends above it
  on short phones. No handler, data or name changed. It falls back to the fixed position where `ResizeObserver`
  does not exist.
- `StreamingTextBubble` takes an `error` prop so a failed turn uses the coral error tones.
- Quick log pill (shell): measures the Coach composer the same way, and hides while an element marked
  `data-fw-quick-log-hide` is mounted (the Log portion picker sets it).
- App layout: `main` is `relative`, and its scroll padding top went from 4rem / 5.5rem to 0.75rem because the old
  value counted the header height twice.
- Desktop rail: the resize and collapse controls and their `fw-sidebar-width` / `fw-sidebar-collapsed` storage keys
  are gone. The Quick log pill stores its position under `fw-quick-log-position`.

## Left alone

- Marketing and v2: `src/app/(marketing)`, `src/app/(marketing-preview)`, `src/components/marketing`,
  `src/components/v2`, `marketing.css`, the root marketing components (navbar, footer, carousels, legal-page and the
  rest) and the marketing-only primitives `accordion`, `gradient-button`, `outline-button`, `section`, `label`,
  `separator`, `logo`.
- `ios/`: nothing touched. No native rewrite.
- API routes, data hooks, server actions, auth, release gates.

## Not verified

- A real iPhone or simulator. Everything was checked in Chromium. The iOS UI tests were not run; a script confirmed
  the labels they look for are present (tab names, "Today", "Log a meal", "Message Coach", "Workouts",
  "Grocery list").
- Signed-in states that need Supabase: update-password form, auth server and OAuth errors, forgot-password "sent"
  state, settings save and export errors. The delete-account dialog was seen only through a temporary patch.
- Onboarding steps 4 to 17 were checked by automated layout tests, not by eye.
- Log: the "Current meal" drawer, logged-item edit, the Nutrition "Edit meal" panel and the ring popover were not
  opened in the final QA pass.
- `staging`, `live` and `candidate` Playwright suites.

## Open after the redesign

Seen in the final QA passes and left as they are. Each is small; none blocks a control.

- The Quick log pill floats over whatever passes under its bottom-right corner while scrolling (README 8.16 design).
  Scrolling about 60px clears it. On Profile, the sign-out "Cancel" button sits under it at the very bottom edge.
- Coach on phones: the collapsed "Action" tab overlaps the right edge of the transcript.
- Coach from 768px to just under 1280px: the open action panel covers part of the header and transcript. From
  1280px it has its own column.
- Log custom meal form at 320px: the two long placeholders are cut at the field edge. Tests assert the copy.
- Diet filter chips on Log and Recipes wrap to a second row; README 8.3 describes one scrolling row.
- Plain empty lists (for example "No manual activity logged yet") draw the icon disc that README 8.12 reserves for
  empty states with an action. The Groceries empty panel mixes the two recipes.
- The open mint block on the dashboard has no serif sentence or suggestion rows (handoff screenshot 02): the app has
  no copy or data for them.
- Grocery desktop table benefit tags truncate with a title attribute.

## Not confirmed to be older than the redesign

- User menu links to `/app/settings#<section>` open Settings at the top instead of at the section, unless Settings
  was already loaded in that session. A direct load of the same address scrolls to the section. The cause looks like
  the loading skeleton committing before the section exists, and `loading.tsx`, the scrolling `main` and the section
  ids are all unchanged from before, but this was not run against the old build.

## Found during the work, older than the redesign, not fixed

- The desktop rail lights "Progress" on `/app/fitness`. README 8.15 would light Move; `tests/smoke.spec.ts:165`
  asserts Progress, so the real app's behaviour stays.

- `src/lib/use-goal-context.ts:410`: the store's server snapshot is the live client store, so a component that
  hydrates after the store is configured renders differently from the server HTML. That causes a hydration warning
  on `/app/log` and `/app/activity` and makes `smoke.spec.ts` :35, :52, :69 and :120 lose their first click. A
  two-line fix (a module-initial `serverSnapshot`, as `use-day-log.ts` does) was tried and removed the warning on
  all 15 app routes, but `tests/unit/dat-01-07-log-page-targets-not-loaded.test.tsx` renders the page with
  `renderToStaticMarkup` and relies on the current behaviour, so the fix was not kept. It needs that test moved to
  a client render first.
- `ios/FuelWellUITests/FuelWellCriticalPathUITests.swift` looks for "Daily detail" on the Review tab; the H1 has
  read "Daily review" since July.
- `tests/coach.spec.ts:34` seeds a UTC date and fails after 6pm Central.
- `tests/mobile-persistence-journeys.spec.ts:118` (`getByLabel("Day")` matches two elements) and `:285` plus
  `tests/recipe-planning.spec.ts:26` (a "Plan this meal" button that does not exist).
- Delete meal and delete workout have no confirmation step.
- Daily recap card reads "1 workouts". The Recipes "Best fit" banner shows even when every recipe is over.
- Settings delete dialog reads "expires at  shortly" when no expiry is loaded.
- Small desktop targets under 44px: `Button` size sm (36px), the like and dislike toggles (36px), choice chips
  (40px drawn, 44px hit area), Progress chart day bars on phones.
