import { expect, test } from "./helpers/test";

for (const width of [320, 1280]) {
  test(`${width}px scopes public tokens and keeps the Daily Review disclosure operable`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const marketing = page.locator(".fw-legacy-marketing");
    await expect(marketing).toBeVisible();
    expect((await marketing.evaluate(el => getComputedStyle(el).getPropertyValue("--primary"))).trim().toLowerCase())
      .toBe("#34d399");

    // The preview hub mounts multiple independent dashboards in iframes. Only
    // its parent document owns the hub theme; the app document is checked next.
    await page.route("**/app/dashboard", route =>
      route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Embedded dashboard</title>" }));

    for (const route of ["/preview", "/app/daily-review"]) {
      await page.goto(route);
      await expect(page.locator(".fw-legacy-marketing")).toHaveCount(0);
      expect((await page.locator("main").first().evaluate(el => getComputedStyle(el).getPropertyValue("--primary"))).trim().toLowerCase())
        .toBe("#15916c");
    }

    // NUT-03 replaced the summary section with disclosure rows. The intended
    // defaults, asserted explicitly: on desktop the review opens with its
    // detail (the energy ledger) shown without a tap; on a phone it starts
    // collapsed. The Meals row starts collapsed at every width.
    if (width >= 1024) {
      await expect(page.getByRole("heading", { name: "Intake and burn by day" })).toBeVisible({ timeout: 20_000 });
    } else {
      await expect(page.getByRole("button", { name: /^Energy ledger/ })).toHaveAttribute("aria-expanded", "false", { timeout: 20_000 });
    }
    const toggle = page.getByRole("button", { name: /^Meals/ });
    const initiallyOpen = false;
    await expect(toggle).toHaveAttribute("aria-expanded", String(initiallyOpen), { timeout: 20_000 });
    const chevron = toggle.locator("svg").last();
    const captureState = async (state: string) => {
      await toggle.screenshot({ path: testInfo.outputPath(`summary-${width}-${state}.png`) });
      await expect(chevron).toHaveScreenshot(`summary-${width}-${state}.png`, {
        animations: "disabled",
        maxDiffPixels: 3,
      });
    };
    await captureState("initial");
    await toggle.focus();
    await page.keyboard.press("Space");
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute("aria-expanded", String(!initiallyOpen));
    const panelId = await toggle.getAttribute("aria-controls");
    const panel = page.locator(`[id="${panelId}"]`);
    if (initiallyOpen) await expect(panel).toHaveCount(0);
    else await expect(panel).toBeVisible();
    await expect(toggle).toBeInViewport();
    await captureState("toggled");
  });
}
