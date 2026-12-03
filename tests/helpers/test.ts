import { test as base, type Page } from "@playwright/test";

export { expect, type Locator, type Page } from "@playwright/test";

// React streams each Suspense segment into a hidden <div id="S:n"> and reveals
// it on a throttle of up to 300ms. When hydration wins that race the page is
// already rendered in <main> while the hidden server copy is still attached,
// so a strict text locator briefly resolves to two nodes. A document load is
// only settled once every streamed segment has been revealed or discarded; a
// segment that never leaves fails the navigation instead of being ignored.
async function streamedSegmentsSettled(page: Page) {
  await page.waitForFunction(
    () => document.querySelector('div[hidden][id^="S:"]') === null,
    undefined,
    { timeout: 15_000 },
  );
}

export const test = base.extend({
  page: async ({ page }, provide) => {
    const goto = page.goto.bind(page);
    const reload = page.reload.bind(page);
    page.goto = async (...args) => {
      const response = await goto(...args);
      await streamedSegmentsSettled(page);
      return response;
    };
    page.reload = async (...args) => {
      const response = await reload(...args);
      await streamedSegmentsSettled(page);
      return response;
    };
    await provide(page);
  },
});
