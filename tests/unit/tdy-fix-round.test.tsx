// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh: () => undefined, push: () => undefined, replace: () => undefined, back: () => undefined }),
  useSearchParams: () => new URLSearchParams(""),
  usePathname: () => "/app/dashboard",
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

window.matchMedia ??= ((query: string) => ({
  matches: false, media: query, onchange: null,
  addEventListener: () => undefined, removeEventListener: () => undefined,
  addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false,
})) as typeof window.matchMedia;
window.HTMLElement.prototype.scrollIntoView ??= () => undefined;

// Signed out of any account: every store runs in preview on device storage.
globalThis.fetch = vi.fn(async () =>
  new Response(JSON.stringify({ signedIn: false, meals: [], entries: [], workouts: [], items: [] }), {
    status: 200,
    headers: { "content-type": "application/json" },
  })
) as typeof fetch;

const { DashboardClient } = await import("@/app/app/dashboard/dashboard-client");
const { ProgressClient } = await import("@/app/app/progress/progress-client");
const { QuickLogSheet } = await import("@/components/layout/quick-log-menu");
const { NutritionDetailSurface } = await import("@/components/daily-detail/nutrition-detail");
const { LogWeightSheet } = await import("@/components/progress/log-weight-sheet");
const { BodyTiles } = await import("@/components/progress/body-tiles");
const { default: LogPage } = await import("@/app/app/log/page");
const goal = await import("@/lib/use-goal-context");
const dayLog = await import("@/lib/use-day-log");
const bodyLog = await import("@/lib/use-body-log");
const { SAMPLE_MEALS, SAMPLE_TARGETS, sumMeals, todayIsoDate } = await import("@/lib/fuelwell-data");
const { firstDayKey, firstDaySteps, nextFirstDayStep } = await import("@/lib/first-day");
const { PREVIEW_KIND_STORAGE_KEY } = await import("@/lib/preview-user-kind");
const { coachSentKey } = await import("@/lib/coach-activity");
const progressView = await import("@/lib/progress-view");

const TODAY = todayIsoDate();

const settle = async () => {
  await act(async () => {
    for (let i = 0; i < 30; i += 1) await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

async function show(node: ReactNode) {
  cleanup();
  await act(async () => {
    render(<>{node}</>);
  });
  await settle();
  return document.body;
}

function figure(text: string, pattern: RegExp) {
  const match = pattern.exec(text);
  expect(match, `${pattern} in: ${text.slice(0, 400)}`).not.toBeNull();
  return Number(match![1].replace(/,/g, ""));
}

const dashboard = () => (
  <DashboardClient
    scope="preview"
    serverToday={TODAY}
    history={{ kind: "sample" }}
    displayName="Alex Preview"
    targets={SAMPLE_TARGETS}
    fallbackTotals={sumMeals(SAMPLE_MEALS)}
    meals={SAMPLE_MEALS}
    onboardingComplete
    goal="lose"
    dietaryPreference="none"
    allergies={[]}
  />
);

/** kcal left as each consumer shows it. */
async function figures() {
  const today = figure((await show(dashboard())).textContent ?? "", /([\d,]+) kcal · \d+g protein left/);
  const sheet = figure((await show(<QuickLogSheet open onOpenChange={() => undefined} />)).textContent ?? "", /· ([\d,]+) kcal left/);
  await show(<NutritionDetailSurface meals={SAMPLE_MEALS} targets={SAMPLE_TARGETS} />);
  const nutrition = figure(screen.getByRole("region", { name: "Today at a glance" }).textContent ?? "", /([\d,]+)\s*kcal left/);
  const log = figure((await show(<LogPage />)).textContent ?? "", /([\d,]+) kcal · \d+g protein left/);
  return { today, sheet, nutrition, log };
}

async function freshPreviewDay(kind: "sample" | "new-user") {
  window.localStorage.clear();
  if (kind === "new-user") window.localStorage.setItem(PREVIEW_KIND_STORAGE_KEY, "new-user");
  dayLog.resetDayLogForIdentity({ mode: "preview" }, true);
  bodyLog.resetBodyLogForIdentity({ mode: "preview" }, true);
  goal.configurePreviewGoalContext();
  await act(async () => {
    await dayLog.initializeDayLog();
    await bodyLog.initializeBodyLog();
  });
}

beforeEach(async () => {
  await freshPreviewDay("sample");
});
afterEach(cleanup);

describe("lead decision A: a new preview user gets no sample data", () => {
  it("seeds the sample meals for the sample user and nothing for a new user, today and the next day", async () => {
    expect(dayLog.getDayLogSnapshot().meals.length).toBe(SAMPLE_MEALS.length);
    await freshPreviewDay("new-user");
    expect(dayLog.getDayLogSnapshot().meals).toEqual([]);
    // The next day: no device copy for that day, and the page offers the server's sample seed.
    dayLog.hydrateDayLog(SAMPLE_MEALS);
    dayLog.resetDayLogForIdentity({ mode: "preview" }, true);
    await act(async () => {
      await dayLog.initializeDayLog();
    });
    expect(dayLog.getDayLogSnapshot().meals).toEqual([]);
    expect(dayLog.previewSeedFor("2026-12-06")).toEqual([]);
  });

  it("shows the new user's week and Today with no sample meals or sample days", async () => {
    await freshPreviewDay("new-user");
    const text = (await show(dashboard())).textContent ?? "";
    expect(text).not.toMatch(/Sample/);
    expect(text).not.toContain("Greek yogurt");
    expect(text).toMatch(/0 meals/);
  });

  it("builds the new user's Progress from their own days only", async () => {
    await freshPreviewDay("new-user");
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const text =
      (await show(<ProgressClient scope="preview" serverToday={TODAY} history={{ kind: "sample" }} meals={SAMPLE_MEALS} targets={SAMPLE_TARGETS} />))
        .textContent ?? "";
    expect(text).toContain("Your progress starts with today.");
    expect(text).not.toMatch(/Sample|Down \d|First weigh-in|29 of 30|50 meals/);
    expect(text).toMatch(/0 of 30 days/);
    // A fresh [] for serverMeals looped in the browser; jsdom does not reproduce it, the shot script does.
    expect(errors.mock.calls.flat().join(" ")).not.toMatch(/Maximum update depth/);
    errors.mockRestore();

    const days = progressView.buildRangeDays({
      today: "2026-12-06",
      days: 30,
      todayTotals: { calories: 0, protein: 0, carbs: 0, fat: 0 },
      todayMealCount: 0,
      history: progressView.previewHistorySource(true, [{ date: "2026-12-05", calories: 520, protein: 40, carbs: 50, fat: 15, mealCount: 1 }]),
    });
    expect(days.filter((day) => day.source === "sample")).toEqual([]);
    expect(progressView.daysLogged(days)).toBe(1);
  });

  it("keeps the sample history, tagged, for the default sample user", async () => {
    const text =
      (await show(<ProgressClient scope="preview" serverToday={TODAY} history={{ kind: "sample" }} meals={SAMPLE_MEALS} targets={SAMPLE_TARGETS} />))
        .textContent ?? "";
    expect(text).toMatch(/Sample/);
    expect(text).toMatch(/Down \d/);
  });
});

describe("lead decision B: one kcal-left source", () => {
  it("every consumer shows the same figure, and all move when the targets change in Settings", async () => {
    const before = await figures();
    expect(new Set(Object.values(before)).size).toBe(1);

    const plan = goal.getGoalContextSnapshot().goalPlan!;
    await act(async () => {
      await goal.setGoalPlan({ ...plan, macroTargets: { ...plan.macroTargets, calories: plan.macroTargets.calories + 300 } });
    });
    const after = await figures();
    expect(new Set(Object.values(after)).size).toBe(1);
    expect(after.today).toBe(before.today + 300);
  });

  it("the first-day hero reads kcal left from the same budget after a meal", async () => {
    await freshPreviewDay("new-user");
    window.localStorage.setItem(firstDayKey("preview-new"), JSON.stringify({ date: TODAY, startedBy: "setup-1", coachAsked: false }));
    await act(async () => {
      await dayLog.addMeal({
        mealType: "breakfast",
        name: "Banana",
        items: [{ name: "Banana", servings: 1, calories: 134, protein: 2, carbs: 35, fat: 0 }],
      });
    });
    await show(dashboard());
    const ring = screen.getByRole("img", { name: /calories consumed/ });
    const hero = figure(ring.getAttribute("aria-label") ?? "", /([\d,]+) remaining/);
    const log = figure((await show(<LogPage />)).textContent ?? "", /([\d,]+) kcal · \d+g protein left/);
    expect(hero).toBe(log);
    expect(hero).toBe(dayLog.computeDayBudget({
      date: TODAY,
      meals: dayLog.getDayLogSnapshot().meals,
      totals: sumMeals(dayLog.getDayLogSnapshot().meals),
      targets: SAMPLE_TARGETS,
      goalPlan: goal.getGoalContextSnapshot().goalPlan,
      integration: goal.getGoalContextSnapshot().integrationSummary,
    }).remaining.calories);
  });
});

describe("lead decision D: the first-day Coach step", () => {
  it("names the step that is actually next", () => {
    const steps = firstDaySteps({ mealCount: 1, weighedToday: false, coachAsked: true });
    expect(nextFirstDayStep(steps)).toEqual({ step: { id: "weight", done: false }, number: 2 });
    expect(nextFirstDayStep(firstDaySteps({ mealCount: 1, weighedToday: true, coachAsked: true }))).toBeNull();
  });

  it("counts the Coach step when a message was sent today, not when Ask coach was tapped", async () => {
    await freshPreviewDay("new-user");
    window.localStorage.setItem(firstDayKey("preview-new"), JSON.stringify({ date: TODAY, startedBy: "setup-1", coachAsked: true }));
    let text = (await show(dashboard())).textContent ?? "";
    expect(text).toContain("0 of 3 done");
    window.localStorage.setItem(coachSentKey("preview"), TODAY);
    text = (await show(dashboard())).textContent ?? "";
    expect(text).toContain("1 of 3 done");
    expect(text).toContain("First day · step 1 of 3");
  });
});

describe("lead decisions C and G: weight and waist saves", () => {
  it("logs a weight with one-tap Undo that clears a day that had none", async () => {
    await show(<LogWeightSheet open onOpenChange={() => undefined} today={TODAY} last={{ date: TODAY, lb: 180 }} />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /^Save / }));
    });
    await settle();
    expect(bodyLog.getBodyLogSnapshot().entries.find((entry) => entry.date === TODAY)?.weightKg).toBeGreaterThan(0);
    const toast = screen.getByRole("status");
    expect(toast.textContent).toMatch(/Weight logged/);
    await act(async () => {
      fireEvent.click(within(toast).getByRole("button", { name: "Undo" }));
    });
    await settle();
    expect(bodyLog.getBodyLogSnapshot().entries.find((entry) => entry.date === TODAY)?.weightKg).toBeUndefined();
  });

  it("Undo puts back the weight that day had before", async () => {
    await act(async () => {
      await bodyLog.addBodyLogEntry({ date: TODAY, weightKg: 80 });
    });
    await show(<LogWeightSheet open onOpenChange={() => undefined} today={TODAY} last={{ date: TODAY, lb: 80 * 2.20462 }} />);
    fireEvent.click(screen.getByRole("button", { name: "Increase Weight" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /^Save / }));
    });
    await settle();
    expect(bodyLog.getBodyLogSnapshot().entries.find((entry) => entry.date === TODAY)?.weightKg).not.toBe(80);
    await act(async () => {
      fireEvent.click(within(screen.getByRole("status")).getByRole("button", { name: "Undo" }));
    });
    await settle();
    expect(bodyLog.getBodyLogSnapshot().entries.find((entry) => entry.date === TODAY)?.weightKg).toBe(80);
  });

  it("saving a waist shows Undo, which restores the earlier list", async () => {
    const saved: unknown[] = [];
    const restored: unknown[] = [];
    await show(
      <BodyTiles
        rangeLabel="Last 30 days"
        weights={[]}
        water={[]}
        mood={[]}
        waist={[{ date: "2026-11-01", cm: 90 }]}
        today={TODAY}
        unit="kg"
        units="metric"
        onSaveWaist={(entry) => {
          saved.push(entry);
          return true;
        }}
        onRestoreWaist={(entries) => {
          restored.push(entries);
          return true;
        }}
      />
    );
    expect(document.body.textContent).toContain("90.0cm");
    fireEvent.click(screen.getByRole("button", { name: "Update" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /^Save .* cm$/ }));
    });
    expect(saved).toEqual([{ date: TODAY, cm: 90 }]);
    await act(async () => {
      fireEvent.click(within(screen.getByRole("status")).getByRole("button", { name: "Undo" }));
    });
    expect(restored).toEqual([[{ date: "2026-11-01", cm: 90 }]]);
  });

  it("a weigh-in in sample mode joins the sample history instead of replacing it", () => {
    const sample = progressView.sampleWeights("2026-12-05", 30);
    const merged = progressView.withSampleWeights(sample, [{ date: "2026-12-04", lb: 179.4 }]);
    expect(merged.length).toBe(sample.length + 1);
    expect(merged.find((point) => point.date === "2026-12-04")?.lb).toBe(179.4);
    const replaced = progressView.withSampleWeights(sample, [{ date: "2026-12-05", lb: 179 }]);
    expect(replaced.length).toBe(sample.length);
    expect(replaced.at(-1)).toEqual({ date: "2026-12-05", lb: 179 });
  });
});

describe("lead decision H: units from Settings", () => {
  it("states weight in kg or lb", () => {
    expect(progressView.weightUnitFor("metric")).toBe("kg");
    expect(progressView.formatWeight(180.8, "kg")).toBe("82.0 kg");
    const summary = progressView.weightSummary(
      [{ date: "2026-11-21", lb: 182.6 }, { date: "2026-12-05", lb: 180.8 }],
      "2026-12-05",
      30
    );
    expect(progressView.weightVerdict(summary, "kg")).toBe("Down 0.8 kg, about 0.4 kg a week.");
    expect(progressView.waistIn("imperial", 86.36)).toEqual({ value: 34, unit: "in" });
  });
});
