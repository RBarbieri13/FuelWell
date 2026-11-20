import { expect, type Page } from "@playwright/test";

export async function expectUpperStrengthResults(page: Page) {
  const results = page.getByTestId("workout-results-scroll");
  const upperPush = results.getByRole("link", { name: /^Upper push base\b/i });
  await expect(upperPush).toBeVisible();
  await expect(upperPush).toHaveAttribute("href", "/app/workouts/upper-push-base");
  const rows = results.locator("tbody tr");
  for (const row of await rows.all()) {
    await expect(row.locator("td").nth(1)).toHaveText("Upper body");
    await expect(row.locator("td").nth(2)).toHaveText("Strength");
  }
}
