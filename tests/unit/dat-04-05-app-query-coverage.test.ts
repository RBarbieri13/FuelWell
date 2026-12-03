import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { SERVER_SAVED_PROFILE_COLUMNS } from "@/lib/profile-preferences";

// tests/database/app-queries.sql executes each query against the migrated schema.
// This keeps it complete: a table or RPC named under src/ must appear there, and so must
// every column the application selects or writes, in a statement for the same table.
function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

function referencedNames() {
  const tables = new Set<string>();
  const rpcs = new Set<string>();
  for (const file of sourceFiles(resolve("src"))) {
    const text = readFileSync(file, "utf8");
    for (const match of text.matchAll(/(?<!storage)\.from\(\s*["'`]([a-z_0-9]+)["'`]\s*\)/g)) tables.add(match[1]);
    for (const match of text.matchAll(/childRows\(\s*\w+,\s*["']([a-z_0-9]+)["']/g)) tables.add(match[1]);
    for (const match of text.matchAll(/\.rpc\(\s*["'`]([a-z_0-9]+)["'`]/g)) rpcs.add(match[1]);
    for (const match of text.matchAll(/(?:REQUIRED|SERVER)_TABLES = \[([^\]]*)\]/g)) {
      for (const name of match[1].matchAll(/"([a-z_0-9]+)"/g)) tables.add(name[1]);
    }
  }
  return { tables: [...tables].sort(), rpcs: [...rpcs].sort() };
}

type ColumnUse = { where: string; table: string; verb: "select" | "write"; column: string };
type Unresolved = { where: string; verb: string };

// A query whose columns cannot be read from the source fails the test unless it is listed
// here with the name of a value in the same function whose keys are the columns.
const INDIRECT_SELECTS: Record<string, { table: string; keysOf: string }> = {
  // Reads back exactly the columns it was asked to verify, which default to the written ones.
  "src/lib/profile-preferences.ts select": { table: "profiles", keysOf: "verify" },
};

function parseSources() {
  return sourceFiles(resolve("src")).map((path) =>
    ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true,
      path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS));
}

function unwrap(node: ts.Expression): ts.Expression {
  while (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isNonNullExpression(node)
    || ts.isSatisfiesExpression(node) || ts.isAwaitExpression(node)) node = node.expression;
  return node;
}

type FunctionNode = ts.FunctionDeclaration | ts.FunctionExpression | ts.ArrowFunction | ts.MethodDeclaration;
const isFunctionNode = (node: ts.Node): node is FunctionNode =>
  ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isArrowFunction(node) || ts.isMethodDeclaration(node);

function functionName(fn: FunctionNode): string | undefined {
  if (fn.name && ts.isIdentifier(fn.name)) return fn.name.text;
  return ts.isVariableDeclaration(fn.parent) && ts.isIdentifier(fn.parent.name) ? fn.parent.name.text : undefined;
}

/** The nearest `const name = ...` or parameter called `name`, looking outwards from `from`. */
function declarationOf(name: string, from: ts.Node):
  { initializer: ts.Expression } | { fn: FunctionNode; index: number; fallback?: ts.Expression } | undefined {
  for (let scope: ts.Node | undefined = from.parent; scope; scope = scope.parent) {
    if (isFunctionNode(scope)) {
      const index = scope.parameters.findIndex((p) => ts.isIdentifier(p.name) && p.name.text === name);
      if (index >= 0) return { fn: scope, index, fallback: scope.parameters[index].initializer };
    }
    if (!ts.isBlock(scope) && !ts.isSourceFile(scope)) continue;
    for (const statement of scope.statements) {
      if (!ts.isVariableStatement(statement)) continue;
      for (const declaration of statement.declarationList.declarations) {
        if (ts.isIdentifier(declaration.name) && declaration.name.text === name && declaration.initializer) {
          return { initializer: declaration.initializer };
        }
      }
    }
  }
  return undefined;
}

function coverageFromSource() {
  const sources = parseSources();
  const uses: ColumnUse[] = [];
  const unresolved: Unresolved[] = [];
  const chains = new Set<ts.Node>();
  let tableCalls = 0;

  const calls: ts.CallExpression[] = [];
  const functions = new Map<string, FunctionNode[]>();
  for (const source of sources) {
    const visit = (node: ts.Node) => {
      if (ts.isCallExpression(node)) calls.push(node);
      if (isFunctionNode(node)) {
        const name = functionName(node);
        if (name) functions.set(name, [...(functions.get(name) ?? []), node]);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }

  const calledName = (call: ts.CallExpression) => {
    const callee = unwrap(call.expression);
    return ts.isIdentifier(callee) ? callee.text : ts.isPropertyAccessExpression(callee) ? callee.name.text : undefined;
  };

  /** Every value an identifier can stand for: its initializer, or what each caller passes. */
  function valuesOf(name: string, from: ts.Node): ts.Expression[] | null {
    const declared = declarationOf(name, from);
    if (!declared) return null;
    if ("initializer" in declared) return [declared.initializer];
    const fnName = functionName(declared.fn);
    const callers = fnName ? calls.filter((call) => calledName(call) === fnName) : [];
    if (callers.length === 0) return null;
    const passed: ts.Expression[] = [];
    for (const call of callers) {
      const given = call.arguments[declared.index];
      // An explicit `undefined` takes the parameter's default, as it does when the code runs.
      const argument = given && !(ts.isIdentifier(unwrap(given)) && unwrap(given).getText() === "undefined") ? given : declared.fallback;
      if (!argument) return null;
      passed.push(argument);
    }
    return [...new Set(passed)];
  }

  // depth stops a value that is defined in terms of itself.
  function text(node: ts.Expression, depth = 0): string | null {
    if (depth > 8) return null;
    node = unwrap(node);
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      const left = text(node.left, depth + 1);
      const right = text(node.right, depth + 1);
      return left === null || right === null ? null : left + right;
    }
    if (ts.isIdentifier(node)) {
      const values = valuesOf(node.text, node)?.map((value) => text(value, depth + 1));
      return values && values.length > 0 && values.every((value) => value !== null) ? values.join(",") : null;
    }
    return null;
  }

  function keys(node: ts.Expression, depth = 0): string[] | null {
    if (depth > 8) return null;
    node = unwrap(node);
    const union = (parts: Array<string[] | null>) => (parts.some((part) => part === null) ? null : parts.flat() as string[]);
    if (ts.isObjectLiteralExpression(node)) {
      return union(node.properties.map((property) => {
        if (ts.isSpreadAssignment(property)) return keys(property.expression, depth + 1);
        if (ts.isShorthandPropertyAssignment(property)) return [property.name.text];
        if (ts.isPropertyAssignment(property) && (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name))) {
          return [property.name.text];
        }
        return null;
      }));
    }
    if (ts.isArrayLiteralExpression(node)) return union(node.elements.map((element) => keys(element, depth + 1)));
    if (ts.isConditionalExpression(node)) return union([keys(node.whenTrue, depth + 1), keys(node.whenFalse, depth + 1)]);
    if (ts.isIdentifier(node)) {
      const values = valuesOf(node.text, node);
      return values ? union(values.map((value) => keys(value, depth + 1))) : null;
    }
    if (ts.isCallExpression(node)) {
      const callee = unwrap(node.expression);
      // rows.map((row) => ({ ... })): one written row per element.
      const mapper = ts.isPropertyAccessExpression(callee) && callee.name.text === "map" && node.arguments[0]
        ? unwrap(node.arguments[0]) : undefined;
      const made: FunctionNode[] = mapper && isFunctionNode(mapper) ? [mapper]
        : ts.isIdentifier(callee) ? (functions.get(callee.text) ?? []) : [];
      if (made.length !== 1) return null;
      const body = made[0].body;
      if (!body) return null;
      if (!ts.isBlock(body)) return keys(body, depth + 1);
      const returned: ts.Expression[] = [];
      const visit = (inner: ts.Node) => {
        if (isFunctionNode(inner)) return;
        if (ts.isReturnStatement(inner) && inner.expression) returned.push(inner.expression);
        ts.forEachChild(inner, visit);
      };
      visit(body);
      return returned.length > 0 ? union(returned.map((value) => keys(value, depth + 1))) : null;
    }
    return null;
  }

  /** PostgREST select list: columns of `table`, and of each embedded relation under its own name. */
  function selected(list: string, table: string, where: string) {
    let depth = 0;
    let start = 0;
    const parts: string[] = [];
    for (let index = 0; index <= list.length; index += 1) {
      const char = list[index];
      if (char === "(") depth += 1;
      if (char === ")") depth -= 1;
      if ((char === "," && depth === 0) || index === list.length) {
        parts.push(list.slice(start, index).trim());
        start = index + 1;
      }
    }
    for (const part of parts) {
      if (!part || part === "*") continue;
      const embed = /^([^()]+)\(([\s\S]*)\)$/.exec(part);
      if (embed) {
        selected(embed[2], embed[1].replace(/^[^:]*:/, "").replace(/!.*$/, "").trim(), where);
        continue;
      }
      const column = part.replace(/^[^:]*:(?!:)/, "").replace(/(::|->).*$/, "").trim();
      uses.push({ where, table, verb: "select", column });
    }
  }

  for (const call of calls) {
    const callee = call.expression;
    if (!ts.isPropertyAccessExpression(callee)) continue;
    const verb = callee.name.text;
    if (!["select", "insert", "update", "upsert", "delete"].includes(verb)) continue;
    // Walk back along the chain to the .from(...) that names the table.
    let from: ts.CallExpression | undefined;
    for (let node: ts.Expression = unwrap(callee.expression); ;) {
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
        if (node.expression.name.text === "from") { from = node; break; }
        node = unwrap(node.expression.expression);
      } else if (ts.isPropertyAccessExpression(node)) node = unwrap(node.expression);
      else break;
    }
    if (!from || !ts.isPropertyAccessExpression(from.expression)) continue;
    const receiver = unwrap(from.expression.expression);
    if (ts.isPropertyAccessExpression(receiver) && receiver.name.text === "storage") continue;
    chains.add(from);
    const source = call.getSourceFile();
    const file = relative(resolve("."), source.fileName).split("\\").join("/");
    const where = `${file}:${source.getLineAndCharacterOfPosition(callee.name.getStart()).line + 1}`;
    const argument = call.arguments[0];
    const table = from.arguments[0] ? text(from.arguments[0]) : null;
    if (verb === "delete") continue;
    if (verb === "select") {
      if (!argument) continue;
      const list = text(argument);
      if (list !== null && list.split(",").every((part) => part.trim() === "*" || part.trim() === "")) continue;
      const indirect = INDIRECT_SELECTS[`${file} select`];
      if (list === null && indirect && ts.isIdentifier(unwrap(argument))) {
        const values = valuesOf(indirect.keysOf, argument)?.map((value) => keys(value));
        const columns = values && values.every((value) => value !== null) ? values.flat() as string[] : null;
        if (columns) {
          for (const column of ["id", ...columns]) uses.push({ where, table: indirect.table, verb: "select", column });
          unresolved.push({ where: `${file} select`, verb: "listed" });
          continue;
        }
      }
      if (list === null || table === null) unresolved.push({ where, verb });
      else selected(list, table, where);
      continue;
    }
    const written = argument ? keys(argument) : null;
    if (written === null || table === null) unresolved.push({ where, verb });
    else for (const column of written) uses.push({ where, table, verb: "write", column });
  }

  for (const call of calls) {
    if (!ts.isPropertyAccessExpression(call.expression) || call.expression.name.text !== "from") continue;
    const first = call.arguments[0] && unwrap(call.arguments[0]);
    if (!first || !(ts.isStringLiteral(first) || ts.isNoSubstitutionTemplateLiteral(first))) continue;
    if (!/^[a-z_0-9]+$/.test(first.text)) continue;
    const receiver = unwrap(call.expression.expression);
    if (ts.isPropertyAccessExpression(receiver) && receiver.name.text === "storage") continue;
    tableCalls += 1;
    if (!chains.has(call)) {
      const source = call.getSourceFile();
      unresolved.push({
        where: `${relative(resolve("."), source.fileName)}:${source.getLineAndCharacterOfPosition(call.getStart()).line + 1}`,
        verb: "from() with no select, insert, update, upsert or delete in the same expression",
      });
    }
  }
  return { uses, unresolved, tableCalls };
}

/** Columns each fixture statement reads or names, and the ones it writes, per table. */
function coverageFromFixture(fixture: string) {
  const named = new Map<string, Set<string>>();
  const written = new Map<string, Set<string>>();
  const add = (map: Map<string, Set<string>>, table: string, words: Iterable<string>) => {
    const set = map.get(table) ?? new Set<string>();
    for (const word of words) set.add(word);
    map.set(table, set);
  };
  const words = (sql: string) => sql.match(/[a-z_][a-z_0-9]*/g) ?? [];
  for (const [, sql] of fixture.matchAll(/\$q\$([\s\S]*?)\$q\$/g)) {
    for (const [, table] of sql.matchAll(/\bpublic\.([a-z_0-9]+)/g)) add(named, table, words(sql));
    const insert = /^insert into public\.([a-z_0-9]+)\s*\(([^)]*)\)/.exec(sql);
    if (insert) add(written, insert[1], words(insert[2]));
    const update = /^update public\.([a-z_0-9]+) set ([\s\S]*?)(?: where | returning |$)/.exec(sql);
    if (update) add(written, update[1], [...update[2].matchAll(/([a-z_][a-z_0-9]*)\s*=/g)].map((match) => match[1]));
    const conflict = /^insert into public\.([a-z_0-9]+)[\s\S]* do update set ([\s\S]*?)(?: where | returning |$)/.exec(sql);
    if (conflict) add(written, conflict[1], [...conflict[2].matchAll(/([a-z_][a-z_0-9]*)\s*=/g)].map((match) => match[1]));
  }
  return { named, written };
}

describe("application query coverage in the database fixture", () => {
  const fixture = readFileSync(resolve("tests/database/app-queries.sql"), "utf8");
  const covered = new Set(
    [...fixture.matchAll(/^\s*\('([a-z_0-9:]+)','(?:authenticated|anon|service_role)'/gm)].map((match) => match[1]),
  );
  const { tables, rpcs } = referencedNames();
  const { uses, unresolved, tableCalls } = coverageFromSource();
  const { named, written } = coverageFromFixture(fixture);

  it("finds the application's tables and RPCs", () => {
    expect(tables.length).toBeGreaterThan(30);
    expect(rpcs.length).toBeGreaterThan(10);
  });

  it("executes a query against every table the application uses", () => {
    expect(tables.filter((table) => !covered.has(table))).toEqual([]);
  });

  it("calls every RPC the application uses", () => {
    expect(rpcs.filter((rpc) => !covered.has(`rpc:${rpc}`))).toEqual([]);
  });

  it("reads the columns of every select and write in the application", () => {
    // Anything the reader above cannot follow is a query whose columns go unchecked.
    expect(unresolved).toEqual(Object.keys(INDIRECT_SELECTS).map((where) => ({ where, verb: "listed" })));
    expect(tableCalls).toBeGreaterThan(60);
    expect(uses.filter((use) => use.verb === "select").length).toBeGreaterThan(150);
    expect(uses.filter((use) => use.verb === "write").length).toBeGreaterThan(60);
  });

  it("selects every column the application selects, from the same table", () => {
    const missing = uses.filter((use) => use.verb === "select" && !named.get(use.table)?.has(use.column))
      .map((use) => `${use.table}.${use.column} (${use.where})`);
    expect(missing).toEqual([]);
  });

  // updateProfileAndVerify is handed these columns by its callers, takes them out of the
  // browser's update and sends them to the server, which saves them with the service key.
  const serverSaved = (use: ColumnUse) => use.where.startsWith("src/lib/profile-preferences.ts:")
    && use.table === "profiles" && (SERVER_SAVED_PROFILE_COLUMNS as readonly string[]).includes(use.column);

  it("writes every column the application writes, to the same table", () => {
    const missing = uses.filter((use) => use.verb === "write" && !serverSaved(use) && !written.get(use.table)?.has(use.column))
      .map((use) => `${use.table}.${use.column} (${use.where})`);
    expect(missing).toEqual([]);
  });

  it("saves the server-only profile columns through the service key's functions, never with a table write", () => {
    // Callers still hand over all five, so the exemption above is used and is not wider than its use.
    expect([...new Set(uses.filter(serverSaved).map((use) => use.column))].sort()).toEqual([...SERVER_SAVED_PROFILE_COLUMNS].sort());
    // No statement of the fixture writes them to the table: the member's role would be refused.
    expect(SERVER_SAVED_PROFILE_COLUMNS.filter((column) => written.get("profiles")?.has(column))).toEqual([]);
    const roleOf = (label: string) =>
      [...fixture.matchAll(/^\s*\('([a-z_0-9:]+)','(authenticated|anon|service_role)'/gm)].filter((match) => match[1] === label).map((match) => match[2]);
    for (const rpc of ["goal_target_state", "save_goal_with_history", "save_profile_targets_with_history"]) {
      expect(rpcs).toContain(rpc);
      expect(roleOf(`rpc:${rpc}`)).toEqual(["service_role"]);
    }
  });
});
