import { describe, expect, it } from "vitest";
import { mergeRecoveryInputs } from "@/components/movement/use-readiness";
import { buildPreviewGarminSummary } from "@/lib/goal-context";
import { SAMPLE_RECOVERY } from "@/lib/recovery";

describe("mergeRecoveryInputs", () => {
  it("never shows sample numbers to a signed-in user with no entries", () => {
    const merged = mergeRecoveryInputs({ sampleUser: false, today: null, yesterday: null, waterMl: undefined });
    expect(merged.sample).toBe(false);
    expect(merged.inputs).toEqual({ sleepMinutes: undefined, sleepQuality: undefined, soreness: undefined, bottles: undefined });
    expect(merged.sorenessFrom).toBeNull();
  });

  it("uses a signed-in user's own entries and water", () => {
    const merged = mergeRecoveryInputs({
      sampleUser: false,
      today: { sleepMinutes: 400, sleepQuality: "poor", soreness: { legs: 3 } },
      yesterday: { soreness: { upper: 8 } },
      waterMl: 1000,
    });
    expect(merged.inputs).toEqual({ sleepMinutes: 400, sleepQuality: "poor", soreness: { legs: 3 }, bottles: 2 });
    expect(merged.sorenessFrom).toBe("today");
  });

  it("carries yesterday's soreness forward when today has none", () => {
    const merged = mergeRecoveryInputs({ sampleUser: false, today: { sleepMinutes: 420 }, yesterday: { soreness: { legs: 7 } }, waterMl: undefined });
    expect(merged.inputs.soreness).toEqual({ legs: 7 });
    expect(merged.sorenessFrom).toBe("yesterday");
  });

  it("starts the preview user from the sample and lets entered values replace it", () => {
    const blank = mergeRecoveryInputs({ sampleUser: true, today: null, yesterday: null, waterMl: undefined });
    expect(blank.sample).toBe(true);
    expect(blank.inputs.sleepMinutes).toBe(SAMPLE_RECOVERY.sleepMinutes);
    expect(blank.inputs.bottles).toBe(SAMPLE_RECOVERY.bottles);

    const entered = mergeRecoveryInputs({ sampleUser: true, today: { sleepMinutes: 300, soreness: { legs: 9 } }, yesterday: null, waterMl: 1500 });
    expect(entered.inputs.sleepMinutes).toBe(300);
    expect(entered.inputs.sleepQuality).toBeUndefined();
    expect(entered.inputs.soreness).toEqual({ ...SAMPLE_RECOVERY.soreness, legs: 9 });
    expect(entered.inputs.bottles).toBe(3);
    expect(entered.sorenessFrom).toBe("today");
  });

  it("gives a new preview user nothing from the sample", () => {
    const merged = mergeRecoveryInputs({ sampleUser: false, today: null, yesterday: null, waterMl: undefined });
    expect(merged.sample).toBe(false);
    expect(merged.inputs.sleepMinutes).toBeUndefined();
    expect(merged.inputs.soreness).toBeUndefined();
    expect(merged.inputs.bottles).toBeUndefined();
    expect(merged.sleepFrom).toBeNull();
  });

  it("uses the Garmin preview sample's sleep when the sample is on and nothing was entered", () => {
    const integration = buildPreviewGarminSummary("2026-12-05");
    const merged = mergeRecoveryInputs({ sampleUser: true, today: null, yesterday: null, waterMl: undefined, integration });
    expect(merged.inputs.sleepMinutes).toBe(Math.round(integration.sleepHours! * 60));
    expect(merged.sleepFrom).toBe("wearable");
    const entered = mergeRecoveryInputs({ sampleUser: true, today: { sleepMinutes: 300 }, yesterday: null, waterMl: undefined, integration });
    expect(entered.inputs.sleepMinutes).toBe(300);
    expect(entered.sleepFrom).toBe("entered");
  });
});
