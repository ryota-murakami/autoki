import { existsSync } from "node:fs";
import path from "node:path";

/**
 * Repository root.
 *
 * Playwright loads this file as CommonJS, so the path cannot use
 * `import.meta`. {@link resetE2eDatabase} and {@link globalSetup} call this.
 * The search starts at the process cwd and walks up until it finds
 * `drizzle.config.ts` next to `e2e/`.
 *
 * @param start - Directory to start from. Defaults to `process.cwd()`.
 * @returns Absolute repository root.
 * @throws When no parent directory looks like this repo.
 */
export function repoRoot(start = process.cwd()): string {
  let dir = path.resolve(start);
  for (let hop = 0; hop < 8; hop += 1) {
    const hasDrizzle = existsSync(path.join(dir, "drizzle.config.ts"));
    const hasE2e = existsSync(path.join(dir, "e2e"));
    // Both markers together are this app, not some other folder named e2e.
    if (hasDrizzle && hasE2e) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  throw new Error(`E2E could not find the repository root from ${start}`);
}

/** Port shared with `npm run dev` when a shard does not pick another. */
export const E2E_DEFAULT_PORT = 43123;

/**
 * `data/e2e.db`, the visual copy, one file per shard, or one file per
 * shard worker. A worker file is `e2e-shard-N-wM.db`.
 */
const E2E_DB_FILE = /^e2e(?:-shard-\d+(?:-w\d+)?|-visual)?\.db$/;

/**
 * TCP port for this run.
 *
 * {@link globalSetup} and `playwright.config.ts` read this. A shard sets
 * `E2E_PORT` so it does not bind the dev server's port. Unset stays 43123.
 *
 * @param env - Source of `E2E_PORT`. Defaults to `process.env`.
 * @returns Port number.
 * @throws When the value is not a TCP port.
 */
export function e2ePort(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.E2E_PORT ?? String(E2E_DEFAULT_PORT);
  const port = Number(raw);
  // A blank or a hostname would make the server listen on the wrong place.
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`E2E refused: E2E_PORT must be a TCP port, got ${raw}`);
  }
  return port;
}

/**
 * Sqlite filename for this run, still under `data/`.
 *
 * The default file is `e2e.db`. A shard worker uses `e2e-shard-N-wM.db` and
 * the visual suite uses `e2e-visual.db` so two processes never write one
 * file. The pattern rejects anything that could point outside `data/`.
 *
 * @param env - Source of `E2E_DB_FILE`.
 * @returns Filename only, not a path.
 * @throws When the name is not one of the E2E files.
 */
export function e2eDatabaseFileName(env: NodeJS.ProcessEnv = process.env): string {
  const name = env.E2E_DB_FILE?.trim() || "e2e.db";
  if (!E2E_DB_FILE.test(name)) {
    throw new Error(
      `E2E refused: E2E_DB_FILE must be e2e.db, e2e-visual.db, e2e-shard-N.db, or e2e-shard-N-wM.db, got ${name}`,
    );
  }
  return name;
}

/**
 * Absolute libsql file URL for the E2E database.
 *
 * Development uses `file:./data/autoki.db` when `TURSO_DATABASE_URL` is unset.
 * E2E uses a second file of the same kind so a reset cannot touch that file
 * or a remote Turso host. {@link resetE2eDatabase} opens this URL with no auth token.
 *
 * @param env - Source of `E2E_DB_FILE`.
 * @returns `file:` URL ending in `/data/e2e.db` or a shard copy.
 * @example
 * ```ts
 * e2eDatabaseUrl();
 * ```
 */
export function e2eDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  return `file:${e2eDatabasePath(env)}`;
}

/**
 * Filesystem path of the E2E sqlite file.
 *
 * {@link e2eDatabaseUrl} and the reset step that deletes WAL sidecars use this.
 *
 * @param env - Source of `E2E_DB_FILE`.
 * @returns Absolute path under `data/`.
 */
export function e2eDatabasePath(env: NodeJS.ProcessEnv = process.env): string {
  return path.join(repoRoot(), "data", e2eDatabaseFileName(env));
}

/**
 * Refuse a URL that could reach production Turso or an in-memory stand-in.
 *
 * {@link resetE2eDatabase} calls this before opening a client. A `libsql://`
 * host, a Turso hostname, or `:memory:` is rejected. Shard copies under
 * `data/` are the same kind of file as `e2e.db`.
 *
 * @param url - Value about to be passed to the libsql client.
 * @throws When the URL is not a local E2E file.
 */
export function assertE2eDatabaseUrl(url: string): void {
  const localFile =
    /^file:.*\/data\/e2e(?:-shard-\d+(?:-w\d+)?|-visual)?\.db$/.test(url) &&
    !url.includes("turso") &&
    !url.includes("memory");
  // Anything else would either mock the database or write to production.
  if (!localFile) {
    throw new Error(
      `E2E refused: database URL must be a local file data/e2e.db (or e2e-shard-N.db / e2e-shard-N-wM.db / e2e-visual.db), got ${url || "(unset)"}`,
    );
  }
}
