// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MealPlanPersistence, PlanDay } from "@/lib/use-meal-plan";

// B7: a recipe opened from Meal plan owns one history entry, and so does the cook view inside it.
const state = vi.hoisted(() => ({ days: [] as PlanDay[], persistence: {} as MealPlanPersistence }));

vi.mock("@/lib/use-meal-plan", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/use-meal-plan")>()),
  useMealPlan: () => ({ ...state, setPlanMeal: vi.fn(async () => ({ ok: true })), createStarterMealPlan: vi.fn(), ensurePlanDay: vi.fn(), removePlanDay: vi.fn(), removePlanDays: vi.fn() }),
}));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: null }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {}, replace: () => {} }),
  usePathname: () => "/app/meal-plan",
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

const { buildStarterDays } = await import("@/lib/use-meal-plan");
const { recipeForPlannedMeal } = await import("@/lib/meal-plan-logic");
const { default: MealPlanPage } = await import("@/app/app/meal-plan/page");

const settle = async () => {
  await act(async () => {
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
  });
};

function popTo(url: string) {
  window.history.replaceState(null, "", url);
  window.dispatchEvent(new PopStateEvent("popstate", { state: null }));
}

const recipeDialog = () => screen.queryByRole("dialog", { name: new RegExp(firstRecipe().title) });
const cookOpen = () => window.location.search.includes("cook=1");
function firstPlanned() {
  const day = state.days[0];
  const meal = day.meals.find((candidate) => recipeForPlannedMeal(candidate))!;
  return { day, meal };
}
const firstRecipe = () => recipeForPlannedMeal(firstPlanned().meal)!;
const entryUrl = () => {
  const { day, meal } = firstPlanned();
  return `/app/meal-plan?${new URLSearchParams({ day: day.iso, slot: meal.slot, recipe: firstRecipe().id })}`;
};

let pushes: string[];
let backs: number;

beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false, media: query,
    addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {},
  }));
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} unobserve() {} });
  state.days = buildStarterDays();
  state.persistence = { mode: "preview", status: "idle", userId: null, weekStart: state.days[0].iso, error: null };
  window.history.replaceState(null, "", "/app/meal-plan");
  sessionStorage.clear();
  pushes = [];
  backs = 0;
  const realPush = window.history.pushState.bind(window.history);
  vi.spyOn(window.history, "pushState").mockImplementation((data, unused, url) => { pushes.push(String(url)); realPush(data, unused, url); });
  vi.spyOn(window.history, "back").mockImplementation(() => { backs += 1; });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function openFirst() {
  render(<MealPlanPage />);
  await settle();
  const label = `Open recipe: ${firstPlanned().meal.title}`;
  fireEvent.click(screen.getAllByRole("button").find((button) => button.textContent === label)!);
  await settle();
}

describe("B7: recipe history on Meal plan", () => {
  it("opening pushes one entry naming the day, slot and recipe; Back closes it and stays on Meal plan", async () => {
    await openFirst();
    expect(pushes).toEqual([entryUrl()]);
    expect(recipeDialog()).toBeTruthy();

    await act(async () => popTo("/app/meal-plan"));
    await settle();
    expect(recipeDialog()).toBeNull();
    expect(window.location.pathname).toBe("/app/meal-plan");
  });

  it("the close button steps back over the pushed entry", async () => {
    await openFirst();
    fireEvent.click(screen.getByRole("button", { name: "Close recipe" }));
    await settle();
    expect(backs).toBe(1);
  });

  it("after a reload on a pushed recipe the plan reopens it once loaded, and Close still steps back", async () => {
    sessionStorage.setItem("fuelwell:meal-plan-pushed-recipe", "1");
    window.history.replaceState(null, "", entryUrl());
    render(<MealPlanPage />);
    await settle();
    expect(recipeDialog()).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close recipe" }));
    await settle();
    expect(backs).toBe(1);
  });

  it("a link to a recipe whose slot changed opens nothing", async () => {
    window.history.replaceState(null, "", entryUrl().replace(/recipe=[^&]+/, "recipe=not-this-one"));
    render(<MealPlanPage />);
    await settle();
    expect(recipeDialog()).toBeNull();
  });

  it("the cook view pushes its own entry; Back closes only the cook view, and its close steps back", async () => {
    await openFirst();
    fireEvent.click(screen.getByRole("button", { name: "Start cooking step by step" }));
    await settle();
    expect(pushes).toEqual([entryUrl(), `${entryUrl()}&cook=1`]);
    expect(cookOpen()).toBe(true);

    await act(async () => popTo(entryUrl()));
    await settle();
    expect(screen.queryByRole("button", { name: "Start cooking step by step" })).toBeTruthy();
    expect(recipeDialog()).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Start cooking step by step" }));
    await settle();
    expect(pushes).toHaveLength(3);
    await act(async () => {
      fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    });
    await settle();
    expect(backs).toBe(1);
  });
});
