import { expect, type Locator, type Page } from "@playwright/test";

/**
 * NUT-03 put Daily review's Meals and Activity behind rows. A row either expands in place or, as a sheet
 * trigger (aria-haspopup="dialog"), opens a sheet on phone. `inspect` runs against the open section in
 * either shape, and a sheet is closed afterwards so the next row can be opened.
 */
export async function inspectReviewSection(
  page: Page,
  name: RegExp,
  inline: Locator,
  inspect: (section: Locator) => Promise<void>,
  timeout = 30_000,
) {
  const row = page.getByRole("button", { name });
  await expect(row).toBeVisible({ timeout });

  if ((await row.getAttribute("aria-haspopup")) !== "dialog") {
    await expect(async () => {
      if ((await row.getAttribute("aria-expanded")) === "false") await row.click();
      await expect(row).toHaveAttribute("aria-expanded", "true", { timeout: 1_000 });
    }).toPass({ timeout });
    await inspect(inline);
    return;
  }

  const sheet = page.getByRole("dialog");
  await expect(async () => {
    if ((await sheet.count()) === 0) await row.click({ timeout: 2_000 });
    await expect(sheet.last()).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout });
  await inspect(sheet.last());
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0, { timeout });
}
