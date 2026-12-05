// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Check, nextCheckState, type CheckState } from "@/components/ui/check";
import { Toggle } from "@/components/ui/toggle";
import { Toast } from "@/components/ui/toast";
import { FacetChoices, type Facet } from "@/components/patterns/facet-bar";
import { FilterPanel } from "@/components/patterns/filter-panel";

afterEach(cleanup);

describe("Toggle", () => {
  it("is a named switch that flips on click", () => {
    function Host() {
      const [on, setOn] = useState(false);
      return <Toggle aria-label="Fits what's left" checked={on} onCheckedChange={setOn} />;
    }
    render(<Host />);
    const sw = screen.getByRole("switch", { name: "Fits what's left" });
    expect(sw.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(sw);
    expect(sw.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(sw);
    expect(sw.getAttribute("aria-checked")).toBe("false");
  });

  it("does nothing when disabled", () => {
    const onChange = vi.fn();
    render(<Toggle aria-label="x" checked={false} onCheckedChange={onChange} disabled />);
    fireEvent.click(screen.getByRole("switch"));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("Check", () => {
  it("resolves mixed to checked, then unchecks", () => {
    expect(nextCheckState("mixed")).toBe(true);
    expect(nextCheckState(false)).toBe(true);
    expect(nextCheckState(true)).toBe(false);
  });

  it("is a named checkbox with mixed state", () => {
    function Host() {
      const [state, setState] = useState<CheckState>("mixed");
      return <Check aria-label="Vegan" checked={state} onCheckedChange={setState} />;
    }
    render(<Host />);
    const box = screen.getByRole("checkbox", { name: "Vegan" });
    expect(box.getAttribute("aria-checked")).toBe("mixed");
    fireEvent.click(box);
    expect(box.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(box);
    expect(box.getAttribute("aria-checked")).toBe("false");
  });
});

describe("FilterPanel", () => {
  function Host() {
    const [meals, setMeals] = useState<string[]>([]);
    const facets: Facet[] = [
      {
        id: "meal",
        label: "Meal",
        count: meals.length,
        onClear: () => setMeals([]),
        content: (
          <FacetChoices label="Meal" choices={[{ value: "Dinner", label: "Dinner", count: 244 }]} selected={meals} onChange={setMeals} />
        ),
      },
      { id: "time", label: "Time", valueLabel: "Up to 30 min", content: <p>time</p>, panelContent: <p>time panel</p> },
    ];
    return <FilterPanel facets={facets} onClearAll={() => setMeals([])} />;
  }

  it("renders the same facet config as sections and applies live", () => {
    render(<Host />);
    expect(screen.getByRole("complementary", { name: "Filters" })).toBeTruthy();
    expect(screen.getByText("time panel")).toBeTruthy();
    expect(screen.queryByText("time")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Dinner/ }));
    expect(screen.getByText("1 selected")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear Meal" }));
    expect(screen.queryByText("1 selected")).toBeNull();
  });

  it("shows Clear all when a facet is active", () => {
    render(<Host />);
    expect(screen.getByRole("button", { name: /Clear all/ })).toBeTruthy();
  });
});

describe("Toast position", () => {
  it("reads --fw-bottom-clearance with the old 104px + safe area as fallback", () => {
    render(<Toast>Saved</Toast>);
    const cls = screen.getByRole("status").className;
    expect(cls).toContain("bottom-[calc(var(--fw-bottom-clearance,calc(92px+env(safe-area-inset-bottom)))+12px)]");
  });
});
