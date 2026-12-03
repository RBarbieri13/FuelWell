import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

const pkg = JSON.parse(read("package.json")) as { engines?: { node?: string } };
const enginesMajor = pkg.engines?.node?.match(/^>=(\d+)(?:\.(\d+))? <(\d+)$/);

describe("OPS-02 Node major pin", () => {
  it("engines.node is a single-major range", () => {
    expect(enginesMajor, `engines.node=${pkg.engines?.node}`).toBeTruthy();
    expect(Number(enginesMajor![3])).toBe(Number(enginesMajor![1]) + 1);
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
      const text = read(`.github/workflows/${file}`);
      for (const m of text.matchAll(/node-version:\s*(.*)$/gm)) {
        pins += 1;
        const value = m[1].replace(/\s+#.*$/, "").trim().replace(/^["']|["']$/g, "");
        expect(value, `${file} node-version`).toMatch(new RegExp(`^${major}(\\.(\\d+|x))*$`));
      }
      for (const m of text.matchAll(/node-version-file:\s*(.*)$/gm)) {
        pins += 1;
        const value = m[1].replace(/\s+#.*$/, "").trim().replace(/^["']|["']$/g, "");
        expect(value, `${file} node-version-file`).toBe(".nvmrc");
      }
    }
    expect(pins).toBeGreaterThan(0);
  });

  it("engines.node starts no lower than any locked package's minimum for that major", () => {
    const major = Number(enginesMajor![1]);
    const minor = Number(enginesMajor![2] ?? 0);
    const lock = JSON.parse(read("package-lock.json")) as {
      packages: Record<string, { engines?: { node?: string } | string[] }>;
    };
    const below: string[] = [];
    for (const [name, entry] of Object.entries(lock.packages)) {
      const range = Array.isArray(entry.engines) ? undefined : entry.engines?.node;
      if (!range) continue;
      const minima = range.split("||").flatMap((clause) => {
        const c = clause.trim().replace(/v(?=\d)/g, "");
        const caret = c.match(/^\^(\d+)(?:\.(\d+))?/);
        if (caret) return Number(caret[1]) === major ? [Number(caret[2] ?? 0)] : [];
        const atLeast = c.match(/^>=\s*(\d+)(?:\.(\d+))?(?:\.\d+)?$/);
        if (atLeast) {
          if (Number(atLeast[1]) < major) return [0];
          if (Number(atLeast[1]) === major) return [Number(atLeast[2] ?? 0)];
        }
        return [];
      });
      if (minima.length > 0 && Math.min(...minima) > minor) below.push(`${name} ${range}`);
    }
    expect(below).toEqual([]);
  });

  it("vercel.json fixes the install command to npm ci", () => {
    const config = JSON.parse(read("vercel.json")) as { installCommand?: string };
    expect(config.installCommand).toBe("npm ci");
  });
});
