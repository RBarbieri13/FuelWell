import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  findContradictions,
  findUnusedTokens,
  parseTokenDefinitions,
} from "../helpers/theme-tokens";

function walk(directory: string, found: string[] = []) {
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) walk(path, found);
    else if (/\.(css|tsx?|mdx?)$/.test(entry)) found.push(path);
  }
  return found;
}

describe("theme token audit rules", () => {
  const css = (file: string, text: string) => ({ file, text });

  it("fails a token defined twice with different values in one scope", () => {
    const definitions = parseTokenDefinitions(
      css("a.css", ":root { --brand: #111; } :root { --brand: #222; } .dark { --brand: #333; }")
    );
    expect(findContradictions(definitions)).toEqual([
      { name: "--brand", scope: ":root", file: "a.css", values: ["#111", "#222"] },
    ]);
  });

  it("accepts the same token with different values in different scopes or the same value twice", () => {
    const definitions = parseTokenDefinitions(
      css("a.css", ":root { --brand: #111; --edge: 1px; } .dark { --brand: #333; } :root { --edge: 1px; }")
    );
    expect(findContradictions(definitions)).toEqual([]);
  });

  it("lists a token that nothing references and keeps one used by var(), by name or by utility class", () => {
    const theme = css(
      "theme.css",
      "@theme inline { --color-sky-50: #eef; --color-lonely-50: #fee; } :root { --used: 1px; --orphan: 2px; }"
    );
    const component = css("x.tsx", 'const a = "bg-sky-50 p-[var(--used)]";');
    const unused = findUnusedTokens(parseTokenDefinitions(theme), [theme, component]);
    expect(unused.map((definition) => definition.name)).toEqual(["--color-lonely-50", "--orphan"]);
  });

  it("does not count a definition as its own reference", () => {
    const theme = css("theme.css", ":root { --orphan: 2px; }");
    expect(findUnusedTokens(parseTokenDefinitions(theme), [theme]).map((d) => d.name)).toEqual(["--orphan"]);
  });
});

describe("product and marketing theme tokens", () => {
  const files = walk("src");
  const sources = files.map((file) => ({ file, text: readFileSync(file, "utf8") }));
  const definitions = sources
    .filter(({ file }) => file.endsWith(".css"))
    .flatMap(parseTokenDefinitions);

  it("reads the four theme stylesheets", () => {
    expect([...new Set(definitions.map((definition) => definition.file))].sort()).toEqual([
      "src/app/(marketing)/marketing.css",
      "src/app/(marketing-preview)/v2/globals-v2.css",
      "src/app/globals.css",
      "src/styles/vendor/shadcn/tailwind.css",
    ]);
    expect(definitions.length).toBeGreaterThan(300);
  });

  it("has no token defined twice with different values in one scope", () => {
    expect(findContradictions(definitions)).toEqual([]);
  });

  // Add a token here only with the reason it is read where this scan cannot
  // see (for example by the iOS generator); otherwise delete the definition.
  const KNOWN_UNUSED: string[] = [];

  it("has no defined token that nothing references", () => {
    expect(
      findUnusedTokens(definitions, sources).map((definition) => `${definition.file} ${definition.name}`)
    ).toEqual(KNOWN_UNUSED);
  });
});
