import { expect, test, type Page } from "./helpers/test";
import { calendarDate, TIME_ZONE_HEADER } from "../src/lib/calendar-day";
import { sumMeals, type MealRecord } from "../src/lib/fuelwell-data";
import type { WorkoutEntry } from "../src/lib/coach/types";
import { ACTIVITY_SOURCE_LABELS, activitySourceLabel } from "../src/app/app/activity/timeline-source";
import { authenticateCandidate } from "./helpers/authenticate";

/**
 * Component-level clipping gate.
 *
 * The older mobile gate (mobile-route-containment.spec.ts) only asserts on
 * document/body width, so a child clipped by an `overflow-hidden` ancestor
 * can pass while being unreadable on a real phone. This spec inspects every
 * visible content-bearing element and fails when:
 *
 *   1. it extends past the viewport (outside an intentional horizontal
 *      scroller),
 *   2. it is cut off by an `overflow-hidden`/`clip` ancestor, or
 *   3. its own hidden overflow swallows content without an explicit
 *      single-line ellipsis treatment.
 *
 * Tables, code, and formulas may scroll inside their own bounded containers
 * (any ancestor with overflow-x auto/scroll is treated as intentional); the
 * page itself may not scroll horizontally.
 */

const WIDTHS = [320, 375, 390, 430] as const;
const VIEWPORT_HEIGHT = 844;

const candidate = process.env.FUELWELL_TEST_SUITE === "candidate";
const signupRoute = candidate ? "/signup" : "/signup?preview=new-user";

const ROUTES = [
  ...(candidate ? [] : ["/preview", "/preview/new-user", "/ios-preview"]),
  "/signup",
  ...(candidate ? [] : ["/signup?preview=new-user"]),
  "/privacy",
  "/support",
  "/app/dashboard",
  "/app/daily-review",
  "/app/log",
  "/app/coach",
  "/app/workouts",
  "/app/fitness",
  "/app/recipes",
  "/app/grocery-list",
  "/app/recovery",
  "/app/progress",
  "/app/profile",
  "/app/settings",
  "/app/onboarding",
  "/app/activity",
  "/app/nutrition",
  "/app/meal-plan",
  "/app/dashboard/score",
  "/app/coach/attachments",
  "/app/coach/menu-review",
  "/app/workouts/low-impact-strength",
  "/app/workouts/low-impact-strength/live",
] as const;

type Offender = {
  kind: "viewport-overflow" | "ancestor-clip" | "self-clip";
  tag: string;
  className: string;
  text: string;
  rect: { left: number; right: number; width: number };
  clip?: { tag: string; className: string; left: number; right: number };
};

async function settle(page: Page) {
  await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
  await page
    .waitForFunction(() => document.querySelectorAll(".animate-pulse").length === 0, undefined, {
      timeout: 10_000,
    })
    .catch(() => {});
  await page.waitForTimeout(400);
}

async function clippedComponents(page: Page): Promise<{
  documentWidth: number;
  offenders: Offender[];
}> {
  return page.evaluate(() => {
    const EPSILON = 1;
    const vw = window.innerWidth;
    const styles = new Map<Element, CSSStyleDeclaration>();
    const styleOf = (el: Element) => {
      let s = styles.get(el);
      if (!s) {
        s = getComputedStyle(el);
        styles.set(el, s);
      }
      return s;
    };
    const scrollableX = (v: string) => v === "auto" || v === "scroll";
    const hiddenX = (v: string) => v === "hidden" || v === "clip";
    const CONTENT_TAGS = new Set([
      "IMG",
      "SVG",
      "INPUT",
      "BUTTON",
      "SELECT",
      "TEXTAREA",
      "VIDEO",
      "CANVAS",
      "IFRAME",
    ]);
    const hasOwnText = (el: HTMLElement) =>
      Array.from(el.childNodes).some(
        (n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? "").trim().length > 0
      );
    // A styled box (visible background or border) getting chopped by a
    // clipping ancestor is just as broken as chopped text — the dashboard
    // EnergyStat card clip is exactly this case.
    const paintsBox = (el: HTMLElement, s: CSSStyleDeclaration) => {
      if (s.pointerEvents === "none") return false;
      const bg = s.backgroundColor;
      const hasBg = Boolean(bg) && bg !== "transparent" && !/rgba?\([^)]*,\s*0\)$/.test(bg);
      const hasBorder =
        parseFloat(s.borderLeftWidth) > 0 ||
        parseFloat(s.borderRightWidth) > 0 ||
        parseFloat(s.borderTopWidth) > 0 ||
        parseFloat(s.borderBottomWidth) > 0;
      return hasBg || hasBorder;
    };
    const describe = (el: HTMLElement) => ({
      tag: el.tagName,
      className: typeof el.className === "string" ? el.className : "",
      text: (el.textContent ?? "").trim().slice(0, 60),
    });

    const offenders: Array<Record<string, unknown>> = [];

    for (const el of Array.from(document.querySelectorAll<HTMLElement>("body *"))) {
      if (!(el instanceof HTMLElement)) continue;

      const style = styleOf(el);
      if (style.display === "none" || style.visibility === "hidden") continue;
      if (Number(style.opacity) === 0) continue;
      if (!hasOwnText(el) && !CONTENT_TAGS.has(el.tagName) && !paintsBox(el, style)) continue;
      if (el.closest('[aria-hidden="true"]')) continue;

      const rect = el.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) continue;

      let insideScroller = false;
      for (let a = el.parentElement; a; a = a.parentElement) {
        if (scrollableX(styleOf(a).overflowX)) {
          insideScroller = true;
          break;
        }
      }

      if (!insideScroller && (rect.right > vw + EPSILON || rect.left < -EPSILON)) {
        offenders.push({
          kind: "viewport-overflow",
          ...describe(el),
          rect: { left: rect.left, right: rect.right, width: rect.width },
        });
        continue;
      }

      if (!insideScroller) {
        for (let a = el.parentElement; a; a = a.parentElement) {
          const aStyle = styleOf(a);
          if (scrollableX(aStyle.overflowX)) break;
          if (hiddenX(aStyle.overflowX)) {
            const ar = a.getBoundingClientRect();
            if (rect.right > ar.right + EPSILON || rect.left < ar.left - EPSILON) {
              offenders.push({
                kind: "ancestor-clip",
                ...describe(el),
                rect: { left: rect.left, right: rect.right, width: rect.width },
                clip: {
                  tag: a.tagName,
                  className: typeof a.className === "string" ? a.className : "",
                  left: ar.left,
                  right: ar.right,
                },
              });
            }
            break;
          }
        }
      }

      // Self-clip only applies to an element's own text: painted containers
      // legitimately clip decorative (pointer-events-none) children, and any
      // real child that gets cut is reported by the ancestor-clip check.
      const deliberateEllipsis =
        style.textOverflow === "ellipsis" ||
        style.webkitLineClamp !== "none";
      if (
        hasOwnText(el) &&
        !deliberateEllipsis &&
        hiddenX(style.overflowX) &&
        el.scrollWidth > el.clientWidth + EPSILON
      ) {
        offenders.push({
          kind: "self-clip",
          ...describe(el),
          rect: { left: rect.left, right: rect.right, width: rect.width },
        });
      }
    }

    return {
      documentWidth: document.documentElement.scrollWidth,
      offenders: offenders.slice(0, 20) as never,
    };
  });
}

const verifiedCandidateContexts = new WeakSet<ReturnType<Page["context"]>>();

async function candidateLog<T>(page: Page, path: "workout-log" | "day-log"): Promise<T> {
  const zone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  const date = calendarDate(new Date(), zone);
  const response = await page.request.get(`/api/${path}?date=${date}`, { headers: { [TIME_ZONE_HEADER]: zone } });
  expect(response.status()).toBe(200);
  const log = await response.json();
  expect(log).toMatchObject({ signedIn: true, userId: expect.any(String), date });
  return log;
}

/** Leaf text in main that carries a digit, and any of it cut off by the viewport, an ancestor or its own box. */
async function visibleFigures(page: Page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const all: string[] = [];
    const clipped: string[] = [];
    for (const el of Array.from(document.querySelectorAll<HTMLElement>("main *"))) {
      if (el.children.length > 0 || el.closest("[aria-hidden='true'], .sr-only, svg")) continue;
      const text = (el.textContent ?? "").trim();
      if (!/\d/.test(text) || text.length > 40) continue;
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      if (rect.width === 0 || rect.height === 0 || style.visibility === "hidden") continue;
      all.push(text);
      let cut = rect.left < -1 || rect.right > vw + 1 || el.scrollWidth > el.clientWidth + 1;
      for (let parent = el.parentElement; parent && !cut; parent = parent.parentElement) {
        const parentStyle = getComputedStyle(parent);
        if (/auto|scroll/.test(parentStyle.overflowX)) break;
        if (/hidden|clip/.test(parentStyle.overflowX)) {
          const box = parent.getBoundingClientRect();
          cut = rect.left < box.left - 1 || rect.right > box.right + 1;
        }
      }
      if (cut) clipped.push(text);
    }
    return { all: Array.from(new Set(all)), clipped };
  });
}

async function openRoute(page: Page, route: string, width: number) {
  const routePage = await page.context().newPage();
  await routePage.emulateMedia({ reducedMotion: "reduce" });
  await routePage.setViewportSize({ width, height: VIEWPORT_HEIGHT });
  const response = await routePage.goto(route, { waitUntil: "domcontentloaded" });
  expect(response?.ok(), `Unable to render ${route} at ${width}px (HTTP ${response?.status()})`).toBe(true);
  if (candidate && route.startsWith("/app/") &&
      (!verifiedCandidateContexts.has(page.context()) || new URL(routePage.url()).pathname === "/login")) {
    await authenticateCandidate(routePage, route);
    verifiedCandidateContexts.add(page.context());
  }
  expect(new URL(routePage.url()).pathname).toBe(route.split("?")[0]);
  await settle(routePage);
  return routePage;
}

test.describe("FuelWell phone component clipping", () => {
  for (const width of WIDTHS) {
    test(`${width}px keeps every component readable on every primary route`, async ({ page }, testInfo) => {
      test.setTimeout(300_000);
      const failures: string[] = [];
      for (const route of ROUTES) {
        const routePage = await openRoute(page, route, width);
        await routePage.screenshot({
          path: testInfo.outputPath(
            `${width}-${route.replaceAll("/", "-").replaceAll("?", "_").slice(1)}.png`
          ),
          fullPage: false,
        });
        const report = await clippedComponents(routePage);
        if (report.documentWidth > width) {
          failures.push(`${route} @${width}: document scrolls horizontally (${report.documentWidth}px)`);
        }
        if (report.offenders.length > 0) {
          failures.push(`${route} @${width}: ${JSON.stringify(report.offenders, null, 2)}`);
        }
        await routePage.close();
      }
      expect(failures, failures.join("\n\n")).toEqual([]);
    });
  }
});

test.describe("dashboard decision metrics", () => {
  for (const width of WIDTHS) {
    test(`${width}px contains the daily decision state`, async ({ page }, testInfo) => {
      // A candidate run signs in first, and that alone can outlast the default budget.
      test.setTimeout(120_000);
      const routePage = await openRoute(page, "/app/dashboard", width);
      await routePage.screenshot({
        path: testInfo.outputPath(`${width}-dashboard-metrics.png`),
        fullPage: false,
      });
      const fuelCard = routePage.getByTestId("dashboard-fuel-card");
      await expect(fuelCard).toBeVisible();
      // TDY-01: the hero card's ring reads "kcal left" and its figure "protein left of Ng",
      // replacing the old "Calories left" / "Protein left" tiles.
      const empty = fuelCard.getByText(/ · 0 meals$/);
      if (candidate && await empty.isVisible()) {
        const log = await candidateLog<{ meals: MealRecord[] }>(routePage, "day-log");
        expect(sumMeals(log.meals).calories).toBe(0);
        await expect(routePage.getByText(/No meals, workouts, or recovery inputs are logged yet/)).toBeVisible();
      }
      await expect(fuelCard.getByText("kcal left", { exact: true })).toBeVisible();
      await expect(fuelCard.getByText(/^protein left of \d+g$/)).toBeVisible();
      const report = await clippedComponents(routePage);
      expect(
        report.offenders,
        `dashboard has clipped components @${width}px:\n${JSON.stringify(report.offenders, null, 2)}`
      ).toEqual([]);
      await routePage.close();
    });
  }
});

test("320px uses compact, readable controls instead of clipped desktop patterns", async ({ page }, testInfo) => {
  test.setTimeout(120_000);

  const activityPage = await openRoute(page, "/app/activity", 320);
  if (candidate) {
    const log = await candidateLog<{ workouts: WorkoutEntry[] }>(activityPage, "workout-log");
    const dayLog = await candidateLog<{ meals: MealRecord[] }>(activityPage, "day-log");
    // MOV: the timeline lists the day's meals beside its activities (and a lunch-gap row), so only the rows
    // that open the activity view are the logged workouts.
    const timeline = activityPage.getByRole("region", { name: "Today’s timeline" });
    const activityRows = timeline.getByRole("listitem").filter({ has: activityPage.locator('a[href="/app/fitness"]') });
    await expect(activityRows).toHaveCount(log.workouts.length);
    if (log.workouts.length === 0 && dayLog.meals.length === 0) {
      await expect(timeline.getByText("Your timeline will show the workouts and activities you log today.")).toBeVisible();
    } else {
      for (const workout of log.workouts) {
        const rows = activityRows.filter({ hasText: workout.name });
        const label = activitySourceLabel(workout);
        expect(ACTIVITY_SOURCE_LABELS).toContain(label);
        await expect(rows.getByText(label, { exact: true }).first()).toBeVisible();
      }
    }
    await expect(timeline.getByText("Sample", { exact: true })).toHaveCount(0);
  } else {
    // The figures are read from each Movement view, so a changed sample day cannot leave this check passing for nothing.
    for (const route of ["/app/activity", "/app/fitness", "/app/recovery"] as const) {
      const movementPage = route === "/app/activity" ? activityPage : await openRoute(page, route, 320);
      const figures = await visibleFigures(movementPage);
      expect(figures.all.length, `${route} shows no figures at 320`).toBeGreaterThanOrEqual(3);
      expect(figures.clipped, `${route} clips figures at 320`).toEqual([]);
      for (const text of figures.all.slice(0, 6)) {
        await expect(movementPage.locator("main").getByText(text, { exact: true }).first()).toBeVisible();
      }
      if (route !== "/app/activity") await movementPage.close();
    }
  }
  await activityPage.screenshot({
    path: testInfo.outputPath("320-activity-readable-metrics.png"),
    fullPage: false,
  });
  await activityPage.close();

  const recipesPage = await openRoute(page, "/app/recipes", 320);
  await expect(recipesPage.getByRole("button", { name: "Meal", exact: true })).toBeVisible();
  await recipesPage.screenshot({
    path: testInfo.outputPath("320-recipes-native-filter.png"),
    fullPage: false,
  });
  await recipesPage.close();

  const settingsPage = await openRoute(page, "/app/settings", 320);
  await expect(settingsPage.getByRole("searchbox", { name: "Search settings" })).toBeVisible();
  await expect(settingsPage.getByRole("link", { name: /Targets and goal/ })).toBeVisible();
  await settingsPage.screenshot({
    path: testInfo.outputPath("320-settings-section-hub.png"),
    fullPage: false,
  });
  await settingsPage.close();

  const coachPage = await openRoute(page, "/app/coach", 320);
  await expect(coachPage.getByText("Plan, log, and review. Changes wait for your OK.", { exact: true })).toBeVisible();
  await expect(coachPage.getByRole("link", { name: "Move", exact: true })).toBeVisible();
  await coachPage.screenshot({
    path: testInfo.outputPath("320-coach-compact-header.png"),
    fullPage: false,
  });
  await coachPage.close();

  const workoutsPage = await openRoute(page, "/app/workouts", 320);
  const recommendationCard = workoutsPage.getByTestId("workout-recommendation");
  const recommendationBox = await recommendationCard.boundingBox();
  expect(recommendationBox, "coach recommendation is missing").toBeTruthy();
  expect(
    recommendationBox!.height,
    "coach recommendation still consumes nearly the entire phone viewport"
  ).toBeLessThan(600);
  await workoutsPage.screenshot({
    path: testInfo.outputPath("320-workouts-progressive-recommendation.png"),
    fullPage: false,
  });
  await workoutsPage.close();

  const workoutPage = await openRoute(page, "/app/workouts/low-impact-strength", 320);
  const workoutTitle = workoutPage.getByRole("heading", { level: 1 });
  await expect(workoutTitle).toBeVisible();
  const titleBox = await workoutTitle.boundingBox();
  const heroBox = await workoutPage.locator("main header").first().boundingBox();
  expect(titleBox, "workout title is missing").toBeTruthy();
  expect(heroBox, "workout hero is missing").toBeTruthy();
  expect(
    titleBox!.width / heroBox!.width,
    "workout title is still squeezed into a narrow desktop-style column"
  ).toBeGreaterThan(0.72);
  await workoutPage.screenshot({
    path: testInfo.outputPath("320-workout-detail-readable-hero.png"),
    fullPage: false,
  });
  await workoutPage.close();
});

test.describe("keyboard-open states", () => {
  // iOS resizes the WKWebView viewport when the keyboard opens. Approximate
  // that by focusing the screen's primary input at a compressed viewport
  // height and requiring the focused control to stay visible and the layout
  // to stay contained.
  const KEYBOARD_HEIGHT = 500;
  const INPUT_ROUTES: Array<{ route: string; focus: string }> = [
    // Scoped to main: the desktop top bar's search field (SHL-11) is also a
    // search input, earlier in the DOM and hidden on phones.
    { route: "/app/log", focus: "main input[type='search'], main input[placeholder*='Search']" },
    { route: "/app/coach", focus: "textarea, input[placeholder*='photo']" },
    { route: signupRoute, focus: "input[type='email']" },
  ];
  for (const width of [320, 390] as const) {
    for (const { route, focus } of INPUT_ROUTES) {
      test(`${width}px keeps the focused input usable on ${route}`, async ({ page }, testInfo) => {
        test.setTimeout(120_000);
        const routePage = await openRoute(page, route, width);
        const input = routePage.locator(focus).first();
        // A tap re-resolves the locator if hydration replaces the server input.
        await input.click();
        await expect(input).toBeFocused();
        await routePage.setViewportSize({ width, height: KEYBOARD_HEIGHT });
        await input.scrollIntoViewIfNeeded();
        await expect(input).toBeFocused();
        await routePage.screenshot({
          path: testInfo.outputPath(
            `${width}-keyboard-${route.replaceAll("/", "-").replaceAll("?", "_").slice(1)}.png`
          ),
          fullPage: false,
        });
        const box = await input.boundingBox();
        expect(box, `focused input missing on ${route}`).toBeTruthy();
        expect(box!.y, "focused input scrolled above the viewport").toBeGreaterThanOrEqual(-1);
        expect(
          box!.y + box!.height,
          "focused input hidden below the keyboard viewport"
        ).toBeLessThanOrEqual(KEYBOARD_HEIGHT + 1);
        const report = await clippedComponents(routePage);
        expect(
          report.documentWidth,
          "keyboard state introduced horizontal scrolling"
        ).toBeLessThanOrEqual(width);
        await routePage.close();
      });
    }
  }
});

test.describe("signup layout", () => {
  for (const width of WIDTHS) {
    test(`${width}px keeps the ${candidate ? "account signup form reachable" : "preview signup action in the first viewport"}`, async ({ page }, testInfo) => {
      const routePage = await openRoute(page, signupRoute, width);
      await routePage.screenshot({
        path: testInfo.outputPath(`${width}-signup-${candidate ? "account" : "preview"}.png`),
        fullPage: false,
      });

      if (candidate) {
        const submit = routePage.getByRole("button", { name: "Create account", exact: true });
        await expect(routePage.getByRole("textbox", { name: "Email" })).toBeVisible();
        await expect(routePage.getByText("New-user preview account.", { exact: true })).toHaveCount(0);
        await submit.scrollIntoViewIfNeeded();
        await expect(submit).toBeInViewport();
        await routePage.close();
        return;
      }
      const disclosure = routePage.getByText("New-user preview account", { exact: false }).first();
      if (await disclosure.isVisible()) {
        const container = routePage
          .locator("div")
          .filter({ has: disclosure })
          .last();
        const disclosureBox = await container.boundingBox();
        expect(disclosureBox, "preview disclosure missing").toBeTruthy();
        expect(
          disclosureBox!.height,
          "preview disclosure dominates the first screen"
        ).toBeLessThanOrEqual(VIEWPORT_HEIGHT * 0.12);
      }

      const submit = routePage.getByRole("button", { name: /create preview account/i });
      await expect(submit).toBeVisible();
      const submitBox = await submit.boundingBox();
      expect(submitBox, "signup action missing").toBeTruthy();
      expect(
        submitBox!.y + submitBox!.height,
        "primary signup action is below the first viewport"
      ).toBeLessThanOrEqual(VIEWPORT_HEIGHT);
      await routePage.close();
    });
  }
});
