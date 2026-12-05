import { describe, expect, it } from "vitest";
import { emailProblem, passwordRules, passwordStrength } from "@/lib/auth-validation";

describe("emailProblem", () => {
  it("accepts a normal address", () => {
    expect(emailProblem(" alex@example.com ")).toBeNull();
  });

  it("names the missing part", () => {
    expect(emailProblem("")).toBe("Enter your email address.");
    expect(emailProblem("alex@example")).toBe("Add the part after the dot, like example.com.");
    expect(emailProblem("alex@example.")).toBe("Add the part after the dot, like example.com.");
    expect(emailProblem("alex@")).toBe("Add the part after the @, like example.com.");
    expect(emailProblem("alex")).toMatch(/before and after the @/);
    expect(emailProblem("@example.com")).toMatch(/before and after the @/);
    expect(emailProblem("al ex@example.com")).toMatch(/space/);
  });
});

describe("passwordRules", () => {
  it("counts down to eight characters", () => {
    const [length] = passwordRules("abc4567");
    expect(length).toMatchObject({ met: false, progress: "1 to go" });
    expect(passwordRules("abcd4567")[0]).toMatchObject({ met: true, progress: undefined });
    expect(passwordRules("")[0].progress).toBeUndefined();
  });

  it("ticks the number and case rules", () => {
    const rules = Object.fromEntries(passwordRules("Abcdefg1").map((rule) => [rule.id, rule.met]));
    expect(rules).toEqual({ length: true, number: true, case: true });
    const lower = Object.fromEntries(passwordRules("abcdefgh").map((rule) => [rule.id, rule.met]));
    expect(lower).toEqual({ length: true, number: false, case: false });
  });
});

describe("passwordStrength", () => {
  it("keeps the old four-step scoring", () => {
    expect(passwordStrength("").level).toBe(0);
    expect(passwordStrength("abc").level).toBe(1);
    expect(passwordStrength("abcdefg1").level).toBe(2);
    expect(passwordStrength("Abcdefg1").level).toBe(3);
    expect(passwordStrength("Abcdefgh1234!").level).toBe(4);
  });
});
