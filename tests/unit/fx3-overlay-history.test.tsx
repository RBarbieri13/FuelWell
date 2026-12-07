// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { useEffect, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useOverlayHistory } from "@/lib/use-overlay-history";

// B7: the shared history entry behind the recipe sheet (Recipes, Meal plan) and the cook view.
const KEY = "test:overlay-pushed";
const probe = {} as { api: ReturnType<typeof useOverlayHistory>; shown: string | null };

function Host({ keepOnUnmount = false }: { keepOnUnmount?: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  const api = useOverlayHistory(KEY, (params) => {
    setOpen(params.get("item"));
    return params.has("item");
  }, { keepOnUnmount });
  useEffect(() => {
    probe.api = api;
    probe.shown = open;
  });
  return null;
}

function popTo(url: string) {
  window.history.replaceState(null, "", url);
  window.dispatchEvent(new PopStateEvent("popstate", { state: null }));
}

let backs: number;

beforeEach(() => {
  window.history.replaceState(null, "", "/page");
  sessionStorage.clear();
  backs = 0;
  vi.spyOn(window.history, "back").mockImplementation(() => { backs += 1; });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("useOverlayHistory", () => {
  it("open pushes one entry; a second open replaces it; Back closes and the button then steps back", async () => {
    const push = vi.spyOn(window.history, "pushState");
    render(<Host />);
    act(() => probe.api.open("/page?item=a"));
    act(() => probe.api.open("/page?item=b"));
    expect(push).toHaveBeenCalledTimes(1);
    expect(window.location.search).toBe("?item=b");
    expect(sessionStorage.getItem(KEY)).toBe("1");

    act(() => popTo("/page"));
    expect(probe.shown).toBeNull();
    expect(sessionStorage.getItem(KEY)).toBeNull();

    act(() => popTo("/page?item=b"));
    expect(probe.shown).toBe("b");
    act(() => probe.api.close("/page"));
    expect(backs).toBe(1);
  });

  it("an overlay reached by a link closes in place, with no step back", () => {
    window.history.replaceState(null, "", "/page?item=a");
    render(<Host />);
    expect(probe.shown).toBe("a");
    act(() => probe.api.close("/page"));
    expect(backs).toBe(0);
    expect(window.location.search).toBe("");
    expect(probe.shown).toBeNull();
  });

  it("after a reload on a pushed entry, close still steps back", () => {
    sessionStorage.setItem(KEY, "1");
    window.history.replaceState(null, "", "/page?item=a");
    render(<Host />);
    act(() => probe.api.close("/page"));
    expect(backs).toBe(1);
  });

  it("unmount clears the flag by default and keeps it with keepOnUnmount", () => {
    sessionStorage.setItem(KEY, "1");
    window.history.replaceState(null, "", "/page?item=a");
    render(<Host />).unmount();
    expect(sessionStorage.getItem(KEY)).toBeNull();

    sessionStorage.setItem(KEY, "1");
    render(<Host keepOnUnmount />).unmount();
    expect(sessionStorage.getItem(KEY)).toBe("1");
    render(<Host keepOnUnmount />);
    act(() => probe.api.close("/page"));
    expect(backs).toBe(1);
  });
});
