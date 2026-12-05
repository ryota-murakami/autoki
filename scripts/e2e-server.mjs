import { spawn } from "node:child_process";
import path from "node:path";
import { createClient } from "@libsql/client";

const port = process.env.E2E_PORT ?? "43123";
const coverageOn = process.env.E2E_COVERAGE !== "0";

/**
 * Refuse to boot when this process could reach production Turso.
 *
 * {@link globalSetup} sets `TURSO_DATABASE_URL` to the E2E file and clears
 * `TURSO_AUTH_TOKEN` before starting this file. {@link ensureDb} reads those
 * variables on the first request.
 *
 * @throws Never. Exits the process instead of returning on a bad env.
 */
function assertLocalDatabase() {
  const url = process.env.TURSO_DATABASE_URL ?? "";
  const localFile =
    /^file:.*\/data\/e2e(?:-shard-\d+(?:-w\d+)?|-visual)?\.db$/.test(url) &&
    !url.includes("turso") &&
    !url.includes("memory");
  // `libsql://` and `:memory:` are not this server. Shard copies stay under data/.
  if (!localFile) {
    console.error(
      `E2E refused: TURSO_DATABASE_URL must be a local data/e2e*.db file, got ${url || "(unset)"}`,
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
 * Require the Drizzle migration table before serving traffic.
 *
 * {@link resetE2eDatabase} creates it. Starting without that table would let
 * {@link initializeSchema} invent a different database than the migration.
 *
 * @throws Never. Exits the process when the table is missing.
 */
async function assertMigrated() {
  const client = createClient({ url: process.env.TURSO_DATABASE_URL });
  try {
    const found = await client.execute(
      "SELECT 1 AS ok FROM sqlite_master WHERE type = 'table' AND name = '__drizzle_migrations'",
    );
    // A missing journal means the file was not produced by the E2E reset.
    if (found.rows.length === 0) {
      console.error("E2E refused: drizzle migrations are not applied. Run pnpm e2e:db:reset.");
      process.exit(1);
    }
  } finally {
    client.close();
  }
}

/**
 * Run one local binary and resolve when it exits 0.
 *
 * `next start` stays open for the whole Playwright run. {@link globalSetup}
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
function run(command, args, env = process.env) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "inherit", env });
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

/**
 * Exit on SIGTERM so teardown does not leave the server in the process group.
 *
 * Playwright's teardown and the parallel script signal this process.
 * Coverage comes from the browser, not from this process.
 */
process.on("SIGTERM", () => {
  process.exit(0);
});

assertLocalDatabase();
console.log(`E2E database: ${process.env.TURSO_DATABASE_URL}`);
await assertMigrated();

if (process.env.E2E_SKIP_BUILD === "1") {
  console.log("E2E skip build (reusing .next)");
} else {
  // Source maps for the client bundle. The build does not record V8 coverage.
  await run(process.execPath, ["scripts/e2e-next-build.mjs"], {
    ...process.env,
    E2E_COVERAGE: coverageOn ? "1" : "0",
  });
}

const startEnv = { ...process.env };
delete startEnv.NODE_V8_COVERAGE;
// Freeze `Date` for the running server. The build above already saw
// `E2E_FREEZE_TIME`, and time-difference pages quoted 2026-11-29.
// Other static pages kept the real clock.
if (process.env.E2E_FREEZE_TIME === "1") {
  const freeze = path.resolve("scripts/e2e-freeze-time.mjs");
  startEnv.NODE_OPTIONS = [startEnv.NODE_OPTIONS, `--import ${freeze}`].filter(Boolean).join(" ");
  console.log(`E2E clock frozen via ${freeze}`);
}
if (!startEnv.ANALYTICS_API_KEY) {
  startEnv.ANALYTICS_API_KEY = "e2e-analytics-key";
}

await run(
  "node_modules/.bin/next",
  // localhost, not 127.0.0.1. NextURL rewrites the latter to localhost inside
  // next-intl's absolute rewrite, and the server then 307s back to the same path.
  ["start", "--hostname", "localhost", "--port", port],
  startEnv,
);
