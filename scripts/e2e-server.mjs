import { spawn } from "node:child_process";
import { createClient } from "@libsql/client";

const port = process.env.E2E_PORT ?? "43123";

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
    url.startsWith("file:") &&
    url.endsWith("/data/e2e.db") &&
    !url.includes("turso") &&
    !url.includes("memory");
  // `libsql://` and `:memory:` are not this server.
  if (!localFile) {
    console.error(
      `E2E refused: TURSO_DATABASE_URL must be the local e2e file, got ${url || "(unset)"}`,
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
await assertMigrated();
await run("node_modules/.bin/next", ["build"]);
await run("node_modules/.bin/next", [
  "start",
  "--hostname",
  "127.0.0.1",
  "--port",
  port,
]);
