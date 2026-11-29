import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import istanbulLibCoverage from "istanbul-lib-coverage";
import istanbulLibReport from "istanbul-lib-report";
import istanbulReports from "istanbul-reports";
import { CoverageReport } from "monocart-coverage-reports";
import { browserCoverageToIstanbul } from "./e2e-browser-coverage.mjs";
import { isAppCoverageFile, isDiaryContentPath } from "../e2e/coverage.config.mjs";

/**
 * Index `*.map` files under `.next` by filename.
 *
 * Browser coverage names the map in `sourceMappingURL`, and the report runs
 * after `next start` has exited, so the URL cannot be fetched. The file on
 * disk is the same map.
 *
 * @param dir - Directory to walk.
 * @param into - Basename to absolute path.
 */
async function indexMaps(dir, into) {
  let entries = [];
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await indexMaps(full, into);
      continue;
    }
    if (entry.name.endsWith(".map")) into.set(entry.name, full);
  }
}

const root = process.cwd();
const outputDir = path.join(root, "coverage-e2e");
const rawDir = path.join(root, "coverage-raw");

/**
 * Keep application source. Diary files stay out. The rule lives in
 * {@link isAppCoverageFile}.
 *
 * @param sourcePath - Path after {@link normalizeSource}.
 * @returns Whether the file belongs in the E2E coverage total.
 */
function keepSource(sourcePath) {
  if (!isAppCoverageFile(sourcePath)) return false;
  // A source map can name `src/lib/...` inside Next. Only files in this repo count.
  return existsSync(path.join(root, sourcePath));
}

/**
 * Turn a bundled URL into a repo-relative `src/` path.
 *
 * Turbopack and webpack prefix the original file. The report uses the
 * suffix so `src/app/page.tsx` is one row across client and server.
 *
 * @param filePath - Source map path.
 * @returns Repo-relative path when it points at this repo.
 */
function normalizeSource(filePath) {
  const value = filePath.replaceAll("\\", "/");
  // Article markdown is content, even when a source map names the file.
  if (isDiaryContentPath(value)) return value;
  // `node_modules/next/src/lib` is Next itself. Leave the path unchanged so
  // {@link keepSource} drops it instead of treating it as this app.
  if (value.includes("/node_modules/")) return value;
  // Source maps sometimes append a trailing token. Keep the repo path only.
  const match = value.match(/(?:^|\/)(src\/(?:app|components|lib)\/[^"'?\s}]+?\.(?:tsx?|jsx?|mjs|cjs))/);
  if (match) return match[1];
  let stripped = value.replace(/^webpack:\/\/(?:_N_E|autoki)\//, "");
  stripped = stripped.replace(/^turbopack:\/\/\/\[project\]\//, "");
  stripped = stripped.replace(/^file:\/\//, "");
  const marker = `${root.replaceAll("\\", "/")}/`;
  if (stripped.startsWith(marker)) stripped = stripped.slice(marker.length);
  return stripped;
}

/**
 * List source files the suite could have loaded.
 *
 * Istanbul omits a file that no bundle referenced. Those count as zero
 * in `gaps.md` so the percentage is not only the files that ran.
 *
 * @param dir - `src/app`, `src/components`, or `src/lib`.
 * @returns Repo-relative paths.
 */
async function walkSources(dir) {
  const found = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...(await walkSources(full)));
      continue;
    }
    if (!/\.(tsx?|jsx?)$/.test(entry.name)) continue;
    const relative = path.relative(root, full).replaceAll("\\", "/");
    if (keepSource(relative)) found.push(relative);
  }
  return found;
}

const mapIndex = new Map();
await indexMaps(path.join(root, ".next"), mapIndex);

/**
 * Convert Node's V8 coverage into Istanbul, keyed by repo-relative `src/` paths.
 *
 * Monocart applies the `.next` source maps. A second report then merges this
 * with the browser lines. Mixing the two formats in one report makes monocart
 * keep only the first format, so the server pass stays on its own.
 *
 * @param serverDirs - `coverage-raw/v8-server/shard-*` directories.
 * @param mapIndex - Basename of a source map to its absolute path.
 * @param repoRoot - Repository root.
 * @returns Istanbul data. Empty when no shard wrote coverage.
 */
async function serverIstanbulFromV8(serverDirs, mapIndex, repoRoot) {
  if (serverDirs.length === 0) return {};
  const serverOut = path.join(repoRoot, "coverage-e2e", ".server");
  await rm(serverOut, { recursive: true, force: true });
  const report = new CoverageReport({
    name: "Autoki E2E server",
    outputDir: serverOut,
    baseDir: repoRoot,
    reports: [["json", { file: "coverage-final.json" }]],
    entryFilter: (entry) => {
      const url = String(entry.url ?? "");
      if (url.includes("node_modules")) return false;
      if (url.includes("/_next/static/")) return true;
      if (url.includes("/.next/")) return true;
      if (url.includes("/src/")) return true;
      return false;
    },
    sourceFilter: (sourcePath) => keepSource(normalizeSource(sourcePath)),
    sourcePath: (filePath) => normalizeSource(filePath),
    outputFilter: (entry) => keepSource(normalizeSource(entry.sourcePath || entry.url || "")),
    sourceMapResolver: async (url, fallback) => {
      const name = decodeURIComponent(String(url).split("?")[0].split("/").pop() ?? "");
      const file = mapIndex.get(name);
      if (!file) return fallback(url);
      return JSON.parse(await readFile(file, "utf8"));
    },
  });
  for (const dir of serverDirs) await report.addFromDir(dir);
  await report.generate();
  const parsed = JSON.parse(await readFile(path.join(serverOut, "coverage-final.json"), "utf8"));
  const keyed = {};
  for (const [filePath, coverage] of Object.entries(parsed)) {
    const key = normalizeSource(filePath);
    if (!keepSource(key)) continue;
    coverage.path = key;
    keyed[key] = coverage;
  }
  return keyed;
}

/**
 * Keep statements and functions that actually ran.
 *
 * A file the server already measured must not gain a second uncovered copy
 * of the same line from the client bundle. Only the hits are merged in.
 *
 * @param coverage - Istanbul file coverage.
 * @returns The same shape with zero-count rows removed.
 */
function hitsOnly(coverage) {
  const statementMap = {};
  const statementCounts = {};
  for (const [id, count] of Object.entries(coverage.s ?? {})) {
    if (count <= 0) continue;
    statementMap[id] = coverage.statementMap[id];
    statementCounts[id] = count;
  }
  const fnMap = {};
  const fnCounts = {};
  for (const [id, count] of Object.entries(coverage.f ?? {})) {
    if (count <= 0) continue;
    fnMap[id] = coverage.fnMap[id];
    fnCounts[id] = count;
  }
  return {
    path: coverage.path,
    statementMap,
    s: statementCounts,
    branchMap: {},
    b: {},
    fnMap,
    f: fnCounts,
  };
}

/**
 * Combine server V8 coverage with browser lines.
 *
 * Files the server never loaded keep the browser file, including the lines
 * the browser did not run, so those stay in the denominator. Files the
 * server did load keep the server branches and gain a hit on any line the
 * browser also ran.
 *
 * @param serverIstanbul - From {@link serverIstanbulFromV8}.
 * @param browserIstanbul - From {@link browserCoverageToIstanbul}.
 * @returns Istanbul data ready for the reporters.
 */
function mergeBrowserAndServer(serverIstanbul, browserIstanbul) {
  // Turbopack's server map lists every branch in a client module as uncovered
  // even when the browser ran the lines. Those rows are not real gaps.
  // A file the browser executed, whose server branches are all zero, drops
  // that branch map. Server files with at least one taken branch stay.
  for (const [file, coverage] of Object.entries(browserIstanbul)) {
    const server = serverIstanbul[file];
    if (!server) continue;
    const browserHit = Object.values(coverage.s ?? {}).some((count) => count > 0);
    const taken = (fileCoverage) =>
      Object.values(fileCoverage?.b ?? {})
        .flat()
        .filter((count) => count > 0).length;
    const browserBranches = Object.keys(coverage.b ?? {}).length > 0;
    // Monocart's branch rows for a Turbopack client module stay near zero
    // even after the browser ran the file. The AST rows record the arms
    // Chromium took. Use them when they saw more arms than the server map.
    if (browserHit && browserBranches && taken(coverage) > taken(server)) {
      server.branchMap = coverage.branchMap;
      server.b = coverage.b;
      continue;
    }
    const serverArms = Object.values(server.b ?? {}).flat();
    const serverUnused = serverArms.length === 0 || serverArms.every((count) => count === 0);
    if (browserHit && serverUnused) {
      server.branchMap = {};
      server.b = {};
    }
  }
  const map = istanbulLibCoverage.createCoverageMap(serverIstanbul);
  for (const [file, coverage] of Object.entries(browserIstanbul)) {
    if (serverIstanbul[file]) {
      const hits = hitsOnly(coverage);
      if (Object.keys(hits.s).length === 0 && Object.keys(hits.f).length === 0) continue;
      map.merge({ [file]: hits });
      continue;
    }
    map.merge({ [file]: coverage });
  }
  return map.toJSON();
}

/**
 * Write the HTML, lcov, and summary reporters.
 *
 * @param istanbul - Merged file coverage.
 * @param dir - `coverage-e2e`.
 */
async function writeIstanbulReports(istanbul, dir) {
  const coverageMap = istanbulLibCoverage.createCoverageMap(istanbul);
  const context = istanbulLibReport.createContext({
    dir,
    coverageMap,
    defaultSummarizer: "nested",
  });
  istanbulReports.create("html", { subdir: "istanbul" }).execute(context);
  istanbulReports.create("json-summary", { file: "coverage-summary.json" }).execute(context);
  istanbulReports.create("lcovonly", { file: "lcov.info" }).execute(context);
  istanbulReports.create("text-summary").execute(context);
}

const browserDir = path.join(rawDir, "browser");
const serverRoot = path.join(rawDir, "v8-server");
let serverDirs = [];
try {
  serverDirs = (await readdir(serverRoot, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(serverRoot, entry.name));
} catch {
  serverDirs = [];
}

// Turbopack's one-line bundles make monocart call executed client bytes
// uncovered. {@link browserCoverageToIstanbul} maps those bytes back to `src/`.
const browserIstanbul = await browserCoverageToIstanbul(browserDir, mapIndex, root);
const serverIstanbul = await serverIstanbulFromV8(serverDirs, mapIndex, root);
if (Object.keys(browserIstanbul).length === 0 && Object.keys(serverIstanbul).length === 0) {
  console.error("E2E coverage: no browser or server data. Did the suite run with E2E_COVERAGE=1?");
  process.exit(1);
}

const merged = mergeBrowserAndServer(serverIstanbul, browserIstanbul);
await mkdir(outputDir, { recursive: true });
await writeIstanbulReports(merged, outputDir);

const summaryPath = path.join(outputDir, "coverage-summary.json");
const summary = JSON.parse(await readFile(summaryPath, "utf8"));
const sources = [
  ...(await walkSources(path.join(root, "src/app"))),
  ...(await walkSources(path.join(root, "src/components"))),
  ...(await walkSources(path.join(root, "src/lib"))),
];
const covered = new Set(Object.keys(summary).filter((key) => key !== "total"));
const missing = sources.filter((file) => !covered.has(file));
const low = sources
  .filter((file) => covered.has(file))
  .map((file) => {
    const row = summary[file];
    return {
      file,
      lines: row.lines?.pct ?? 0,
      branches: row.branches?.pct ?? 0,
      functions: row.functions?.pct ?? 0,
    };
  })
  .filter((row) => row.lines < 100 || row.branches < 100 || row.functions < 100)
  .sort((a, b) => a.lines - b.lines || a.file.localeCompare(b.file));

const total = summary.total ?? {};
const lines = [
  "# E2E coverage gaps",
  "",
  `Lines ${total.lines?.pct ?? "n/a"}% · branches ${total.branches?.pct ?? "n/a"}% · functions ${total.functions?.pct ?? "n/a"}%.`,
  "Files the server never loaded are listed as never loaded. They are not v8-ignored.",
  "Diary files under `content/blog` are out of scope (`e2e/coverage.config.mjs`). The index and one Japanese post and one English post are the cases.",
  "Static pages run during `next build`. That process writes `coverage-raw/v8-server/build`, and this report merges it with the servers.",
  "E2E builds turn minify off so client branches map back onto `src/`. Production builds do not.",
  "",
  "## Never loaded",
  "",
  ...missing.map((file) => `- ${file}`),
  "",
  "## Below 100%",
  "",
  ...low.map(
    (row) => `- ${row.file} — lines ${row.lines}% · branches ${row.branches}% · functions ${row.functions}%`,
  ),
  "",
];
await writeFile(path.join(outputDir, "gaps.md"), lines.join("\n"));
console.log(
  `E2E coverage: lines ${total.lines?.pct ?? "n/a"}% · branches ${total.branches?.pct ?? "n/a"}% · functions ${total.functions?.pct ?? "n/a"}%`,
);
console.log(`HTML: ${path.join(outputDir, "istanbul", "index.html")}`);
console.log(`Gaps: ${path.join(outputDir, "gaps.md")}`);
