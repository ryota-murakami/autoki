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

/** Port shared with `npm run dev`. E2E needs it free. */
export const E2E_PORT = 43123;

/**
 * Absolute libsql file URL for the E2E database.
 *
 * Development uses `file:./data/autoki.db` when `TURSO_DATABASE_URL` is unset.
 * E2E uses a second file of the same kind so a reset cannot touch that file
 * or a remote Turso host. {@link resetE2eDatabase} opens this URL with no auth token.
 *
 * @returns `file:` URL ending in `/data/e2e.db`.
 * @example
 * ```ts
 * e2eDatabaseUrl();
 * ```
 */
export function e2eDatabaseUrl(): string {
  return `file:${e2eDatabasePath()}`;
}

/**
 * Filesystem path of the E2E sqlite file.
 *
 * {@link e2eDatabaseUrl} and the reset step that deletes WAL sidecars use this.
 *
 * @returns Absolute path to `data/e2e.db`.
 */
export function e2eDatabasePath(): string {
  return path.join(repoRoot(), "data", "e2e.db");
}

/**
 * Refuse a URL that could reach production Turso or an in-memory stand-in.
 *
 * {@link resetE2eDatabase} calls this before opening a client. A `libsql://`
 * host, a Turso hostname, or `:memory:` is rejected.
 *
 * @param url - Value about to be passed to the libsql client.
 * @throws When the URL is not the local E2E file.
 */
export function assertE2eDatabaseUrl(url: string): void {
  const localFile =
    url.startsWith("file:") &&
    url.endsWith("/data/e2e.db") &&
    !url.includes("turso") &&
    !url.includes("memory");
  // Anything else would either mock the database or write to production.
  if (!localFile) {
    throw new Error(
      `E2E refused: database URL must be the local file data/e2e.db, got ${url || "(unset)"}`,
    );
  }
}
