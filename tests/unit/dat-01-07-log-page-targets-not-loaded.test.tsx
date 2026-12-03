// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh: () => undefined, push: () => undefined, replace: () => undefined }),
  useSearchParams: () => new URLSearchParams(mode.value),
}));
const mode = vi.hoisted(() => ({ value: "" }));

const { default: LogPage } = await import("@/app/app/log/page");
const goal = await import("@/lib/use-goal-context");
const NOTICE = "We could not confirm your account just now, so your goal plan was not loaded. Refresh to retry.";
const page = (search = "") => {
  mode.value = search;
  return renderToStaticMarkup(<LogPage />);
};
const loadPlan = () => goal.configurePreviewGoalContext();

describe("DAT-01.07 log page before the member's targets have loaded", () => {
  it("shows totals against targets once the plan has loaded", () => {
    loadPlan();
    const html = page();
    expect(html).toContain("Live macro math for the selected day.");
    expect(html).not.toContain("Targets not loaded");
  });

  it("shows no target, percent or over-under while the plan is loading", () => {
    goal.configureGoalContextPersistence("user-1", {} as never);
    const html = page();
    expect(html).toContain("Targets not loaded");
    expect(html).toContain("Loading your targets…");
    expect(html).not.toContain("Live macro math for the selected day.");
    expect(html).not.toMatch(/% of target|under target|over target|for scale/);
  });

  it("says the targets did not load when the account could not be confirmed", () => {
    goal.configureGoalContextNotLoaded(NOTICE);
    const html = page();
    expect(html).toContain("Your targets did not load, so totals are shown without them. Refresh to retry.");
    expect(html).not.toContain("Live macro math for the selected day.");
    expect(html).not.toMatch(/% of target|under target|over target|for scale/);
  });

  it("holds restaurant picks, which are ranked against targets, until the plan has loaded", () => {
    goal.configureGoalContextNotLoaded(NOTICE);
    const waiting = page("mode=restaurant");
    expect(waiting).toContain("Restaurant picks are ranked against your targets, which did not load. Refresh to retry.");
    expect(waiting).not.toContain("Search restaurants by ZIP or city");
    loadPlan();
    expect(page("mode=restaurant")).toContain("Search restaurants by ZIP or city");
  });
});
