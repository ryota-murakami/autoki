import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

/**
 * What Playwright E2E coverage is allowed to count.
 *
 * The percentage is client behavior a browser can run. Playwright never
 * executes the Next.js server, so server code is not a missed test. It is
 * outside the total. The same rule is in `AGENTS.md`. Do not add `v8 ignore`
 * inside `src/` to raise the number, and do not collect `NODE_V8_COVERAGE`
 * during `next build` to pull static generation back in.
 *
 * In the total:
 * - A module whose first statement is `'use client'`.
 * - A module that module reaches with a value import or a dynamic `import()`.
 *   `import type` does not count. The browser bundle is this graph.
 *
 * Out of the total:
 * - Diary articles, `content/blog/**\/*.md` and `*.mdx`. One file is one post.
 *   The frontmatter and the markdown body are per-article data. Tests open
 *   `/blog`, `/en/blog`, `/blog/2026-10-22-hello`, and
 *   `/en/blog/2026-10-22-hello`. They do not open the other posts.
 * - Server Components (`page.tsx`, `layout.tsx`, `not-found.tsx`, and the
 *   other `src/app` modules that are not in the client graph). They render
 *   on the server. A client child they render is counted on its own file.
 * - Route handlers (`src/app/**\/route.ts`). The request ends on the server.
 * - Static generation. Blog loading, markdown, feeds, `llms.txt`, icons,
 *   Open Graph images, the sitemap, robots, and the manifest run at
 *   `next build` or in a server render. The E2E build does not record them.
 * - The database (`src/lib/db`). The server opens the libsql file.
 * - Server analytics (`src/lib/analytics.ts`, `src/lib/analytics-aggregate.ts`).
 *   The browser tracker is `src/lib/analytics-client.ts` and stays in.
 * - The host proxy (`src/proxy.ts`), `src/lib/www-redirect.ts`, and
 *   `src/lib/glued-path.ts`. They run before the page.
 * - `src/lib/indexnow.ts` and `scripts/indexnow.ts`. IndexNow is the manual CLI.
 * - `src/app/fonts.ts`. Next inlines the font module at build.
 * - Next's generated `.js` and `.mjs` route entries, tests, and `*.d.ts`.
 *
 * @param sourcePath - Repo-relative path, or a source-map URL that contains one.
 * @returns Whether the path is diary content.
 */
export function isDiaryContentPath(sourcePath) {
  const value = String(sourcePath).replaceAll("\\", "/");
  return value.includes("/content/blog/") || value.startsWith("content/blog/");
}

/**
 * @typedef {"route-handler" | "database" | "analytics" | "cli" | "font" | "static-generation" | "proxy" | "server-component" | "server-module"} ServerExclusionReason
 */

/**
 * @typedef {{ file: string, reason: ServerExclusionReason }} ServerExclusion
 */

const SOURCE_ROOTS = ["src/app", "src/components", "src/lib"];
const EXTENSIONS = [".tsx", ".ts", ".jsx", ".js"];

/**
 * Repo-relative client files, cached per root.
 *
 * The report and {@link isClientCoverageFile} share one walk. A second call
 * with the same root does not read the sources again.
 *
 * @type {Map<string, { client: Set<string>, excluded: ServerExclusion[] }>}
 */
const scopeCache = new Map();

/**
 * Whether this file is browser code the E2E total may include.
 *
 * {@link clientCoverageScope} decides. Diary paths, tests, and anything the
 * client graph does not reach return false.
 *
 * @param sourcePath - Repo-relative path.
 * @param root - Repository root. Defaults to the current working directory.
 * @returns Whether the file stays in the coverage denominator.
 */
export function isClientCoverageFile(sourcePath, root = process.cwd()) {
  return clientCoverageScope(root).client.has(sourcePath);
}

/**
 * Client files, and the server files left out, with a reason each.
 *
 * The coverage report uses the client set as the denominator. The exclusion
 * list is the one `AGENTS.md` describes.
 *
 * @param root - Repository root.
 * @returns The two sets. `client` includes `'use client'` modules and their value imports.
 */
export function clientCoverageScope(root = process.cwd()) {
  const key = path.resolve(root);
  const cached = scopeCache.get(key);
  if (cached) return cached;

  /** @type {Map<string, { abs: string, source: ts.SourceFile }>} */
  const parsed = new Map();
  for (const relative of listSources(key)) {
    const text = readFileSync(path.join(key, relative), "utf8");
    const source = ts.createSourceFile(
      relative,
      text,
      ts.ScriptTarget.Latest,
      true,
      relative.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );
    parsed.set(relative, { abs: path.join(key, relative), source });
  }

  const client = new Set();
  const queue = [];
  for (const [relative, file] of parsed) {
    if (!hasUseClient(file.source)) continue;
    client.add(relative);
    queue.push(relative);
  }
  while (queue.length > 0) {
    const relative = queue.pop();
    const file = parsed.get(relative);
    if (!file) continue;
    for (const specifier of valueSpecifiers(file.source)) {
      const resolved = resolveSpecifier(file.abs, specifier, key);
      if (!resolved) continue;
      const next = path.relative(key, resolved).replaceAll("\\", "/");
      if (!parsed.has(next) || client.has(next)) continue;
      client.add(next);
      queue.push(next);
    }
  }

  const excluded = [...parsed.keys()]
    .filter((file) => !client.has(file))
    .map((file) => ({ file, reason: exclusionReason(file) }))
    .sort((a, b) => a.reason.localeCompare(b.reason) || a.file.localeCompare(b.file));
  const scope = { client, excluded };
  scopeCache.set(key, scope);
  return scope;
}

/**
 * Why a source file is outside the client total.
 *
 * Only call this for a file {@link clientCoverageScope} did not reach.
 * A file the client imports is not passed here, even when its name looks
 * like a server helper.
 *
 * @param file - Repo-relative path.
 * @returns The exclusion category.
 */
export function exclusionReason(file) {
  if (file.endsWith("/route.ts") || file.endsWith("/route.tsx")) return "route-handler";
  if (file.startsWith("src/lib/db/")) return "database";
  if (
    file === "src/lib/analytics.ts" ||
    file === "src/lib/analytics-aggregate.ts" ||
    file === "src/lib/analytics-types.ts"
  ) {
    return "analytics";
  }
  if (file === "src/lib/indexnow.ts") return "cli";
  if (file === "src/app/fonts.ts") return "font";
  if (file === "src/proxy.ts" || file === "src/lib/www-redirect.ts" || file === "src/lib/glued-path.ts") {
    return "proxy";
  }
  // `types.ts` is erased. It is not a static page and not a client module.
  if (file.endsWith("/types.ts") || file.endsWith(".d.ts")) return "server-module";
  if (isStaticGenerationFile(file)) return "static-generation";
  // A component with no 'use client' importer is the server page body.
  if (file.startsWith("src/app/") || isServerView(file)) return "server-component";
  return "server-module";
}

/**
 * @param file - Repo-relative component path.
 * @returns Whether the file is a server-rendered view rather than a client island.
 */
function isServerView(file) {
  return (
    file === "src/components/home-brand-json-ld.tsx" ||
    file === "src/components/site-frame.tsx" ||
    file === "src/components/web-application-json-ld.tsx" ||
    file === "src/components/time-diff-article.tsx" ||
    file === "src/components/meeting-planner-page.tsx" ||
    file.endsWith("-view.tsx")
  );
}

/**
 * Sentence for one {@link exclusionReason} value.
 *
 * `AGENTS.md` and the coverage gaps file use these words so the category
 * means the same thing in each place.
 *
 * @param reason - Category from {@link exclusionReason}.
 * @returns Why Playwright does not count the file.
 */
export function exclusionReasonText(reason) {
  switch (reason) {
    case "route-handler":
      return "Route handlers run on the Next server. A browser visit does not execute the module.";
    case "database":
      return "The database client runs on the server. The browser never imports libsql.";
    case "analytics":
      return "Aggregation and the summary query run in route handlers. The browser tracker stays in the total.";
    case "cli":
      return "IndexNow is a manual CLI. The E2E server never calls it.";
    case "font":
      return "Next inlines the font module at build. It has no browser path.";
    case "proxy":
      return "Host canonicalization runs in the request proxy, before the page.";
    case "static-generation":
      return "This module runs while static pages are generated or rendered on the server, not in the browser.";
    case "server-component":
      return "Server Component. It renders on the server. Client children are counted on their own files.";
    default:
      return "No 'use client' module imports this file, so the browser bundle does not run it.";
  }
}

/**
 * @param file - Repo-relative path that is already outside the client graph.
 * @returns Whether the file exists to render a static page or its metadata.
 */
function isStaticGenerationFile(file) {
  return (
    file.includes("/blog/") ||
    file.includes("llms-txt") ||
    file.includes("opengraph-image") ||
    file.includes("twitter-image") ||
    file.endsWith("/sitemap.ts") ||
    file.endsWith("/robots.ts") ||
    file.endsWith("/manifest.ts") ||
    file.endsWith("/icon.tsx") ||
    file.endsWith("/apple-icon.tsx") ||
    file.startsWith("src/lib/time-diff/") ||
    file.startsWith("src/lib/alternatives/") ||
    file.startsWith("src/lib/occasions/") ||
    file.startsWith("src/lib/meeting-planner/") ||
    file.startsWith("src/lib/event-og") ||
    file === "src/lib/event-metadata.ts"
  );
}

/**
 * Source files under `src/app`, `src/components`, and `src/lib`.
 *
 * Tests and declaration files are skipped. `src/proxy.ts` is added because
 * it is server code that lives beside those trees.
 *
 * @param root - Repository root.
 * @returns Repo-relative paths.
 */
function listSources(root) {
  const found = [];
  for (const start of SOURCE_ROOTS) {
    walkDirectory(path.join(root, start), root, found);
  }
  const proxy = path.join(root, "src/proxy.ts");
  if (existsSync(proxy)) found.push("src/proxy.ts");
  return found;
}

/**
 * @param dir - Absolute directory.
 * @param root - Repository root.
 * @param found - Repo-relative paths.
 */
function walkDirectory(dir, root, found) {
  let entries = [];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkDirectory(full, root, found);
      continue;
    }
    if (!EXTENSIONS.some((extension) => entry.name.endsWith(extension))) continue;
    const relative = path.relative(root, full).replaceAll("\\", "/");
    if (relative.includes(".test.") || relative.includes(".spec.")) continue;
    if (relative.endsWith(".d.ts")) continue;
    found.push(relative);
  }
}

/**
 * @param sourceFile - Parsed module.
 * @returns Whether the directive prologue contains `'use client'`.
 */
function hasUseClient(sourceFile) {
  for (const statement of sourceFile.statements) {
    if (!ts.isExpressionStatement(statement) || !ts.isStringLiteral(statement.expression)) break;
    if (statement.expression.text === "use client") return true;
  }
  return false;
}

/**
 * Value imports and dynamic imports in one module.
 *
 * `import type` and a named import whose every specifier is `type` are
 * skipped. Those imports are erased and are not in the browser bundle.
 *
 * @param sourceFile - Parsed module.
 * @returns Module specifiers.
 */
function valueSpecifiers(sourceFile) {
  /** @type {string[]} */
  const specs = [];
  /**
   * @param node - Current AST node.
   */
  function visit(node) {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && !isTypeOnlyModule(node)) {
      const specifier = node.moduleSpecifier;
      if (specifier && ts.isStringLiteral(specifier)) specs.push(specifier.text);
    }
    if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments[0] &&
      ts.isStringLiteral(node.arguments[0])
    ) {
      specs.push(node.arguments[0].text);
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);
  return specs;
}

/**
 * @param node - Import or export declaration.
 * @returns Whether the import is erased before the browser bundle.
 */
function isTypeOnlyModule(node) {
  if (node.isTypeOnly) return true;
  if (!ts.isImportDeclaration(node)) return false;
  const clause = node.importClause;
  if (!clause) return false;
  if (clause.isTypeOnly) return true;
  if (clause.name) return false;
  const bindings = clause.namedBindings;
  if (!bindings || !ts.isNamedImports(bindings)) return false;
  return bindings.elements.length > 0 && bindings.elements.every((element) => element.isTypeOnly);
}

/**
 * Resolve a specifier to a source file in this repo.
 *
 * `@/` is `src/`. Relative specifiers resolve from the importer. Packages
 * return null. A `.js` suffix still matches the TypeScript file.
 *
 * @param fromAbs - Absolute path of the importer.
 * @param specifier - Import specifier.
 * @param root - Repository root.
 * @returns Absolute path, or null when the specifier is not an app source.
 */
function resolveSpecifier(fromAbs, specifier, root) {
  let target = "";
  if (specifier.startsWith("@/")) target = path.join(root, "src", specifier.slice(2));
  else if (specifier.startsWith(".")) target = path.resolve(path.dirname(fromAbs), specifier);
  else return null;
  target = target.replace(/\.(tsx?|jsx?|mjs|cjs)$/, "");
  const candidates = [
    ...EXTENSIONS.map((extension) => `${target}${extension}`),
    ...EXTENSIONS.map((extension) => path.join(target, `index${extension}`)),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}
