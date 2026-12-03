import { describe, expect, it } from "vitest";
import { activitySignalNotice } from "@/app/app/activity/timeline-source";

const disconnected = { status: "disconnected", sourceLabel: "Garmin Connect" } as const;
const connected = { status: "connected", sourceLabel: "Garmin Connect" } as const;

describe("INT-ACTIVITY-DISCONNECTED-FLASH activity connection notice", () => {
  it("shows nothing while the connection state is not known", () => {
    expect(activitySignalNotice(disconnected, false)).toBeNull();
    expect(activitySignalNotice(undefined, false)).toBeNull();
  });

  it("shows Disconnected once the state is known and not connected", () => {
    expect(activitySignalNotice(disconnected, true)).toEqual({
      label: "Disconnected",
      title: "Garmin Connect",
      detail: "No wearable data reaches this timeline. Burns shown here are estimates from what you log.",
    });
  });

  it("shows nothing once the state is known and connected", () => {
    expect(activitySignalNotice(connected, true)).toBeNull();
  });
});
