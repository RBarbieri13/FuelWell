// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// B7: a recipe opened on Recipes owns one history entry; Back closes it, Close steps back.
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
  usePathname: () => "/app/recipes",
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

import RecipesPage from "@/app/app/recipes/page";
import { RECIPES } from "@/lib/recipes-data";

const RECIPE_ID = RECIPES[0].id;

const settle = async () => {
  await act(async () => {
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
  });
};

function popTo(url: string) {
  window.history.replaceState(null, "", url);
  window.dispatchEvent(new PopStateEvent("popstate", { state: null }));
}

let pushes: string[];
let backs: number;

beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false, media: query,
    addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {},
  }));
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} unobserve() {} });
  window.history.replaceState(null, "", "/app/recipes");
  sessionStorage.clear();
  pushes = [];
  backs = 0;
  vi.spyOn(window.history, "pushState").mockImplementation((_data, _unused, url) => { pushes.push(String(url)); });
  vi.spyOn(window.history, "back").mockImplementation(() => { backs += 1; });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const openButtons = () => screen.getAllByRole("button", { name: /^Open recipe:/ });

describe("B7: recipe history on Recipes", () => {
  it("opening pushes one entry; Back (popstate to the list) closes the sheet and stays on Recipes", async () => {
    render(<RecipesPage />);
    await settle();
    fireEvent.click(openButtons()[0]);
    await settle();
    expect(pushes).toHaveLength(1);
    expect(pushes[0]).toMatch(/^\/app\/recipes\?recipe=/);
    expect(screen.getByRole("dialog")).toBeTruthy();

    await act(async () => popTo("/app/recipes"));
    await settle();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(window.location.pathname).toBe("/app/recipes");
  });

  it("the close button steps back over the pushed entry instead of leaving a dead one", async () => {
    render(<RecipesPage />);
    await settle();
    fireEvent.click(openButtons()[0]);
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Close recipe" }));
    await settle();
    expect(backs).toBe(1);
  });

  it("a recipe reached by a link closes in place, with no step back out of Recipes", async () => {
    window.history.replaceState(null, "", `/app/recipes?recipe=${RECIPE_ID}`);
    render(<RecipesPage />);
    await settle();
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close recipe" }));
    await settle();
    expect(backs).toBe(0);
    expect(pushes).toHaveLength(0);
    expect(window.location.search).toBe("");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("after a reload on a pushed recipe, Close still steps back", async () => {
    sessionStorage.setItem("fuelwell:recipes-pushed-entry", "1");
    window.history.replaceState(null, "", `/app/recipes?recipe=${RECIPE_ID}`);
    render(<RecipesPage />);
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Close recipe" }));
    await settle();
    expect(backs).toBe(1);
  });
});

