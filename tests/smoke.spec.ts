import { expectCardioConditioningResults, expectUpperStrengthResults } from "./helpers/workout-results";
import { test, expect, type Page } from "./helpers/test";

/**
 * FuelWell smoke suite (Section D2). Verifies the meeting-decision surfaces
 * render and their core interactions work end-to-end against the dev server in
 * preview mode. Each test uses a fresh context, so localStorage starts clean.
 */

test("preview bypass: dashboard renders without auth", async ({ page }) => {
  await page.goto("/app/dashboard");
  // TDY-01 replaced the "Today's decision" block with the next-step block, eyebrow "Next · <meal>".
  await expect(page.getByRole("region", { name: "Next step" })).toBeVisible();
  await expect(page.getByText(/^Next · /)).toBeVisible();
});

test("Health Score is a compact chip + working detail page, not a hero surface", async ({
  page,
}) => {
  await page.goto("/app/dashboard");
  // The only score surface on the dashboard is the compact chip linking to detail.
  const chip = page.getByRole("link", { name: /Health score/i });
  await expect(chip).toBeVisible();
  // The old prominent "Score inputs" section is gone (de-emphasis).
  await expect(page.getByRole("heading", { name: "Score inputs" })).toHaveCount(0);
  // Detail page still fully functional.
  await chip.click();
  await expect(page).toHaveURL(/\/app\/dashboard\/score/);
});

// The Log page marks itself once React has hydrated, so clicks land on live handlers.
async function openLog(page: Page, path = "/app/log") {
  await page.goto(path);
  await expect(page.locator("[data-log-ready]")).toBeAttached();
}

// LOG-02: foods collect in the meal tray, and one button logs the whole meal.
async function logTray(page: Page) {
  await page.getByRole("button", { name: /^Log (breakfast|lunch|dinner|snack)( · [\d,]+ kcal)?$/ }).first().click();
}

test("Log: live food search returns ranked results", async ({ page }) => {
  await openLog(page);
  await page.getByPlaceholder(/^Search [\d,]+ foods$/).fill("chicken");
  await expect(page.getByRole("button", { name: /Choose .*hicken/i }).first()).toBeVisible();
});

test("Log: every way to log is reachable from the page and by ?mode=", async ({ page }) => {
  for (const [tile, mode, ready] of [
    ["Scan", "scan", "Barcode number"],
    ["Photo", "photo", "Describe visible foods"],
    ["Eat out", "restaurant", "Search restaurant menu items"],
  ] as const) {
    await openLog(page);
    await page.getByRole("navigation", { name: "Other ways to log" }).getByRole("button", { name: tile }).click();
    await expect(page.getByLabel(ready)).toBeVisible();
    await openLog(page, `/app/log?mode=${mode}`);
    await expect(page.getByLabel(ready)).toBeVisible();
  }
  await openLog(page, "/app/log?mode=search");
  await expect(page.getByPlaceholder(/^Search [\d,]+ foods$/)).toBeVisible();
});

test("Log: add-your-own custom meal creates an entry / updates the day log", async ({
  page,
}) => {
  await openLog(page);
  await page.getByRole("button", { name: "Add your own meal" }).click();
  await page.getByPlaceholder("Homemade chili").fill("Smoke Test Meal");
  await page.getByLabel("Protein g", { exact: true }).fill("30");
  await page.getByLabel("Carbs g", { exact: true }).fill("40");
  await page.getByLabel("Fat g", { exact: true }).fill("15");
  await page.getByLabel("Calories", { exact: true }).fill("450");
  await page.getByRole("button", { name: /^Add to/i }).click();
  await logTray(page);
  // The new meal shows up in today's logged meals (shared useDayLog store).
  await expect(page.getByText("Smoke Test Meal").first()).toBeVisible();
  await expect(page.getByText(/Smoke Test Meal logged/).first()).toBeVisible();
});

test("Log: barcode lookup saves through reviewed portion and shows goal impact", async ({
  page,
}) => {
  await openLog(page);
  await page.getByRole("button", { name: "Scan" }).click();
  await page.getByLabel("Barcode number").fill("000000000104");
  await page.getByRole("button", { name: /Look up/i }).click();
  await expect(page.getByText(/Sample code · food database/)).toBeVisible();
  await page.getByRole("radio", { name: "Standard 140 g" }).click();
  await page.getByRole("button", { name: /^Log on its own now/ }).click();
  await expect(page.getByText(/Chicken breast, grilled logged to \w+ · \d+ kcal/i)).toBeVisible();
  await expect(page.getByText("Goal impact · Database estimate")).toBeVisible();
  // LOG-11: the source is read out with each item and shown once under the meal.
  await expect(page.getByText("Sample barcode · database nutrition").filter({ visible: true }).first()).toBeVisible();
  await page.reload();
  await expect(page.getByText("Sample barcode · database nutrition").filter({ visible: true }).first()).toBeVisible();
});

test("Log: restaurant menu search logs a goal-aware menu item", async ({ page }) => {
  await page.route("**/api/restaurants/nearby?**", async (route) => {
    await route.fulfill({
      json: {
        center: { lat: 41.8781, lon: -87.6298, label: "Chicago" },
        places: [
          {
            id: "mock-cava",
            name: "CAVA",
            lat: 41.879,
            lon: -87.63,
            distanceMiles: 0.2,
            category: "fast_food",
            matchedRestaurantId: "cava",
            matchedRestaurantName: "CAVA",
          },
          {
            id: "mock-local",
            name: "Local Grill",
            lat: 41.877,
            lon: -87.628,
            distanceMiles: 0.4,
            category: "restaurant",
            matchedRestaurantId: null,
            matchedRestaurantName: null,
          },
        ],
        fallbackRestaurantIds: ["chipotle", "sweetgreen"],
        sourceNote:
          "Nearby places come from OpenStreetMap. FuelWell added database picks when fewer local places match published chain nutrition.",
      },
    });
  });
  await openLog(page);
  await page.getByRole("button", { name: "Eat out" }).click();
  // LOG-07: the map and ZIP search moved into the Near me sheet, titled Restaurants nearby.
  await page.getByRole("button", { name: /^Near me/ }).click();
  const near = page.getByRole("dialog", { name: "Restaurants nearby" });
  await expect(near).toBeVisible();
  await near.getByLabel("Search restaurants by ZIP or city").fill("60606");
  await near.getByRole("button", { name: "Search area" }).click();
  await expect(near.getByText("Local map")).toBeVisible();
  await expect(near.getByRole("button", { name: "Zoom in restaurant map" })).toBeVisible();
  await expect(near.getByText(/Always actionable/i)).toBeVisible();
  await near.getByTestId("nearby-place-mock-cava").click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /^Chain.*CAVA|^CAVA/ }).first()).toBeVisible();
  await page.getByLabel("Search restaurant menu items").fill("chicken");
  await expect(page.getByText(/^CAVA ·/).first()).toBeVisible();
  await expect(page.getByText(/Covers \d+% of the \w+ protein/i).first()).toBeVisible();
  await page.getByRole("button", { name: /^Add .* to \w+$/ }).first().click();
  await logTray(page);
  await expect(page.getByText(/CAVA ·/i).first()).toBeVisible();
  await expect(page.getByText("Goal impact · Database estimate")).toBeVisible();
});

test("Log: photo draft requires review before saving an estimate", async ({ page }) => {
  await openLog(page);
  const loggedMeals = page.locator('section[aria-labelledby="logged-today"] article');
  const before = await loggedMeals.count();
  await page.getByRole("button", { name: "Photo" }).click();
  await page.getByLabel("Describe visible foods").fill("chicken, rice, kimchi stew");
  await page.getByRole("button", { name: /Estimate draft/i }).click();
  await expect(loggedMeals).toHaveCount(before);
  // LOG-06: found foods are checked rows to review; words with no sure match get a Search button.
  await expect(page.getByText(/\d of \d+/).first()).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /^Include / }).first()).toBeChecked();
  await expect(page.getByRole("button", { name: "Search for kimchi stew" })).toBeVisible();
  await page.getByRole("button", { name: /^Add to/ }).click();
  // Nothing saves before review: the reviewed foods wait in the tray until Log.
  await expect(loggedMeals).toHaveCount(before);
  await logTray(page);
  await expect(loggedMeals).toHaveCount(before + 1);
  await expect(page.getByText("Goal impact · Estimate")).toBeVisible();
  await expect(page.getByText("Description estimate · assumed portion").filter({ visible: true }).first()).toBeVisible();
  await page.reload();
  await expect(page.getByText("Description estimate · assumed portion").filter({ visible: true }).first()).toBeVisible();
});

test("Coach: agentic chat surface renders", async ({ page }) => {
  // Full live-model log flow is covered in coach.spec.ts ("log meal updates
  // dashboard"); the smoke check just verifies the new surface renders.
  await page.goto("/app/coach");
  await expect(page.getByLabel("Message Coach")).toBeVisible();
  await expect(page.getByLabel("Attach screenshot, menu, photo, or file")).toBeAttached();
  await expect(
    page.getByPlaceholder("Ask, or attach a photo…")
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Send" })).toBeVisible();
  await expect(page.getByRole("button", { name: "New chat" })).toBeVisible();
});

test("Workouts: two paths and working category filters", async ({ page }) => {
  await page.goto("/app/workouts");
  await expect(page.getByText("Coach recommends")).toBeVisible();
  await page.getByRole("button", { name: "Library", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Workout library" })).toBeFocused();
  const focus = page.getByRole("group", { name: "Focus" });
  await focus.getByRole("button", { name: /^Push\b/ }).click();
  await focus.getByRole("button", { name: /^Pull\b/ }).click();
  await page.getByRole("group", { name: "Type" }).getByRole("button", { name: /^Strength\b/ }).click();
  await expectUpperStrengthResults(page);
});

test("Workouts: the type filter narrows a family whose workouts span several types", async ({ page }) => {
  await page.goto("/app/workouts");
  await page.getByRole("button", { name: "Library", exact: true }).click();
  await page.getByRole("group", { name: "Focus" }).getByRole("button", { name: /^Cardio\b/ }).click();
  await expectCardioConditioningResults(page);
});

test("Workouts: logging and deleting an activity each offer a working Undo", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/app/workouts");
  const today = page.getByTestId("logged-workouts");

  await page.getByRole("button", { name: "Walk 30 min" }).click();
  await expect(today.getByText("Walking", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(today).toHaveCount(0);

  await page.getByRole("button", { name: "Walk 30 min" }).click();
  await expect(today.getByText("Walking", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Delete Walking" }).click();
  await expect(today).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(today.getByText("Walking", { exact: true })).toBeVisible();
});

test("Progress: owns fitness navigation and keeps the activity deep link", async ({ page }) => {
  await page.goto("/app/progress");
  const mainNavigation = page.getByRole("navigation", { name: "Main" });
  await expect(mainNavigation.getByRole("link", { name: "Progress" })).toHaveAttribute(
    "aria-current",
    "page"
  );
  await expect(mainNavigation.getByRole("link", { name: "Fitness", exact: true })).toHaveCount(0);

  const activityEntry = page.getByRole("link", { name: "Open Fitness and Activity" });
  await expect(activityEntry).toBeVisible();
  await expect(page.getByRole("button", { name: /30 days/i })).toBeVisible();
  await page.getByRole("button", { name: /30 days/i }).click();
  await expect(page.getByRole("button", { name: /7 days/i })).toBeVisible();

  await activityEntry.click();
  await expect(page).toHaveURL(/\/app\/fitness$/);
  await expect(page.getByRole("heading", { name: "Today's movement" })).toBeVisible();
  await expect(mainNavigation.getByRole("link", { name: "Workouts" })).toHaveAttribute(
    "aria-current",
    "page"
  );
  await expect(mainNavigation.getByRole("link", { name: "Progress" })).not.toHaveAttribute("aria-current", "page");
});

test("Recovery: the rail marks Recovery, not Workouts", async ({ page }) => {
  await page.goto("/app/recovery");
  const mainNavigation = page.getByRole("navigation", { name: "Main" });
  await expect(mainNavigation.getByRole("link", { name: "Recovery" })).toHaveAttribute("aria-current", "page");
  await expect(mainNavigation.getByRole("link", { name: "Workouts" })).not.toHaveAttribute("aria-current", "page");
});

test("Settings: page loads with sign out", async ({ page }) => {
  await page.goto("/app/settings");
  await expect(page.getByRole("button", { name: /Sign out/i })).toBeVisible();
});

test("Settings: Garmin integration preview state is honest and source-labeled", async ({
  page,
}) => {
  await page.goto("/app/settings?section=garmin");
  await expect(page.getByText("Garmin Connect")).toBeVisible();
  await page.getByRole("button", { name: "Use preview sample" }).click();
  await expect(page.getByText("Preview sample", { exact: true })).toBeVisible();
  await expect(page.getByText(/Preview-only sample data; no Garmin account is connected/i)).toBeVisible();
  await expect(page.getByText(/430 active calories/i)).toBeVisible();
});

test("Auth: all three OAuth buttons present on login", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("button", { name: /Continue with Google/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /Continue with Facebook/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /Continue with Apple/i })).toBeVisible();
});

test("an incomplete recovery link offers a fresh reset request", async ({ page }) => {
  await page.goto("/callback?next=/app/update-password");
  await expect(page.getByRole("alert").filter({ hasText: "This password reset link could not be used." })).toBeVisible();
  await page.getByRole("link", { name: "Request a new reset link" }).click();
  await expect(page).toHaveURL(/\/forgot-password$/, { timeout: 30_000 });
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.getByRole("button", { name: "Send reset link" })).toBeVisible();
});
