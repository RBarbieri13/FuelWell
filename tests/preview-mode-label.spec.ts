import { expect, test } from "./helpers/test";

const viewports = [
  { name: "desktop", width: 1280, height: 900, shown: "session-mode-label-sidebar", hidden: "session-mode-label-mobile" },
  { name: "mobile", width: 390, height: 844, shown: "session-mode-label-mobile", hidden: "session-mode-label-sidebar" },
];

for (const viewport of viewports) {
  for (const route of ["/app/dashboard", "/app/coach"]) {
    test(`${viewport.width}px ${route} labels the signed-out sample session`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto(route);
      const label = page.getByTestId(viewport.shown);
      await expect(label).toBeVisible();
      await expect(label).toContainText("Sample mode");
      if (viewport.name === "mobile") {
        // SHL-10: phones show a compact tag; the full sentence is one tap away.
        await label.click();
        await expect(page.getByRole("dialog", { name: "Sample mode" })).toContainText("Changes stay on this device");
      } else {
        await expect(label).toContainText("Changes stay on this device");
      }
      await expect(page.getByTestId(viewport.hidden)).toBeHidden();
      const box = await label.boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    });
  }
}
