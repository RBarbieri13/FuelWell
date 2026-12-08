import { describe, expect, it } from "vitest";
import { resolveSettingsSection, searchSettings } from "@/components/settings/settings-sections";

describe("SHL-07 settings sections", () => {
  it("prefers ?section= over a hash", () => {
    expect(resolveSettingsSection("units", "#health-profile")).toBe("units");
  });

  it("maps every pre-SHL-07 anchor to the section that holds it now", () => {
    expect(resolveSettingsSection(null, "#health-profile")).toBe("targets");
    expect(resolveSettingsSection(null, "#preferences")).toBe("units");
    expect(resolveSettingsSection(null, "#privacy")).toBe("data");
    expect(resolveSettingsSection(null, "#subscription")).toBe("data");
    expect(resolveSettingsSection(null, "#support")).toBe("help");
    expect(resolveSettingsSection(null, "#delete-account")).toBe("account");
    expect(resolveSettingsSection(null, "#coach-preferences")).toBe("coach-preferences");
  });

  it("returns null for an unknown section so the hub shows", () => {
    expect(resolveSettingsSection("nope", "")).toBeNull();
    expect(resolveSettingsSection(null, "#nope")).toBeNull();
  });

  it("finds settings by the words people use, every word must match", () => {
    expect(searchSettings("allergies").map((hit) => hit.section)).toContain("targets");
    expect(searchSettings("allerg").map((hit) => hit.section).sort()).toEqual(["targets", "units"]);
    expect(searchSettings("sesame").map((hit) => hit.section).sort()).toEqual(["targets", "units"]);
    expect(searchSettings("Metric").map((hit) => hit.section)).toEqual(["units"]);
    expect(searchSettings("delete account")[0]?.label).toBe("Delete account");
    expect(searchSettings("  ")).toEqual([]);
    expect(searchSettings("zzz")).toEqual([]);
  });
});
