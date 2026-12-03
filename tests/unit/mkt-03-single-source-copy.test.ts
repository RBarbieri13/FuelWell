import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import * as copy from "@/lib/campaign-copy";

// JSX collapses line breaks and indentation, and the pages mix straight quotes,
// typographic quotes and HTML entities, so compare text the way it renders.
const normalize = (text: string) =>
  text
    .replace(/&apos;|&rsquo;|[‘’]/g, "'")
    .replace(/&quot;|[“”]/g, '"')
    .replace(/\s+/g, " ");

const sources = (path: string): string[] => statSync(path).isDirectory()
  ? readdirSync(path).flatMap(name => sources(join(path, name)))
  : /\.(tsx?|mdx?)$/.test(path) ? [path] : [];

const FILES = ["src/app/(marketing)", "src/app/(marketing-preview)", "src/components/signup-form.tsx"]
  .flatMap(path => sources(join(process.cwd(), path)))
  .map(file => relative(process.cwd(), file));

describe("MKT-03 launch and offer sentences exist once", () => {
  for (const file of FILES) {
    it(`${file} reads campaign-copy instead of repeating its sentences`, () => {
      const source = normalize(readFileSync(join(process.cwd(), file), "utf8"));
      const repeated = Object.entries(copy)
        .filter(([, value]) => typeof value === "string" && source.includes(normalize(value)))
        .map(([name]) => name);
      expect(repeated).toEqual([]);
    });
  }
});
