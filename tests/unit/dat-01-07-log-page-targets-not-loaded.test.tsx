// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh: () => undefined, push: () => undefined, replace: () => undefined }),
  useSearchParams: () => new URLSearchParams(mode.value),
}));
const mode = vi.hoisted(() => ({ value: "" }));
// jsdom has no matchMedia; the page reads it for the desktop layout and reduced motion.
window.matchMedia ??= ((query: string) => ({
  matches: false, media: query, onchange: null,
  addEventListener: () => undefined, removeEventListener: () => undefined,
  addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false,
})) as typeof window.matchMedia;

const { default: LogPage } = await import("@/app/app/log/page");
const goal = await import("@/lib/use-goal-context");
const NOTICE = "We could not confirm your account just now, so your goal plan was not loaded. Refresh to retry.";
// LOG-01 rebuilt the page, and the goal store's server snapshot no longer follows the client
// (the /app/log hydration fix), so the page is rendered on the client the way a member sees it.
const page = async (search = "") => {
  mode.value = search;
  cleanup();
  await act(async () => {
    render(<LogPage />);
    await Promise.resolve();
  });
  return document.body.textContent ?? "";
};
const loadPlan = () => goal.configurePreviewGoalContext();
const LEFT = /kcal · \d+g protein left|% of target|under target|over target|left today after this/;

afterEach(cleanup);

describe("DAT-01.07 log page before the member's targets have loaded", () => {
  it("shows what is left against targets once the plan has loaded", async () => {
    loadPlan();
    const text = await page();
    expect(text).toMatch(/\d[\d,]* kcal · \d+g protein left/);
    expect(text).not.toContain("Loading your targets…");
  });

  it("shows no target, percent or what is left while the plan is loading", async () => {
    goal.configureGoalContextPersistence("user-1", {} as never);
    const text = await page();
    expect(text).toContain("Loading your targets…");
    expect(text).not.toMatch(LEFT);
  });

  it("says the targets did not load when the account could not be confirmed", async () => {
    goal.configureGoalContextNotLoaded(NOTICE);
    const text = await page();
    expect(text).toContain("Your targets did not load, so nothing here shows what is left. Refresh to retry.");
    expect(text).not.toMatch(LEFT);
  });

  it("holds restaurant picks, which are ranked against targets, until the plan has loaded", async () => {
    goal.configureGoalContextNotLoaded(NOTICE);
    const waiting = await page("mode=restaurant");
    expect(waiting).toContain("Restaurant picks are ranked against your targets, which did not load. Refresh to retry.");
    expect(waiting).not.toContain("Best fit for");
    loadPlan();
    expect(await page("mode=restaurant")).toMatch(/Best fit for a [\d,]+ kcal \w+/);
  });

  it("server-renders nothing that is left or ranked before any plan is known", () => {
    for (const setup of [
      () => goal.configureGoalContextPersistence("user-1", {} as never),
      () => goal.configureGoalContextNotLoaded(NOTICE),
    ]) {
      setup();
      for (const search of ["", "mode=restaurant"]) {
        mode.value = search;
        const html = renderToStaticMarkup(<LogPage />);
        expect(html).toContain("Log a meal");
        expect(html).not.toMatch(LEFT);
        expect(html).not.toContain("Best fit for");
      }
    }
  });
});
