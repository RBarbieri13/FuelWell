import { expectUpperStrengthResults } from "./helpers/workout-results";
import { expect, test } from "@playwright/test";
import { authenticateCandidate } from "./helpers/authenticate";

test("Workouts: keeps the library secondary while preserving its controls", async ({ page }) => {
  test.setTimeout(120_000);
  await authenticateCandidate(page, "/app/workouts");

  await expect(page.getByText("Coach recommends")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Browse by movement" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Workout library" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Customize with Coach" })).toHaveAttribute(
    "href",
    /\/app\/coach\?prompt=/
  );

  await page.getByRole("button", { name: "Library", exact: true }).click();
  await expect(page).toHaveURL(/view=library/);
  const libraryHeading = page.getByRole("heading", { name: "Workout library" });
  await expect(libraryHeading).toBeVisible();
  await expect(libraryHeading).toBeFocused();
  const focus = page.getByRole("group", { name: "Focus" });
  await focus.getByRole("button", { name: /^Push\b/ }).click();
  await focus.getByRole("button", { name: /^Pull\b/ }).click();
  await page.getByRole("group", { name: "Type" }).getByRole("button", { name: /^Strength\b/ }).click();
  await expectUpperStrengthResults(page);
});

test("Workouts: opens the library for a direct filtered URL", async ({ page }) => {
  test.setTimeout(120_000);
  await authenticateCandidate(page, "/app/workouts?body=upper&type=Strength");

  await expect(page.getByRole("heading", { name: "Workout library" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^(Back to workouts|Workouts)$/ }).first()).toBeAttached();
  await expectUpperStrengthResults(page);
});

for (const width of [320, 375, 390, 430]) {
  test(`Workouts: mobile library stays compact and contained at ${width}px`, async ({ page }, testInfo) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height: 844 });
    await authenticateCandidate(page, "/app/workouts");

    const libraryButton = page.getByRole("button", { name: "Library", exact: true });
    const logButton = page.getByRole("button", { name: "Log activity", exact: true });
    await expect(libraryButton).toBeVisible();
    await expect(logButton).toBeVisible();
    const libraryBox = await libraryButton.boundingBox();
    const logBox = await logButton.boundingBox();
    expect(libraryBox).not.toBeNull();
    expect(logBox).not.toBeNull();
    expect(Math.abs((libraryBox?.y ?? 0) - (logBox?.y ?? 0))).toBeLessThan(8);

    await logButton.click();
    const sheet = page.getByRole("dialog", { name: "Log activity" });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole("group", { name: "Activity type" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);

    await libraryButton.click();
    const libraryHeading = page.getByRole("heading", { name: "Workout library" });
    await expect(libraryHeading).toBeFocused();
    await expect
      .poll(async () => (await libraryHeading.boundingBox())?.y ?? Number.POSITIVE_INFINITY)
      .toBeLessThan(220);

    await expect(page.getByRole("searchbox").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Focus", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Time", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Intensity", exact: true })).toBeVisible();
    await page.getByRole("button", { name: /^All filters/ }).click();
    const allFilters = page.getByRole("dialog", { name: "All filters" });
    for (const facet of ["Time", "Intensity", "Type", "Equipment", "Smart filter"]) {
      await expect(allFilters.getByRole("group", { name: facet })).toBeVisible();
    }
    await page.keyboard.press("Escape");
    await expect(allFilters).toHaveCount(0);

    const results = page.getByTestId("workout-results");
    await expect(results.locator(":scope > li")).toHaveCount(20);
    await expect(page.getByText(/^20 of \d+ shown$/)).toBeVisible();
    await page.getByRole("button", { name: /^Show \d+ more$/ }).click();
    await expect(page.getByText(/^\d+ of \d+ shown$/)).not.toHaveText(/^20 of/);

    const geometry = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      documentWidth: document.documentElement.scrollWidth,
    }));
    expect(geometry.documentWidth).toBeLessThanOrEqual(geometry.viewport);

    await page.screenshot({
      path: testInfo.outputPath(`workouts-library-${width}.png`),
      fullPage: true,
    });
  });
}
