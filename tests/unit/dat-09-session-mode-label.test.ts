import { describe, expect, it } from "vitest";
import { sessionModeLabel } from "@/components/layout/session-mode-label";

describe("sessionModeLabel", () => {
  it("labels the signed-out sample session truthfully", () => {
    expect(sessionModeLabel("preview")).toEqual({
      text: "Sample mode",
      detail: "Sample data. Changes stay on this device.",
    });
  });

  it("tells a new preview user it is a preview account, with no sample claim", () => {
    expect(sessionModeLabel("preview", true)).toEqual({
      text: "Preview account",
      detail: "Changes stay on this device.",
    });
  });

  it("shows nothing for a signed-in account or a session that never reaches the app shell", () => {
    expect(sessionModeLabel("authenticated")).toBeNull();
    expect(sessionModeLabel("authenticated", true)).toBeNull();
    expect(sessionModeLabel("anonymous")).toBeNull();
  });
});
