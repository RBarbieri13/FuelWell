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

// Cardio is the one body part whose library rows span several types (Cardio,
// Recovery, Conditioning), so this is the check that fails if the type filter
// is dropped: Upper and Lower are Strength only.
export async function expectCardioRecoveryResults(page: Page) {
  const results = page.getByTestId("workout-results-scroll");
  const summary = page.getByText(/^Page \d+ of \d+ · Showing /);
  await expect(summary).toBeVisible();
  const unfilteredCardio = Number((await summary.innerText()).match(/ of (\d+)$/)?.[1]);

  await page.getByRole("button", { name: "Recovery", exact: true }).click();
  await expect(summary).toHaveText(/^Page 1 of \d+ · Showing 1-\d+ of \d+$/);
  const filteredTotal = Number((await summary.innerText()).match(/ of (\d+)$/)?.[1]);
  expect(filteredTotal).toBeGreaterThan(0);
  expect(filteredTotal).toBeLessThan(unfilteredCardio);

  const totalPages = Number((await summary.innerText()).match(/^Page 1 of (\d+)/)?.[1]);
  let seen = 0;
  for (let pageNumber = 1; pageNumber <= totalPages; pageNumber += 1) {
    await expect(summary).toHaveText(new RegExp(`^Page ${pageNumber} of ${totalPages} · `));
    for (const row of await results.locator("tbody tr").all()) {
      await expect(row.locator("td").nth(2)).toHaveText("Recovery");
      seen += 1;
    }
    if (pageNumber < totalPages) await page.getByRole("button", { name: "Next" }).click();
  }
  expect(seen).toBe(filteredTotal);
}
