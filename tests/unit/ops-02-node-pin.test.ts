import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

const pkg = JSON.parse(read("package.json")) as { engines?: { node?: string } };
const enginesMajor = pkg.engines?.node?.match(/^>=(\d+) <(\d+)$/);

describe("OPS-02 Node major pin", () => {
  it("engines.node is a single-major range", () => {
    expect(enginesMajor, `engines.node=${pkg.engines?.node}`).toBeTruthy();
    expect(Number(enginesMajor![2])).toBe(Number(enginesMajor![1]) + 1);
  });

  it(".nvmrc, Dockerfile and every workflow agree with engines.node", () => {
    const major = enginesMajor![1];
    expect(read(".nvmrc").trim().split(".")[0]).toBe(major);

    const from = read("Dockerfile").match(/^FROM node:(\d+)[^\s]*/m);
    expect(from?.[1]).toBe(major);

    const workflows = readdirSync(join(root, ".github/workflows")).filter((f) =>
      /\.ya?ml$/.test(f),
    );
    let pins = 0;
    for (const file of workflows) {
      for (const m of read(`.github/workflows/${file}`).matchAll(/node-version:\s*["']?(\d+)/g)) {
        pins += 1;
        expect(m[1], `${file} node-version`).toBe(major);
      }
    }
    expect(pins).toBeGreaterThan(0);
  });

  it("vercel.json fixes the install command to npm ci", () => {
    const config = JSON.parse(read("vercel.json")) as { installCommand?: string };
    expect(config.installCommand).toBe("npm ci");
  });
});
