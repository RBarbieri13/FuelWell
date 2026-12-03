import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { SERVER_SAVED_PROFILE_COLUMNS } from "@/lib/profile-preferences";

// tests/database/app-queries.sql executes each query against the migrated schema.
// This keeps it complete: a table or RPC named under src/ must appear there, and so must
// every column the application selects, writes, filters or orders on, in a statement for the
// same table, every upsert conflict target, and each RPC call's exact set of argument names.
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

type ColumnUse = { where: string; table: string; verb: "select" | "write" | "filter"; column: string };
type Unresolved = { where: string; verb: string };
type RpcCall = { where: string; rpc: string; args: string[] };
type ConflictUse = { where: string; table: string; columns: string[] };

// PostgREST filters whose first argument is a column. `filter` and `not` take (column, operator,
// value); `or` takes a filter string; `match` takes an object whose keys are columns.
const COLUMN_FILTERS = ["eq", "neq", "gt", "gte", "lt", "lte", "like", "ilike", "in", "is", "contains", "containedBy",
  "overlaps", "textSearch", "isDistinct", "likeAllOf", "likeAnyOf", "ilikeAllOf", "ilikeAnyOf", "rangeGt", "rangeGte",
  "rangeLt", "rangeLte", "rangeAdjacent", "order", "filter", "not"];
// A call whose receiver never reaches a `.from()` is reported as unresolved when its first
// argument is a literal column, filter string or match object. Not reported, because strings
// and DOM nodes use the same names with a literal: contains("x") and match("x"). Also not read:
// a non-literal column on an untraced receiver, and filters chained after .rpc().
const SHARED_NAMES = new Set(["contains", "match"]);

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

  // A parameter stands for what one particular caller passed, so a table and a column that are
  // both parameters stay paired per call site instead of crossing every caller's values.
  type Env = Map<FunctionNode, ts.CallExpression>;
  function bound(name: ts.Identifier, env: Env): Array<{ expr: ts.Expression; env: Env }> | null {
    const declared = declarationOf(name.text, name);
    if (!declared) return null;
    if ("initializer" in declared) return [{ expr: declared.initializer, env }];
    const fnName = functionName(declared.fn);
    const known = env.get(declared.fn);
    const callers = known ? [known] : fnName ? calls.filter((call) => calledName(call) === fnName) : [];
    if (callers.length === 0) return null;
    const out: Array<{ expr: ts.Expression; env: Env }> = [];
    for (const call of callers) {
      const given = call.arguments[declared.index];
      const expr = given && !(ts.isIdentifier(unwrap(given)) && unwrap(given).getText() === "undefined") ? given : declared.fallback;
      if (!expr) return null;
      out.push({ expr, env: known ? env : new Map(env).set(declared.fn, call) });
    }
    return out;
  }

  function texts(node: ts.Expression, env: Env, depth = 0): Array<{ value: string; env: Env }> | null {
    if (depth > 8) return null;
    node = unwrap(node);
    if (!ts.isIdentifier(node)) {
      const value = text(node);
      return value === null ? null : [{ value, env }];
    }
    const out: Array<{ value: string; env: Env }> = [];
    for (const value of bound(node, env) ?? [null]) {
      const found = value && texts(value.expr, value.env, depth + 1);
      if (!found) return null;
      out.push(...found);
    }
    return out;
  }

  /** The `.from(...)` calls a query builder can start at; [] for an rpc or storage chain, null if unknown. */
  function origins(node: ts.Expression, env: Env, depth = 0): Array<{ from: ts.CallExpression; env: Env }> | null {
    if (depth > 8) return null;
    for (node = unwrap(node); ;) {
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
        const receiver = unwrap(node.expression.expression);
        if (node.expression.name.text === "rpc") return [];
        if (node.expression.name.text === "from") {
          if (ts.isPropertyAccessExpression(receiver) && receiver.name.text === "storage") return [];
          // Array.from, Buffer.from and the like.
          if (ts.isIdentifier(receiver) && /^[A-Z]/.test(receiver.text)) return null;
          return [{ from: node, env }];
        }
        node = receiver;
      } else if (ts.isPropertyAccessExpression(node)) node = unwrap(node.expression);
      else if (ts.isIdentifier(node)) {
        const out: Array<{ from: ts.CallExpression; env: Env }> = [];
        for (const value of bound(node, env) ?? [null]) {
          const found = value && origins(value.expr, value.env, depth + 1);
          if (!found) return null;
          out.push(...found);
        }
        return out;
      } else return null;
    }
  }

  const whereOf = (node: ts.Node) => {
    const source = node.getSourceFile();
    const file = relative(resolve("."), source.fileName).split("\\").join("/");
    return `${file}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
  };
  const isTable = (value: string) => /^[a-z_0-9]+$/.test(value);

  /** Columns named by a PostgREST or() string, including nested and()/or() groups. */
  function orColumns(filter: string): string[] {
    const columns: string[] = [];
    let depth = 0;
    let start = 0;
    for (let index = 0; index <= filter.length; index += 1) {
      const char = filter[index];
      if (char === "(") depth += 1;
      if (char === ")") depth -= 1;
      if ((char === "," && depth === 0) || index === filter.length) {
        const part = filter.slice(start, index).trim();
        const group = /^(?:not\.)?(?:and|or)\(([\s\S]*)\)$/.exec(part);
        if (group) columns.push(...orColumns(group[1]));
        else if (part) columns.push(part.split(".")[0]);
        start = index + 1;
      }
    }
    return columns;
  }

  const filterUses: ColumnUse[] = [];
  const conflicts: ConflictUse[] = [];
  const rpcCalls: RpcCall[] = [];
  const addFilter = (where: string, table: string, column: string) => {
    let name = column.replace(/(->|::).*$/, "").trim();
    // "meal_items.meal_id" filters an embedded relation.
    const dotted = /^([a-z_0-9]+)\.([a-z_0-9]+)$/.exec(name);
    if (dotted) [, table, name] = dotted;
    filterUses.push({ where, table, verb: "filter", column: name });
  };

  for (const call of calls) {
    if (!ts.isPropertyAccessExpression(call.expression)) continue;
    const method = call.expression.name.text;
    const where = whereOf(call.expression.name);
    const first = call.arguments[0];

    if (method === "rpc") {
      const name = first ? text(first) : null;
      const args = call.arguments[1] ? keys(call.arguments[1]) : [];
      if (name === null || args === null) unresolved.push({ where, verb: "rpc" });
      else rpcCalls.push({ where, rpc: name, args: [...new Set(args)].sort() });
      continue;
    }

    if (method === "upsert" && call.arguments[1]) {
      const options = unwrap(call.arguments[1]);
      const option = ts.isObjectLiteralExpression(options) ? options.properties.find((property) =>
        ts.isPropertyAssignment(property) && ts.isIdentifier(property.name) && property.name.text === "onConflict") : undefined;
      if (!ts.isObjectLiteralExpression(options)) { unresolved.push({ where, verb: "upsert options" }); continue; }
      if (!option || !ts.isPropertyAssignment(option)) continue;
      const tables = origins(call.expression.expression, new Map());
      if (!tables || tables.length === 0) { unresolved.push({ where, verb: "onConflict" }); continue; }
      for (const { from, env } of tables) {
        for (const table of texts(from.arguments[0], env) ?? [null]) {
          const target = table && texts(option.initializer, table.env);
          if (!table || !target) { unresolved.push({ where, verb: "onConflict" }); continue; }
          for (const { value } of target) {
            conflicts.push({ where, table: table.value, columns: value.split(",").map((column) => column.trim()).sort() });
          }
        }
      }
      continue;
    }

    const columnFirst = COLUMN_FILTERS.includes(method);
    if (!columnFirst && method !== "match" && method !== "or") continue;
    if ((method === "filter" || method === "not") && call.arguments.length !== 3) continue;
    if (!first) continue;
    const tables = origins(call.expression.expression, new Map());
    if (tables === null) {
      const literal = ts.isStringLiteral(unwrap(first)) || ts.isNoSubstitutionTemplateLiteral(unwrap(first));
      if ((literal && !SHARED_NAMES.has(method)) || (method === "match" && ts.isObjectLiteralExpression(unwrap(first)))) {
        unresolved.push({ where, verb: `${method}() with no .from() behind it` });
      }
      continue;
    }
    for (const { from, env } of tables) {
      const resolvedTables = from.arguments[0] ? texts(from.arguments[0], env) : null;
      if (resolvedTables === null) { unresolved.push({ where, verb: method }); continue; }
      for (const { value: fromTable, env: tableEnv } of resolvedTables) {
        if (!isTable(fromTable)) { unresolved.push({ where, verb: method }); continue; }
        let table = fromTable;
        if (method === "order" && call.arguments[1]) {
          const options = unwrap(call.arguments[1]);
          const referenced = ts.isObjectLiteralExpression(options) ? options.properties.find((property) =>
            ts.isPropertyAssignment(property) && ts.isIdentifier(property.name)
            && ["referencedTable", "foreignTable"].includes(property.name.text)) : undefined;
          if (referenced && ts.isPropertyAssignment(referenced)) {
            const name = text(referenced.initializer);
            if (name === null) { unresolved.push({ where, verb: method }); continue; }
            table = name;
          }
        }
        if (method === "match") {
          const columns = keys(first);
          if (columns === null) unresolved.push({ where, verb: method });
          else for (const column of columns) addFilter(where, table, column);
          continue;
        }
        const values = texts(first, tableEnv);
        if (values === null) { unresolved.push({ where, verb: method }); continue; }
        for (const { value } of values) {
          for (const column of method === "or" ? orColumns(value) : [value]) addFilter(where, table, column);
        }
      }
    }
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
  return { uses: [...uses, ...filterUses], unresolved, tableCalls, rpcCalls, conflicts };
}

const SQL_WORDS = new Set(["select", "from", "where", "and", "or", "not", "null", "is", "in", "as", "on", "order", "by",
  "desc", "asc", "limit", "insert", "into", "values", "update", "set", "delete", "returning", "conflict", "do", "nothing",
  "left", "join", "interval", "true", "false", "current_date", "public", "array"]);

/** Top-level comma-separated parts of `list`, ignoring commas inside parentheses. */
function topLevel(list: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index <= list.length; index += 1) {
    if (list[index] === "(") depth += 1;
    if (list[index] === ")") depth -= 1;
    if ((list[index] === "," && depth === 0) || index === list.length) {
      parts.push(list.slice(start, index).trim());
      start = index + 1;
    }
  }
  return parts;
}

/** Index of the parenthesis that closes the one at `open`. */
function closing(sql: string, open: number): number {
  let depth = 0;
  for (let index = open; index < sql.length; index += 1) {
    if (sql[index] === "(") depth += 1;
    if (sql[index] === ")" && --depth === 0) return index;
  }
  return sql.length;
}

/**
 * Columns a statement names, per table. A qualified name counts for the table its alias stands
 * for; a bare name counts only when its scope reads a single table; a subselect is its own scope.
 */
function statementColumns(sql: string, add: (table: string, column: string) => void) {
  let outer = "";
  for (let index = 0; index < sql.length; index += 1) {
    if (sql[index] === "(" && /^\(\s*select\b/.test(sql.slice(index))) {
      const end = closing(sql, index);
      statementColumns(sql.slice(index + 1, end), add);
      outer += "()";
      index = end;
    } else outer += sql[index];
  }
  const aliases = new Map<string, string>();
  const tables = new Set<string>();
  for (const match of outer.matchAll(/(\binto\s+)?\bpublic\.([a-z_0-9]+)(\s*\()?(?:\s+(?:as\s+)?([a-z_][a-z_0-9]*))?/g)) {
    const [, into, table, call, alias] = match;
    if (call && !into) continue;
    tables.add(table);
    aliases.set(table, table);
    if (alias && !SQL_WORDS.has(alias)) aliases.set(alias, table);
    if (into) aliases.set("excluded", table);
  }
  const bare = outer.replace(/\bpublic\.[a-z_0-9]+/g, " ").replace(/\b([a-z_][a-z_0-9]*)\.([a-z_][a-z_0-9]*)\b/g, (_, alias, column) => {
    const table = aliases.get(alias);
    if (table) add(table, column);
    return " ";
  });
  if (tables.size !== 1) return;
  const [table] = tables;
  for (const match of bare.matchAll(/(?<![a-z_0-9:.])([a-z_][a-z_0-9]*)(?!\s*\()(?![a-z_0-9])/g)) {
    if (!SQL_WORDS.has(match[1]) && !aliases.has(match[1])) add(table, match[1]);
  }
}

/**
 * Per table, the columns fixture statements name as columns of that table and the ones they
 * write; the conflict targets of their upserts; and the named arguments of each function call.
 */
function coverageFromFixture(fixture: string) {
  const named = new Map<string, Set<string>>();
  const written = new Map<string, Set<string>>();
  const conflictTargets = new Map<string, Set<string>>();
  const rpcArguments = new Map<string, Set<string>>();
  const add = (map: Map<string, Set<string>>, table: string, words: Iterable<string>) => {
    const set = map.get(table) ?? new Set<string>();
    for (const word of words) set.add(word);
    map.set(table, set);
  };
  const words = (sql: string) => sql.match(/[a-z_][a-z_0-9]*/g) ?? [];
  for (const [, quoted] of fixture.matchAll(/\$q\$([\s\S]*?)\$q\$/g)) {
    // Words inside string literals are values, not column names.
    const sql = quoted.replace(/'(?:[^']|'')*'/g, "''");
    statementColumns(sql, (table, column) => add(named, table, [column]));
    const target = /^insert into public\.([a-z_0-9]+)[\s\S]* on conflict \(([^)]*)\)/.exec(sql);
    if (target) add(conflictTargets, target[1], [target[2].split(",").map((column) => column.trim()).sort().join(",")]);
    for (const call of sql.matchAll(/(?<!into\s+)\bpublic\.([a-z_0-9]+)\s*\(/g)) {
      const open = call.index + call[0].length - 1;
      const parts = topLevel(sql.slice(open + 1, closing(sql, open))).filter(Boolean);
      const names = parts.map((part) => /^([a-z_][a-z_0-9]*)\s*=>/.exec(part)?.[1]);
      // A positional call does not prove the names PostgREST sends.
      if (names.every((name) => name !== undefined)) add(rpcArguments, call[1], [[...new Set(names)].sort().join(",")]);
    }
    const insert = /^insert into public\.([a-z_0-9]+)\s*\(([^)]*)\)/.exec(sql);
    if (insert) add(written, insert[1], words(insert[2]));
    const update = /^update public\.([a-z_0-9]+) set ([\s\S]*?)(?: where | returning |$)/.exec(sql);
    if (update) add(written, update[1], [...update[2].matchAll(/([a-z_][a-z_0-9]*)\s*=/g)].map((match) => match[1]));
    const conflict = /^insert into public\.([a-z_0-9]+)[\s\S]* do update set ([\s\S]*?)(?: where | returning |$)/.exec(sql);
    if (conflict) add(written, conflict[1], [...conflict[2].matchAll(/([a-z_][a-z_0-9]*)\s*=/g)].map((match) => match[1]));
  }
  return { named, written, conflictTargets, rpcArguments };
}

describe("application query coverage in the database fixture", () => {
  const fixture = readFileSync(resolve("tests/database/app-queries.sql"), "utf8");
  const covered = new Set(
    [...fixture.matchAll(/^\s*\('([a-z_0-9:]+)','(?:authenticated|anon|service_role)'/gm)].map((match) => match[1]),
  );
  const { tables, rpcs } = referencedNames();
  const { uses, unresolved, tableCalls, rpcCalls, conflicts } = coverageFromSource();
  const { named, written, conflictTargets, rpcArguments } = coverageFromFixture(fixture);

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

  it("filters, matches and orders only on columns a fixture statement names on the same table", () => {
    const filters = uses.filter((use) => use.verb === "filter");
    expect(filters.length).toBeGreaterThanOrEqual(113);
    const missing = filters.filter((use) => !named.get(use.table)?.has(use.column))
      .map((use) => `${use.table}.${use.column} (${use.where})`);
    expect(missing).toEqual([]);
  });

  it("upserts on a conflict target that a fixture upsert on the same table uses", () => {
    expect(conflicts.flatMap((use) => use.columns).length).toBeGreaterThanOrEqual(10);
    const missing = conflicts.filter((use) => !conflictTargets.get(use.table)?.has(use.columns.join(",")))
      .map((use) => `${use.table} on conflict (${use.columns.join(", ")}) (${use.where})`);
    expect(missing).toEqual([]);
  });

  it("calls every RPC with exactly the named arguments the application passes", () => {
    expect(rpcCalls.length).toBeGreaterThanOrEqual(17);
    const missing = rpcCalls.filter((call) => !rpcArguments.get(call.rpc)?.has(call.args.join(",")))
      .map((call) => `rpc:${call.rpc}(${call.args.join(", ")}) (${call.where}); fixture calls it with `
        + `${[...rpcArguments.get(call.rpc) ?? []].map((args) => `(${args})`).join(" or ") || "no named arguments"}`);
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
