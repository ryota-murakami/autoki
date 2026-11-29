import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import istanbulLibCoverage from "istanbul-lib-coverage";
import istanbulLibReport from "istanbul-lib-report";
import istanbulReports from "istanbul-reports";
import { browserCoverageToIstanbul, zeroCoverageForUnseen } from "./e2e-browser-coverage.mjs";
import {
  clientCoverageScope,
  exclusionReasonText,
  isDiaryContentPath,
} from "../e2e/coverage.config.mjs";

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

const mapIndex = new Map();
await indexMaps(path.join(root, ".next"), mapIndex);
// CI shards upload the client maps next to the browser JSON. A second build
// would mint different chunk names, so the report uses the maps from the run.
await indexMaps(path.join(rawDir, "source-maps"), mapIndex);

/**
 * Write the HTML, lcov, and summary reporters.
 *
 * @param istanbul - Client file coverage.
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
const browserIstanbul = await browserCoverageToIstanbul(browserDir, mapIndex, root);
if (Object.keys(browserIstanbul).length === 0) {
  console.error("E2E coverage: no browser data. Did the suite run with E2E_COVERAGE=1?");
  process.exit(1);
}

// The total is the client graph. Server V8 and the prerender are not merged.
const scope = clientCoverageScope(root);
const clientIstanbul = {};
for (const [file, coverage] of Object.entries(browserIstanbul)) {
  if (isDiaryContentPath(file) || !scope.client.has(file)) continue;
  clientIstanbul[file] = coverage;
}
const unseen = await zeroCoverageForUnseen(root, scope.client, clientIstanbul);
Object.assign(clientIstanbul, unseen);

await mkdir(outputDir, { recursive: true });
await writeIstanbulReports(clientIstanbul, outputDir);

const summaryPath = path.join(outputDir, "coverage-summary.json");
const summary = JSON.parse(await readFile(summaryPath, "utf8"));
const sources = [...scope.client].sort();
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

const byReason = new Map();
for (const row of scope.excluded) {
  const list = byReason.get(row.reason) ?? [];
  list.push(row.file);
  byReason.set(row.reason, list);
}

const total = summary.total ?? {};
const lines = [
  "# E2E coverage gaps",
  "",
  `Lines ${total.lines?.pct ?? "n/a"}% · branches ${total.branches?.pct ?? "n/a"}% · functions ${total.functions?.pct ?? "n/a"}%.`,
  "The total is client code: a `'use client'` module and the files it imports. The browser measurement is the numerator.",
  "Server Components, route handlers, static generation, the database, and server analytics are out of the total (`e2e/coverage.config.mjs`).",
  "Diary files under `content/blog` stay out. The index and one Japanese post and one English post are the cases.",
  "E2E builds turn minify off so client branches map back onto `src/`. Production builds do not. `next build` does not record V8 coverage.",
  "",
  "## Excluded server code",
  "",
];
for (const [reason, files] of [...byReason.entries()].sort()) {
  lines.push(`### ${reason}`, "", exclusionReasonText(reason), "");
  for (const file of files) lines.push(`- ${file}`);
  lines.push("");
}
lines.push(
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
);
await writeFile(path.join(outputDir, "gaps.md"), lines.join("\n"));
console.log(
  `E2E coverage: lines ${total.lines?.pct ?? "n/a"}% · branches ${total.branches?.pct ?? "n/a"}% · functions ${total.functions?.pct ?? "n/a"}%`,
);
console.log(`HTML: ${path.join(outputDir, "istanbul", "index.html")}`);
console.log(`Gaps: ${path.join(outputDir, "gaps.md")}`);
