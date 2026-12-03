# FuelWell iOS

This document describes today's shipping graph only. Whether FuelWell stays web-first or moves to native screens is the owner's decision and is not recorded here. See [the release runbook](../docs/RELEASE-RUNBOOK.md).

## What ships

The iPhone app is a release-bound WKWebView shell.

- Target: `FuelWellApp` in [project.yml](project.yml). Its only package dependency is `DesignSystem`.
- `DesignSystem` ships with the app, including the bundled brand fonts that the app registers at launch. The [Phase 4 brand fonts report](HANDOFF-REPORT-PHASE4-BRAND-FONTS.md) describes them; its native-only banner does not cover them.
- Code: [FuelWellApp/Sources](FuelWellApp/Sources). It validates the six release-binding fields, then opens the immutable web origin.
- Meals, plans, workouts, progress, groceries, settings and Coach are the web app's routes inside that shell.
- Sign-in uses the native browser session and returns to the bound origin through the `fuelwell` URL scheme.

## Native-only prototype

These packages and screens are built and unit tested on their own. No shipping screen reaches them.

- [Features/App](Features/App) and [Features/Nutrition](Features/Nutrition) (SwiftUI tabs and nutrition screens).
- [Packages](Packages) other than `DesignSystem`: `Core`, `AnthropicClient`, `SupabaseClient`, `HealthKitClient`, `Analytics`, `CrashReporting`, `NutritionDomain`, `Networking`, `Persistence`, `SubscriptionClient`.
- [supabase/archive](supabase/archive/README.md): the native prototype's SQL. It must not be applied to a web-chain database.

## Future

Everything the `HANDOFF-REPORT-*.md` files describe beyond the shell above is future work, not shipped behavior. That includes native nutrition, grocery list, recipes, restaurant guidance, HealthKit, subscriptions and Founding 100 commerce. Shipping any of it needs a reachable screen, a target dependency change, data-migration ownership and on-device acceptance.
