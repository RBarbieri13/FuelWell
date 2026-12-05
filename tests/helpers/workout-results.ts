import { expect, type Page } from "@playwright/test";

function results(page: Page) {
  return page.getByTestId("workout-results");
}

async function resultCount(page: Page) {
  return Number(await results(page).getAttribute("data-result-count"));
}

async function showAllResults(page: Page) {
  const more = page.getByRole("button", { name: /^Show \d+ more$/ });
  while (await more.isVisible()) await more.click();
}

export async function expectUpperStrengthResults(page: Page) {
  const list = results(page);
  await expect(list.getByText(/^Upper push base\b/).first()).toBeVisible();
  await expect(page.locator('a[href="/app/workouts/upper-push-base"]').first()).toBeAttached();
  await showAllResults(page);
  const cards = await list.locator(":scope > li").all();
  expect(cards.length).toBeGreaterThan(0);
  for (const card of cards) {
    await expect(card).toHaveAttribute("data-category", "upper");
    await expect(card).toHaveAttribute("data-type", "Strength");
  }
}

// Cardio is the family whose workouts span two types (Cardio and
// Conditioning), so this is the check that fails if the type filter is
// dropped. Recovery is its own family since MOV-02.
export async function expectCardioConditioningResults(page: Page) {
  await expect(results(page)).toBeVisible();
  const unfilteredCardio = await resultCount(page);

  await page.getByRole("group", { name: "Type" }).getByRole("button", { name: /^Conditioning\b/ }).click();
  await expect.poll(() => resultCount(page)).toBeLessThan(unfilteredCardio);
  const filteredTotal = await resultCount(page);
  expect(filteredTotal).toBeGreaterThan(0);

  await showAllResults(page);
  const cards = await results(page).locator(":scope > li").all();
  expect(cards.length).toBeGreaterThan(0);
  let seen = 0;
  for (const card of cards) {
    await expect(card).toHaveAttribute("data-type", "Conditioning");
    seen += Number(await card.getAttribute("data-versions"));
  }
  expect(seen).toBe(filteredTotal);
}
