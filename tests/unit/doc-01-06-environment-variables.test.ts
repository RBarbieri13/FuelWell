import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

const SKIPPED_DIRS = new Set(["node_modules", ".next", "dist", "build", "test-results", "playwright-report"]);
const SCANNED_ROOTS = ["src", "scripts", "tools", "tests"];

// Names that shell scripts read but no FuelWell owner sets, so they do not
// belong in docs/ENVIRONMENT.md.
const SHELL_IGNORED = new Map([
  ["PATH", "operating system search path"],
  ["HOME", "operating system; documented already where tools use it"],
  ["PWD", "shell working directory"],
  ["TMPDIR", "operating system temporary directory"],
  ["BASH_SOURCE", "bash builtin array, not an environment variable"],
  ["CI", "set by GitHub Actions; documented already"],
  ["PGHOST", "Postgres client setting for the throwaway local test cluster"],
  ["PGPORT", "Postgres client setting for the throwaway local test cluster"],
  ["PGUSER", "Postgres client setting for the throwaway local test cluster"],
  ["PGDATABASE", "Postgres client setting for the throwaway local test cluster"],
  ["PGPASSWORD", "Postgres client setting for the throwaway local test cluster"],
  ["NF", "awk built-in field count inside an embedded awk program, not a shell variable"],
]);
// Standard process settings that a test pins for itself; no owner configures them.
const JS_IGNORED = new Map([["TZ", "process time zone, set by a test to fix the zone it asserts on"]]);
const isShellIgnored = (name: string) => SHELL_IGNORED.has(name) || name.startsWith("GITHUB_");

function filesUnder(dir: string, pattern: RegExp): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (SKIPPED_DIRS.has(entry.name)) return [];
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return filesUnder(path, pattern);
    return pattern.test(entry.name) ? [path] : [];
  });
}

// In a file that touches process.env, an `env` identifier, or any name a
// declaration or default parameter binds to process.env, is read as the
// environment: callers inject it so tests can pass their own.
function envObjects(text: string): string {
  const objects = [
    String.raw`\bprocess\.env!?`,
    String.raw`\(\s*process\.env!?\s+(?:as|satisfies)\s+[^()]*\)`,
    String.raw`\(\s*<[^()]*>\s*process\.env\s*\)`,
  ];
  if (!/\bprocess\.env\b/.test(text)) return objects.join("|");
  const aliases = new Set(["env"]);
  for (const m of text.matchAll(/([A-Za-z_$][\w$]*)\s*(?::[^=;{}()]+?)?=\s*(?:[\w$.?]+\s*(?:\?\?|\|\|)\s*)?process\.env\b(?!\s*(?:\?\.|\.|\[))/g)) aliases.add(m[1]);
  return [...objects, ...[...aliases].map((alias) => String.raw`(?<![\w$.])${alias}!?`)].join("|");
}

function jsEnvReads(text: string): string[] {
  const object = envObjects(text);
  const names = [
    ...[...text.matchAll(new RegExp(String.raw`(?:${object})\s*\??\.\s*([A-Z][A-Z0-9_]*)`, "g"))].map((m) => m[1]),
    ...[...text.matchAll(new RegExp(String.raw`(?:${object})\s*(?:\?\.)?\[\s*(["'\`])([A-Z][A-Z0-9_]*)\1\s*\]`, "g"))].map((m) => m[2]),
  ];
  for (const match of text.matchAll(/\{([^{}]*)\}\s*=\s*process\.env\b/g)) {
    for (const part of match[1].split(",")) {
      const name = part.trim().split(/[\s:=]/)[0];
      if (/^[A-Z][A-Z0-9_]*$/.test(name)) names.push(name);
    }
  }
  return names;
}

// A shell name counts as an environment read when it has a parameter-expansion
// default or check (${NAME:-x}, ${NAME:?}), or when the script reads it without
// ever assigning it. Uppercase script-local variables are assigned first, so
// they are not mistaken for environment input.
function shellEnvReads(text: string): string[] {
  const assigned = new Set<string>();
  for (const m of text.matchAll(/(?:^|[\s;(])(?:export\s+|local\s+|readonly\s+|declare\s+(?:-\w+\s+)*)?([A-Za-z_]\w*)\+?=/gm)) assigned.add(m[1]);
  for (const m of text.matchAll(/\b(?:read\s+(?:-\w+\s+)*|for\s+)([A-Za-z_]\w*)/g)) assigned.add(m[1]);
  const reads = new Set<string>();
  for (const m of text.matchAll(/\$\{([A-Z][A-Z0-9_]*):?[-?=+]/g)) reads.add(m[1]);
  for (const m of text.matchAll(/\$\{?([A-Z][A-Z0-9_]*)\b/g)) if (!assigned.has(m[1])) reads.add(m[1]);
  return [...reads].filter((name) => !isShellIgnored(name));
}

// Python reads, in *.py files and in Python embedded in shell scripts.
function pythonEnvReads(text: string): string[] {
  return [
    ...text.matchAll(/\bos\.environ\s*\[\s*(["'])([A-Z][A-Z0-9_]*)\1\s*\]/g),
    ...text.matchAll(/\bos\.(?:environ\.get|getenv)\(\s*(["'])([A-Z][A-Z0-9_]*)\1/g),
  ].map((m) => m[2]);
}

it("documents every environment name read by the app, scripts, tools, tests, root config and shell scripts", () => {
  const reference = readFileSync("docs/ENVIRONMENT.md", "utf8");
  const documented = (name: string) => reference.includes("`" + name + "`");
  const missing = new Map<string, string>();
  const jsFiles = [
    ...SCANNED_ROOTS.flatMap((root) => filesUnder(root, /\.[cm]?[tj]sx?$/)),
    ...readdirSync(".").filter((name) => /\.config\.[cm]?[tj]s$/.test(name)),
  ];
  for (const file of jsFiles) {
    // This file's own fixture strings below are not real reads.
    if (file === join("tests", "unit", "doc-01-06-environment-variables.test.ts")) continue;
    for (const name of jsEnvReads(readFileSync(file, "utf8"))) if (!documented(name) && !JS_IGNORED.has(name)) missing.set(name, file);
  }
  // Release tooling reads these by name through process.env[name]; the names
  // live in the data files' *Ref fields.
  for (const file of ["scripts", "tools"].flatMap((root) => filesUnder(root, /\.json$/))) {
    for (const match of readFileSync(file, "utf8").matchAll(/"\w*Ref"\s*:\s*"([A-Z][A-Z0-9_]*)"/g)) {
      if (!documented(match[1])) missing.set(match[1], file);
    }
  }
  for (const file of SCANNED_ROOTS.flatMap((root) => filesUnder(root, /\.sh$/))) {
    for (const name of shellEnvReads(readFileSync(file, "utf8"))) if (!documented(name)) missing.set(name, file);
  }
  for (const file of SCANNED_ROOTS.flatMap((root) => filesUnder(root, /\.(?:sh|py)$/))) {
    for (const name of pythonEnvReads(readFileSync(file, "utf8"))) if (!documented(name)) missing.set(name, file);
  }
  for (const workflow of readdirSync(".github/workflows").filter((name) => /\.ya?ml$/.test(name))) {
    for (const match of readFileSync(join(".github/workflows", workflow), "utf8").matchAll(/\bvars\.([A-Z][A-Z0-9_]*)/g)) {
      if (!documented(match[1])) missing.set(match[1], workflow);
    }
  }
  expect([...missing].map(([name, file]) => `${name} (${file})`)).toEqual([]);
});

it("recognises bracket, destructured and shell reads", () => {
  expect(jsEnvReads('const a = process.env["FW_A"]; const b = process.env[\'FW_B\'];')).toEqual(["FW_A", "FW_B"]);
  expect(jsEnvReads("const { FW_C, FW_D: d, FW_E = 'x' } = process.env;")).toEqual(["FW_C", "FW_D", "FW_E"]);
  expect(jsEnvReads('const env = process.env; env.FW_ALIAS; process.env?.FW_OPTCHAIN; (process.env as Record<string,string>).FW_CAST;')).toEqual(["FW_ALIAS", "FW_OPTCHAIN", "FW_CAST"]);
  expect(jsEnvReads('function f(env = process.env) { return env?.FW_I ?? env["FW_J"] ?? process.env?.["FW_K"]; }')).toEqual(["FW_I", "FW_J", "FW_K"]);
  expect(jsEnvReads("function f(environment: Env = process.env) { return environment.FW_L; }")).toEqual(["FW_L"]);
  expect(jsEnvReads("process.env!.FW_R; (process.env satisfies Env).FW_S; (<Env>process.env).FW_T; function f(env = process.env) { return env!.FW_U; }")).toEqual(["FW_R", "FW_S", "FW_T", "FW_U"]);
  expect(jsEnvReads("const env = { FW_M: 1 }; env.FW_M;")).toEqual([]);
  expect(pythonEnvReads(`os.environ["FW_N"]; os.environ['FW_O']; os.environ.get("FW_P", "x"); os.getenv('FW_Q')`)).toEqual(["FW_N", "FW_O", "FW_P", "FW_Q"]);
  expect(shellEnvReads('a="${FW_F:-1}"\necho "$FW_G ${FW_H}"\nLOCAL_X=1\necho "$LOCAL_X $PATH $GITHUB_SHA $PGHOST"')).toEqual(["FW_F", "FW_G", "FW_H"]);
});
