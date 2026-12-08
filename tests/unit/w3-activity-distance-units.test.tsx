// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { configurePreviewUnits } from "@/components/settings/use-units";
import { LogActivityCard } from "@/components/workouts/log-activity-card";
import {
  KM_PER_MILE,
  MANUAL_ACTIVITY_OPTIONS,
  distanceUnitFor,
  estimateMinutesFromDistance,
  formatDistance,
  milesFromDistance,
} from "@/lib/workout-estimates";
import type { WorkoutEntry } from "@/lib/coach/types";

vi.mock("@/lib/latest-weight", () => ({
  useLatestWeight: () => ({ weight: { kg: 80, lb: 176.4 }, text: "80.0 kg" }),
}));

afterEach(cleanup);

const walking = MANUAL_ACTIVITY_OPTIONS.find((option) => option.id === "walking")!;

describe("distance in the member's unit", () => {
  it("converts typed kilometres to the miles the log stores, and back for display", () => {
    expect(distanceUnitFor("metric")).toBe("km");
    expect(distanceUnitFor("imperial")).toBe("mi");
    expect(milesFromDistance(3, "mi")).toBe(3);
    expect(milesFromDistance(KM_PER_MILE * 3, "km")).toBeCloseTo(3, 10);
    expect(formatDistance(1.4, "mi")).toBe("1.4 mi");
    expect(formatDistance(1.4, "km")).toBe("2.3 km");
  });

  it("estimates the same minutes for the same ground in either unit", () => {
    expect(estimateMinutesFromDistance(walking, milesFromDistance(3, "mi"))).toBe(60);
    expect(estimateMinutesFromDistance(walking, milesFromDistance(3 * KM_PER_MILE, "km"))).toBe(60);
  });
});

function renderCard(units: "metric" | "imperial") {
  localStorage.setItem("fuelwell-units-v2:preview", units);
  act(() => configurePreviewUnits());
  const onAdd = vi.fn(async (entry: WorkoutEntry) => ({ ok: true as const, value: entry }));
  render(<LogActivityCard recentNames={["Walking"]} onAdd={onAdd as never} />);
  return onAdd;
}

describe("Log activity card", () => {
  it("asks a metric member for kilometres and stores miles", async () => {
    const onAdd = renderCard("metric");
    const field = screen.getByRole("spinbutton", { name: "Distance in kilometers" });
    fireEvent.change(field, { target: { value: "4.828" } });
    expect(screen.getByText(/Estimate from 60 min/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Add walking, 60 min" }));
    await act(async () => {});
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(onAdd.mock.calls[0][0].distanceMiles).toBeCloseTo(3, 2);
    expect(onAdd.mock.calls[0][0].durationMin).toBe(60);
  });

  it("asks an imperial member for miles and stores them as typed", async () => {
    const onAdd = renderCard("imperial");
    const field = screen.getByRole("spinbutton", { name: "Distance in miles" });
    fireEvent.change(field, { target: { value: "3" } });
    expect(screen.getByText(/Estimate from 60 min/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Add walking, 60 min" }));
    await act(async () => {});
    expect(onAdd.mock.calls[0][0].distanceMiles).toBe(3);
  });
});

describe("Coach workout card", () => {
  it("prints distance and set weight in the member's unit", async () => {
    const { WorkoutLoggedCard } = await import("@/components/coach/artifacts/WorkoutLoggedCard");
    const artifact = {
      id: "a1",
      type: "workout_logged",
      workout: {
        id: "w1", name: "Run", category: "Cardio", durationMin: 30, distanceMiles: 3, loggedAt: "2026-12-07T14:00:00Z",
        exercises: [{ name: "Bench press", sets: 3, reps: 8, weightKg: 60 }],
      },
    };
    for (const [units, distance, weight] of [["metric", "4.8", "3x8 @ 60 kg"], ["imperial", "3", "3x8 @ 132 lb"]] as const) {
      localStorage.setItem("fuelwell-units-v2:preview", units);
      act(() => configurePreviewUnits());
      const { container, unmount } = render(<WorkoutLoggedCard artifact={artifact as never} onAction={() => {}} />);
      const text = container.textContent ?? "";
      expect(text).toContain(`${distance}${units === "metric" ? "km" : "mi"}`);
      expect(text).toContain(weight);
      unmount();
    }
  });
});
