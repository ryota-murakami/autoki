import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";

const root = process.cwd();
const coverageOn = process.env.E2E_COVERAGE !== "0";
const coverageDir = path.join(root, "coverage-raw", "v8-server", "build");

/**
 * Build the app the E2E servers will start.
 *
 * Static pages, feeds, and `llms.txt` run inside this process, not during
 * `next start`. When coverage is on, `NODE_V8_COVERAGE` is set only on the
 * child so those bytes land in `coverage-raw/v8-server/build`. The report
 * merges that directory with the servers. Vercel never runs this file, and
 * `E2E_COVERAGE` is what turns the extra source maps on in `next.config.ts`.
 *
 * @returns Resolves when `next build` exits 0.
 */
async function build() {
  if (coverageOn) {
    await rm(coverageDir, { recursive: true, force: true });
    await mkdir(coverageDir, { recursive: true });
  }

  const env = { ...process.env, E2E_COVERAGE: coverageOn ? "1" : "0" };
  // The parent shell must not keep this, or Playwright would write into it too.
  delete env.NODE_V8_COVERAGE;
  if (coverageOn) {
    env.NODE_V8_COVERAGE = coverageDir;
    // Static workers are stopped with SIGINT, which skips the coverage dump.
    // The import turns that signal into a normal exit. Next forwards `--import`
    // to those workers when it rewrites NODE_OPTIONS.
    const flush = path.resolve("scripts/e2e-coverage-flush.mjs");
    env.NODE_OPTIONS = [`--import ${flush}`, "--enable-source-maps", env.NODE_OPTIONS]
      .filter(Boolean)
      .join(" ");
  }

  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(root, "node_modules/next/dist/bin/next"), "build"], {
      stdio: "inherit",
      env,
    });
    child.on("error", reject);
    child.on("exit", (code, signal) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(`next build exited ${code ?? signal}`));
    });
  });

  if (coverageOn) {
    // A worker can finish writing just after `next build` returns.
    await waitUntilStable(coverageDir);
    await slimBuildCoverage(coverageDir);
  }
}

/**
 * Wait until coverage files stop changing size.
 *
 * @param dir - Directory Node writes `coverage-*.json` into.
 */
async function waitUntilStable(dir) {
  let previous = "";
  let stable = 0;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    let names = [];
    try {
      names = await readdir(dir);
    } catch {
      names = [];
    }
    let bytes = 0;
    for (const name of names) {
      try {
        bytes += (await stat(path.join(dir, name))).size;
      } catch {
        // The file disappeared between the listing and the stat.
      }
    }
    const signature = `${names.length}:${bytes}`;
    if (signature === previous && names.length > 0) {
      stable += 1;
      if (stable >= 3) return;
    } else {
      stable = 0;
      previous = signature;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

/**
 * Drop V8 scripts that are not this app.
 *
 * `next build` also executes Next itself. Those scripts dominate the files
 * and are not part of the E2E total. Diary markdown is dropped here too.
 *
 * @param dir - `coverage-raw/v8-server/build`.
 */
async function slimBuildCoverage(dir) {
  let names = [];
  try {
    names = await readdir(dir);
  } catch {
    return;
  }
  for (const name of names) {
    if (!name.endsWith(".json")) continue;
    const file = path.join(dir, name);
    let parsed;
    try {
      parsed = JSON.parse(await readFile(file, "utf8"));
    } catch {
      continue;
    }
    const result = Array.isArray(parsed?.result) ? parsed.result : [];
    parsed.result = result.filter((script) => keepBuildScript(script?.url));
    if (parsed.result.length === 0) {
      await rm(file, { force: true });
      continue;
    }
    await writeFile(file, JSON.stringify(parsed));
  }
}

/**
 * Keep a script the report can attribute to `src/` or the E2E server bundle.
 *
 * @param url - V8 script URL.
 * @returns Whether the script can contain application code.
 */
function keepBuildScript(url) {
  const value = String(url ?? "").replaceAll("\\", "/");
  if (!value || value.includes("node_modules")) return false;
  if (value.includes("/content/blog/")) return false;
  if (value.includes("/src/")) return true;
  if (value.includes("/.next/")) return true;
  return false;
}

await build();
