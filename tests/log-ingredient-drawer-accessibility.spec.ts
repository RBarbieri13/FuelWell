import { expect, test, type Locator, type Page } from "./helpers/test";
import { authenticateCandidate } from "./helpers/authenticate";

async function openLogPage(page: Page) {
  if (process.env.FUELWELL_TEST_SUITE === "staging") {
    await authenticateCandidate(page, "/app/log");
  } else {
    await page.goto("/app/log", { waitUntil: "domcontentloaded" });
    await expect(page.locator("main").first()).toBeVisible();
  }
  await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
}

// LOG-02 replaced the ingredient drawer with the meal tray: a bar over the tab bar opens the
// "Current meal" sheet. The bar shows below 1024; from 1024 the tray is a card in the right column.
async function addSessionMeal(page: Page, mealName: string) {
  await expect(page.locator("[data-log-ready]")).toBeAttached();
  await page.getByRole("button", { name: "Add your own meal" }).click();
  await page.getByLabel("Name", { exact: true }).fill(mealName);
  await page.getByLabel("Protein g", { exact: true }).fill("32");
  await page.getByLabel("Carbs g", { exact: true }).fill("28");
  await page.getByLabel("Fat g", { exact: true }).fill("14");
  await page.getByRole("button", { name: /^Add to (breakfast|lunch|dinner|snack)$/ }).click();
  await expect(page.getByRole("button", { name: /^Open current meal, 1 item$/ })).toBeVisible();
}

async function openIngredientDrawer(page: Page): Promise<{
  dialog: Locator;
  trigger: Locator;
  closeButton: Locator;
}> {
  const trigger = page.getByRole("button", { name: /^Open current meal, 1 item$/ });
  await expect(trigger).toBeVisible();
  await trigger.focus();
  await page.keyboard.press("Enter");

  const dialog = page.getByRole("dialog", { name: "Current meal" });
  const closeButton = dialog.getByRole("button", { name: "Close current meal" });

  await expect(dialog).toBeVisible();
  // The Foundation sheet is modal by hiding the app behind it rather than with aria-modal.
  await expect(page.locator("body > div:has(main)")).toHaveAttribute("aria-hidden", "true");
  await expect(closeButton).toBeFocused();

  return { dialog, trigger, closeButton };
}

test.describe("meal log ingredient drawer accessibility", () => {
  test.describe.configure({ mode: "serial" });

  test("acts as a keyboard-correct modal sheet on mobile", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await openLogPage(page);
    await addSessionMeal(page, "Drawer focus meal");

    const { dialog, trigger, closeButton } = await openIngredientDrawer(page);
    await expect(dialog.locator(":focus")).toHaveCount(1);
    for (let i = 0; i < 12; i += 1) {
      await page.keyboard.press("Tab");
      await expect(dialog.locator(":focus")).toHaveCount(1);
    }
    await expect(closeButton).toBeVisible();
    // Faster than any focus redirect: every press is checked with no wait between them.
    for (const key of ["Tab", "Shift+Tab"]) {
      for (let i = 0; i < 20; i += 1) {
        await page.keyboard.press(key);
        expect(await page.evaluate(() => Boolean(document.activeElement?.closest("[role=dialog]")))).toBe(true);
      }
    }

    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test("keeps wide-screen background controls out of the tab order while open", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    // The tray sheet exists below 1024; at 1280 the tray is an inline card, not a dialog.
    await page.setViewportSize({ width: 900, height: 900 });
    await openLogPage(page);
    await addSessionMeal(page, "Drawer desktop meal");

    const { dialog, closeButton } = await openIngredientDrawer(page);

    await page.keyboard.press("Tab");
    await expect(dialog.locator(":focus")).toHaveCount(1);
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Shift+Tab");
    await expect(dialog.locator(":focus")).toHaveCount(1);

    await closeButton.click();
    await expect(page.getByRole("dialog", { name: "Current meal" })).toHaveCount(0);
  });
});
