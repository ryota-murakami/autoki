import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

/**
 * Files with no runtime. Vitest would count them as empty or as uncovered
 * types, and there is no behavior to execute.
 */
const TYPE_ONLY = new Set([
  "src/lib/alternatives/types.ts",
  "src/lib/occasions/types.ts",
]);

/**
 * @param file - Absolute path.
 * @returns Whether the directive prologue is `'use client'`.
 */
function isUseClient(file: string): boolean {
  const text = readFileSync(file, "utf8");
  return /^\s*["']use client["']/.test(text);
}

/**
 * Server sources under one tree.
 *
 * A `'use client'` module runs in the browser. Playwright counts it.
 * This list is the Vitest total: `src/lib` without client modules, route
 * handlers, Server Components, and the other server views. Playwright's
 * Chromium coverage never executes a Server Component: the server has
 * already rendered it to HTML. Vitest calls that async function directly.
 * Diary markdown under `content/blog` is not walked, so a post is not a file
 * in this total. The loader that reads those posts is.
 *
 * @param dir - Absolute directory.
 * @param root - Repository root.
 * @param out - Repo-relative paths.
 * @returns `out`.
 */
function serverFiles(dir: string, root: string, out: string[] = []): string[] {
  let entries: string[] = [];
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of entries) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      serverFiles(full, root, out);
      continue;
    }
    if (!/\.(ts|tsx)$/.test(name) || name.endsWith(".d.ts") || name.includes(".test.")) continue;
    const relative = path.relative(root, full).replaceAll("\\", "/");
    if (TYPE_ONLY.has(relative) || isUseClient(full)) continue;
    out.push(relative);
  }
  return out;
}

const root = process.cwd();

/**
 * Vitest matches `coverage.include` as globs. A route file such as
 * `blog/[slug]/page.tsx` would otherwise be a character class and drop out
 * of the total. Parentheses in `(ja)` already match the directory name.
 *
 * @param relative - Repo-relative source path.
 * @returns A glob that matches that path literally.
 */
function asCoveragePattern(relative: string): string {
  // One pass. A second replace would escape the brackets this pass just wrote.
  return relative.replace(/[[\]()]/g, (char) => `\\${char}`);
}

const include = [
  ...serverFiles(path.join(root, "src/lib"), root),
  ...serverFiles(path.join(root, "src/app"), root),
  ...serverFiles(path.join(root, "src/components"), root),
].map(asCoveragePattern);
if (statSync(path.join(root, "src/proxy.ts")).isFile()) include.push("src/proxy.ts");

export default defineConfig({
  plugins: [tsconfigPaths()],
  resolve: {
    alias: {
      // Next compiles these. The shims in src/test echo the CSS variable.
      "next/font/google": path.join(root, "src/test/next-font-google.ts"),
      "next/font/local": path.join(root, "src/test/next-font-local.ts"),
      // next-intl's middleware imports `next/server` without an extension.
      // Vitest's node loader does not apply Next's export map the way `next build` does.
      "next/server": path.join(root, "node_modules/next/server.js"),
      // Unit tests run outside the React Server Components condition, which
      // would otherwise load the client stub that drops `getRequestConfig`.
      "next-intl/server": path.join(
        root,
        "node_modules/next-intl/dist/esm/development/server.react-server.js",
      ),
    },
  },
  test: {
    environment: "node",
    server: {
      // next-intl's ESM imports `next/server` without an extension. Inlining
      // lets Vite resolve Next's export map; Node's loader does not.
      deps: {
        inline: ["next-intl"],
      },
    },
    // Layouts import globals.css. The suite does not need Tailwind output.
    css: false,
    // Reading every diary file is slower once V8 coverage is on. node:test had no limit.
    testTimeout: 60_000,
    // birpc drops onTaskUpdate after 60s. Several coverage workers on a
    // GitHub runner miss that, and Vitest exits 1 after the tests passed.
    // One worker leaves the main thread free to answer. Local runs stay parallel.
    maxWorkers: process.env.CI ? 1 : undefined,
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    coverage: {
      provider: "v8",
      reporter: ["text-summary", "json-summary", "json", "html"],
      reportsDirectory: "coverage",
      // Diary markdown under content/blog is not in `include`.
      // `'use client'` modules stay on the Playwright total.
      // Type-only files are listed in TYPE_ONLY above.
      include,
      thresholds: {
        lines: 100,
        branches: 100,
        functions: 100,
        statements: 100,
      },
    },
  },
});
