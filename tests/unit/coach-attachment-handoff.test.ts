import { describe, expect, it } from "vitest";
import { handOffFiles, takeHandedFiles } from "@/lib/coach/attachment-handoff";

describe("coach attachment handoff", () => {
  it("hands the files over once, then forgets them", () => {
    const file = new File(["menu"], "menu.jpg", { type: "image/jpeg" });
    handOffFiles([file], "Review this menu", { send: true });

    expect(takeHandedFiles()).toEqual({ files: [file], prompt: "Review this menu", send: true });
    expect(takeHandedFiles()).toBeNull();
  });

  it("holds nothing for an empty pick", () => {
    handOffFiles([], "ignored");
    expect(takeHandedFiles()).toBeNull();
  });
});
