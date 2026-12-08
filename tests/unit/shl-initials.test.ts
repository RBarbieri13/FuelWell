import { describe, expect, it } from "vitest";
import { initialsFor } from "@/lib/initials";

describe("initialsFor", () => {
  it("takes the first and last word of a name", () => {
    expect(initialsFor("Alex Preview")).toBe("AP");
    expect(initialsFor("  maya  de la cruz ")).toBe("MC");
  });

  it("uses two letters of a single name", () => {
    expect(initialsFor("Sam")).toBe("SA");
    expect(initialsFor("Ó")).toBe("Ó");
  });

  it("ignores punctuation", () => {
    expect(initialsFor("Ana-María (Coach)")).toBe("AC");
  });

  it("falls back to the email, then to a question mark", () => {
    expect(initialsFor("", "jo.smith@example.com")).toBe("JO");
    expect(initialsFor(null, null)).toBe("?");
    expect(initialsFor("  ", "@x.com")).toBe("?");
  });
});
