import { spawn } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";

const DATABASE_FILES = ["e2e.db", "e2e.db-journal", "e2e.db-wal", "e2e.db-shm"];

/**
 * Refuse to boot when this process could reach production Turso.
 *
 * Playwright sets `TURSO_DATABASE_URL` and clears `TURSO_AUTH_TOKEN` before
 * starting this file. {@link ensureDb} reads those variables, so a remote
 * URL here would write `[test]` events into the live database.
 *
 * @throws Never. Exits the process instead of returning on a bad env.
 */
function assertLocalDatabase() {
  const url = process.env.TURSO_DATABASE_URL ?? "";
  // `file:` is the local libsql file. `libsql://` and `:memory:` are not this server.
  if (!url.startsWith("file:")) {
    console.error(
      `E2E refused: TURSO_DATABASE_URL must start with file:, got ${url || "(unset)"}`,
    );
    process.exit(1);
  }
  // An empty token cannot authenticate a remote libsql host.
  if (process.env.TURSO_AUTH_TOKEN) {
    console.error("E2E refused: TURSO_AUTH_TOKEN must be empty");
    process.exit(1);
  }
}

/**
 * Delete the E2E sqlite file so the run starts from {@link initializeSchema}.
 *
 * Called before `next build` and again before `next start`. The first request
 * in the browser then goes through {@link ensureDb}.
 */
function removeDatabaseFiles() {
  mkdirSync("data", { recursive: true });
  for (const name of DATABASE_FILES) {
    rmSync(`data/${name}`, { force: true });
  }
}

/**
 * Run one local binary and resolve when it exits 0.
 *
 * `next start` stays open for the whole Playwright run. The test runner
 * kills this process group when the suite finishes.
 *
 * @param command - Path to an executable, not a shell string.
 * @param args - Arguments passed without a shell.
 * @returns Resolves on exit code 0.
 * @example
 * ```js
 * await run("node_modules/.bin/next", ["build"]);
 * ```
 */
function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "inherit" });
    child.on("error", reject);
    child.on("exit", (code, signal) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(`${command} ${args.join(" ")} exited ${code ?? signal}`));
    });
  });
}

assertLocalDatabase();
console.log(`E2E database: ${process.env.TURSO_DATABASE_URL}`);
removeDatabaseFiles();
await run("node_modules/.bin/next", ["build"]);
// Drop anything a build-time render may have written, then serve a clean file.
removeDatabaseFiles();
await run("node_modules/.bin/next", [
  "start",
  "--hostname",
  "127.0.0.1",
  "--port",
  "43123",
]);
