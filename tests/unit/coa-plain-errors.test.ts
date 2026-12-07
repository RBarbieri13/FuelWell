// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { plainTurnError } from "@/lib/coach/client-store";
import { BUDGET_EXCEEDED_MESSAGE } from "@/lib/coach/cost";

describe("COA-08 decision G: an error card never prints raw server or provider text", () => {
  it("replaces provider and server detail with plain words and keeps the detail in the console", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(plainTurnError("Provider overloaded (anthropic 529)")).toBe("Coach couldn't answer just now.");
    expect(plainTurnError("HTTP 502")).toBe("Coach couldn't answer just now.");
    expect(warn).toHaveBeenCalledWith("[coach] turn failed:", "Provider overloaded (anthropic 529)");
    warn.mockRestore();
  });

  it("keeps the copy FuelWell wrote for members", () => {
    expect(plainTurnError("Coach budget exhausted.", true)).toBe(BUDGET_EXCEEDED_MESSAGE);
    expect(plainTurnError(BUDGET_EXCEEDED_MESSAGE)).toBe(BUDGET_EXCEEDED_MESSAGE);
    expect(plainTurnError("Too many Coach requests. Try again in a minute.")).toBe("Too many Coach requests. Try again in a minute.");
  });
});
