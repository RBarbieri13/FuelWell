import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const lock = JSON.parse(readFileSync(join(root, "package-lock.json"), "utf8")) as {
  packages: Record<string, { version?: string }>;
};
const register = readFileSync(join(root, "docs/DEPENDENCY-REVIEW.md"), "utf8");

// Floors are the first versions outside each advisory's reported range.
const floors = [
  { name: "ws", advisory: "GHSA-37g9-w4hg-h9qr", floor: "8.23.0" },
  { name: "cross-spawn", advisory: "GHSA-ghv9-86vm-4v8m", floor: "7.1.0" },
];

function atLeast(version: string, floor: string) {
  const a = version.split(".").map(Number);
  const b = floor.split(".").map(Number);
  for (let i = 0; i < 3; i += 1) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return true;
}

describe("SEC-01 audit floor", () => {
  for (const { name, advisory, floor } of floors) {
    it(`${name} resolves at or above ${floor} everywhere in the lock`, () => {
      const entries = Object.entries(lock.packages).filter(
        ([path]) => path === `node_modules/${name}` || path.endsWith(`/node_modules/${name}`),
      );
      expect(entries.length).toBeGreaterThan(0);
      for (const [path, entry] of entries) {
        expect(atLeast(entry.version ?? "0.0.0", floor), `${path} ${entry.version}`).toBe(true);
      }
    });

    it(`${name} has a register row naming ${advisory}`, () => {
      const row = register.split("\n").find((line) => line.startsWith(`| \`${name}\``));
      expect(row, `no register row for ${name}`).toBeTruthy();
      expect(row).toContain(advisory);
    });
  }
});
