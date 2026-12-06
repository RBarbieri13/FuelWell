import { expect, test, type Page } from "./helpers/test";

const PHONE_WIDTHS = [320, 375, 390, 430] as const;

// NUT-03/07 replaced the three collapsible sections with disclosure rows and
// the two wide collapse buttons with one row of filter chips; these checks
// keep the original intent: sensible phone defaults, a fully open desktop
// review, contained controls and independent intake and output series.
// W2F #24: on a phone the ledger row opens the ledger in a sheet, not inline.

async function openLedgerOnPhone(page: Page) {
  const row = page.getByRole("button", { name: /^Energy ledger/ });
  await expect(row).toHaveAttribute("aria-expanded", "false", { timeout: 20_000 });
  await expect(row).toHaveAttribute("aria-haspopup", "dialog");
  const sheet = page.getByRole("dialog", { name: "Energy ledger" });
  // A click that lands before hydration is lost, so retry until the sheet opens.
  await expect(async () => {
    if ((await sheet.count()) === 0) await row.click({ timeout: 2_000 });
    await expect(sheet).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
  await expect(sheet.getByRole("heading", { name: "Intake and burn by day" })).toBeVisible();
}

test.describe("Daily Review energy ledger", () => {
  test("phone defaults keep the figures open and the lower rows collapsed", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 844 });
    await page.goto("/app/daily-review");

    await expect(page.getByRole("region", { name: "Today in figures" })).toBeVisible();
    for (const name of [/^Energy ledger/, /^Meals/, /^Activity/]) {
      await expect(page.getByRole("button", { name })).toHaveAttribute("aria-expanded", "false", { timeout: 20_000 });
    }
    await expect(page.getByRole("heading", { name: "Intake and burn by day" })).toBeHidden();
  });

  test("desktop shows the ledger beside the story without a tap", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/app/daily-review");

    await expect(page.getByRole("heading", { name: "Intake and burn by day" })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Energy ledger/ })).toBeHidden();
    await expect(page.getByRole("region", { name: "Today in figures" })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Meals/ })).toBeVisible();
  });

  for (const width of PHONE_WIDTHS) {
    test(`${width}px contains the ledger and its controls`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/app/daily-review");
      await openLedgerOnPhone(page);

      const range = page.getByRole("group", { name: "Ledger window" });
      await expect(range.getByRole("button", { name: "7d" })).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByTestId("energy-ledger-intake-toggle")).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByTestId("energy-ledger-output-toggle")).toHaveAttribute("aria-pressed", "true");
      // Seven days fit side by side without a sideways scroller.
      const days = page.getByRole("button", { name: /Open breakdown$/ });
      await expect(days).toHaveCount(7);
      for (const day of await days.all()) {
        await day.scrollIntoViewIfNeeded();
        await expect(day).toBeInViewport();
      }

      const geometry = await page.evaluate(() => ({
        viewportWidth: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        bodyWidth: document.body.scrollWidth,
      }));
      expect(geometry.documentWidth).toBeLessThanOrEqual(geometry.viewportWidth);
      expect(geometry.bodyWidth).toBeLessThanOrEqual(geometry.viewportWidth);
    });
  }

  test("intake and output can be reviewed independently", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/app/daily-review");
    await openLedgerOnPhone(page);
    const ledger = page.locator("#energy-ledger");

    await page.getByTestId("energy-ledger-output-toggle").click();
    await expect(ledger.getByText("Protein", { exact: true })).toBeVisible();
    await expect(ledger.getByText("Activity", { exact: true })).toHaveCount(0);
    await expect(ledger.getByRole("button", { name: "Base burn" })).toBeDisabled();

    await page.getByTestId("energy-ledger-output-toggle").click();
    await page.getByTestId("energy-ledger-intake-toggle").click();
    await expect(ledger.getByText("Activity", { exact: true })).toBeVisible();
    await expect(ledger.getByText("Protein", { exact: true })).toHaveCount(0);
  });

  test("a day opens its breakdown as a sheet with direct links", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/app/daily-review");
    await openLedgerOnPhone(page);

    await page.getByRole("button", { name: /^Today: .*Open breakdown$/ }).click();
    // The breakdown opens over the ledger sheet; Escape closes only the breakdown.
    await expect(page.getByRole("dialog")).toHaveCount(2);
    const sheet = page.getByRole("dialog").last();
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole("link", { name: /Today's meals/ })).toHaveAttribute("href", "/app/nutrition");
    await expect(sheet.getByRole("link", { name: /Today's output/ })).toHaveAttribute("href", "/app/fitness");
    await expect(sheet.getByText("Planned, not counted").first()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(1);
    await expect(page.getByRole("dialog", { name: "Energy ledger" })).toBeVisible();
  });
});
