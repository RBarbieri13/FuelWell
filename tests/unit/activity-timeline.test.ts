import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import ActivityPage from "@/app/app/activity/page";

const state = vi.hoisted(() => ({ preview: false, owner: "owner-a", loadedOwner: "owner-a", populated: false }));
vi.mock("@/components/auth/preview-identity", () => ({
  usePreviewIdentity: () => state.preview,
  useSessionOwner: () => state.preview ? null : state.owner,
}));
vi.mock("@/lib/use-workout-log", () => ({
  useWorkoutLog: () => ({
    persistence: { mode: state.preview ? "preview" : "authenticated", userId: state.loadedOwner, status: "saved" },
    workouts: state.populated ? [{ id: "entry", name: "My saved ride", category: "Cardio", durationMin: 27, loggedAt: "2026-11-20T16:00:00Z" }] : [],
  }),
}));

it("shows an empty authenticated timeline, the loaded owner's activity, and separate preview examples", () => {
  const render = () => renderToStaticMarkup(createElement(ActivityPage));
  expect(render()).toContain("Your timeline will show");
  expect(render()).not.toContain("Breakfast logged");
  state.populated = true;
  expect(render()).toContain("My saved ride");
  expect(render()).not.toContain("Walk detected");
  state.owner = "owner-b";
  expect(render()).not.toContain("My saved ride");
  state.preview = true;
  expect(render()).toContain("Walk detected");
});
