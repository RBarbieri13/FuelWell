export type TokenDefinition = { name: string; value: string; scope: string; file: string };
export type ThemeSource = { file: string; text: string };

const THEME_NAMESPACES: Record<string, string[]> = {
  color: [""],
  font: ["font-"],
  shadow: ["shadow-"],
  radius: ["rounded-"],
  text: ["text-"],
  animate: ["animate-"],
  ease: ["ease-"],
  spacing: [""],
  breakpoint: [""],
  container: [""],
  blur: ["blur-", "backdrop-blur-"],
  tracking: ["tracking-"],
  leading: ["leading-"],
  "inset-shadow": ["inset-shadow-"],
  "drop-shadow": ["drop-shadow-"],
};

function stripComments(css: string) {
  return css.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, " "));
}

/**
 * Reads every `--custom-property: value;` with the chain of selectors and
 * at-rules around it, so the same name in `:root` and `.dark` is two scopes and
 * the same name twice under one scope is a candidate contradiction.
 */
export function parseTokenDefinitions({ file, text }: ThemeSource): TokenDefinition[] {
  const css = stripComments(text);
  const definitions: TokenDefinition[] = [];
  const stack: string[] = [];
  let buffer = "";
  for (const character of css) {
    if (character === "{") {
      stack.push(buffer.trim().replace(/\s+/g, " "));
      buffer = "";
    } else if (character === "}") {
      pushDeclaration(buffer);
      stack.pop();
      buffer = "";
    } else if (character === ";") {
      pushDeclaration(buffer);
      buffer = "";
    } else {
      buffer += character;
    }
  }
  function pushDeclaration(declaration: string) {
    const match = declaration.trim().match(/^(--[\w-]+)\s*:\s*([\s\S]+)$/);
    if (!match || stack.length === 0) return;
    definitions.push({
      name: match[1],
      value: match[2].trim().replace(/\s+/g, " "),
      scope: stack.join(" > "),
      file,
    });
  }
  return definitions;
}

/**
 * Same name, same file and scope, more than one distinct value: the later one
 * wins silently. `@utility` blocks are skipped on purpose: Tailwind resolves a
 * functional utility's repeated declarations by the type of the value it is
 * given (`--value(integer)` against `--value([length])`), so they are branches.
 */
export function findContradictions(definitions: TokenDefinition[]) {
  const byKey = new Map<string, TokenDefinition[]>();
  for (const definition of definitions) {
    if (definition.scope.split(" > ").some((part) => part.startsWith("@utility "))) continue;
    const key = `${definition.file}\u0000${definition.scope}\u0000${definition.name}`;
    byKey.set(key, [...(byKey.get(key) ?? []), definition]);
  }
  return [...byKey.values()]
    .filter((group) => new Set(group.map((definition) => definition.value)).size > 1)
    .map((group) => ({
      name: group[0].name,
      scope: group[0].scope,
      file: group[0].file,
      values: group.map((definition) => definition.value),
    }));
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isReferenced(definition: TokenDefinition, sources: ThemeSource[]) {
  const name = escapeRegExp(definition.name);
  // A direct use is var(--x), a quoted string or any mention that is not the
  // definition itself (`--x:`).
  const direct = new RegExp(`(?<![\\w-])${name}(?![\\w-])(?!\\s*:)`);
  const namespace = definition.scope.startsWith("@theme")
    ? Object.keys(THEME_NAMESPACES).find((entry) => definition.name.startsWith(`--${entry}-`))
    : undefined;
  const utility = namespace
    ? new RegExp(
        `(?<![\\w])(?:${THEME_NAMESPACES[namespace].map(escapeRegExp).join("|")}|[a-z-]+-)${escapeRegExp(
          definition.name.slice(namespace.length + 3)
        )}(?![\\w-])`
      )
    : null;
  return sources.some(({ text }) => {
    const stripped = stripComments(text);
    // Drop definition names first, or `--color-x:` would match its own utility.
    const withoutDefinitions = stripped.replace(/--[\w-]+(?=\s*:)/g, " ");
    return direct.test(stripped) || (utility?.test(withoutDefinitions) ?? false);
  });
}

/**
 * Tokens defined in a theme file that nothing else mentions. Tailwind theme
 * tokens count as used through their utility class (bg-primary-50 for
 * --color-primary-50). A token read only by the Swift generators or other
 * non-source files will show up here, so deleting one needs a grep first.
 */
export function findUnusedTokens(definitions: TokenDefinition[], sources: ThemeSource[]) {
  const seen = new Set<string>();
  const unused: TokenDefinition[] = [];
  for (const definition of definitions) {
    const key = `${definition.file}\u0000${definition.name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (!isReferenced(definition, sources)) unused.push(definition);
  }
  return unused;
}
