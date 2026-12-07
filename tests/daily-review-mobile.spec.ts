import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import { authenticateCandidate } from "./helpers/authenticate";

const VIEWPORTS = [320, 375, 390, 430] as const;

async function assertNoPageOverflow(page: Page, state: string) {
  const dimensions = await page.evaluate(() => ({
    viewportWidth: window.innerWidth,
    documentScrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
  }));

  expect(
    dimensions.documentScrollWidth,
    `${state}: document width exceeds the phone viewport`
  ).toBeLessThanOrEqual(dimensions.viewportWidth);
  expect(
    dimensions.bodyScrollWidth,
    `${state}: body width exceeds the phone viewport`
  ).toBeLessThanOrEqual(dimensions.viewportWidth);

  return dimensions;
}

async function captureLedger(
  page: Page,
  testInfo: TestInfo,
  width: number,
  state: string
) {
  const ledger = page.locator("#energy-ledger");
  const dimensions = await assertNoPageOverflow(page, state);
  const screenshotPath = testInfo.outputPath(`${width}-${state}.png`);
  const statePath = testInfo.outputPath(`${width}-${state}.json`);

  await ledger.screenshot({ path: screenshotPath });
  await writeFile(statePath, JSON.stringify({ width, state, dimensions }, null, 2));
}

// NUT-07 turned the two collapse buttons into Intake and Output filter chips
// in one row with Base burn and Sessions; the ledger now opens from its
// disclosure row on a phone. The intent is unchanged: each series switches
// independently and every state stays inside the phone width.
test.describe("Daily Review mobile energy ledger", () => {
  for (const width of VIEWPORTS) {
    test(`${width}px keeps independent intake and output controls contained`, async ({
      page,
    }, testInfo) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height: 844 });
      await authenticateCandidate(page, "/app/daily-review");

      // W2F #24: on a phone the ledger row opens the ledger in a sheet.
      const row = page.getByRole("button", { name: /^Energy ledger/ });
      const sheet = page.getByRole("dialog", { name: "Energy ledger" });
      await expect(row).toHaveAttribute("aria-haspopup", "dialog", { timeout: 30_000 });
      await expect(async () => {
        if ((await sheet.count()) === 0) await row.click({ timeout: 2_000 });
        await expect(sheet).toBeVisible({ timeout: 1_000 });
      }).toPass({ timeout: 30_000 });
      await expect(page.getByRole("heading", { name: "Intake and burn by day" })).toBeVisible();

      const ledger = page.locator("#energy-ledger");
      const controls = page.getByTestId("energy-ledger-controls");
      const intake = page.getByTestId("energy-ledger-intake-toggle");
      const output = page.getByTestId("energy-ledger-output-toggle");
      const content = page.getByTestId("energy-ledger-content");

      await expect(controls.getByRole("button")).toHaveCount(4);
      await expect(intake).toHaveAttribute("aria-pressed", "true");
      await expect(output).toHaveAttribute("aria-pressed", "true");
      await expect(content).toBeVisible();
      await captureLedger(page, testInfo, width, "both-shown");

      await intake.click();
      await expect(intake).toHaveAttribute("aria-pressed", "false");
      await expect(ledger.getByText("Protein", { exact: true })).toHaveCount(0);
      await expect(ledger.getByText("Activity", { exact: true })).toBeVisible();
      await captureLedger(page, testInfo, width, "output-only");

      await output.click();
      await expect(output).toHaveAttribute("aria-pressed", "false");
      await expect(ledger.getByText("Activity", { exact: true })).toHaveCount(0);
      await expect(controls.getByRole("button", { name: "Base burn" })).toBeDisabled();
      await captureLedger(page, testInfo, width, "both-hidden");

      await intake.click();
      await expect(ledger.getByText("Protein", { exact: true })).toBeVisible();
      await expect(ledger.getByText("Activity", { exact: true })).toHaveCount(0);
      await captureLedger(page, testInfo, width, "intake-only");
    });
  }
});
