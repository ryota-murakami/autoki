import { mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import * as schema from "../../src/lib/db/schema";
import { availabilities, events } from "../../src/lib/db/schema";
import { fixtureNameFromEnv, fixtureSet } from "../fixtures";
import type { FixtureSet } from "../fixtures/types";
import { assertE2eDatabaseUrl, e2eDatabasePath, e2eDatabaseUrl, repoRoot } from "./env";

/**
 * Replace the E2E file with a freshly migrated database and one fixture set.
 *
 * `pnpm e2e:db:reset` and Playwright {@link globalSetup} both call this
 * before `next start`. The file is deleted first, then `drizzle/` migrations
 * are applied, then fixtures are inserted. A second call with the same
 * `E2E_FIXTURE` reproduces the same rows. The client is a real libsql file
 * connection: there is no in-memory replacement and no auth token.
 *
 * @param env - Source of `E2E_FIXTURE`. Defaults to `process.env`.
 * @returns The set that was inserted.
 * @throws When the URL is not the local E2E file, migrations fail, or the row counts differ.
 * @example
 * ```ts
 * await resetE2eDatabase();
 * ```
 */
export async function resetE2eDatabase(
  env: NodeJS.ProcessEnv = process.env,
): Promise<FixtureSet> {
  const set = fixtureSet(fixtureNameFromEnv(env));
  const filePath = e2eDatabasePath(env);
  const url = e2eDatabaseUrl(env);
  assertE2eDatabaseUrl(url);

  mkdirSync(path.dirname(filePath), { recursive: true });
  // Drop the previous file and its WAL so migrate starts from an empty database.
  for (const suffix of ["", "-journal", "-wal", "-shm"]) {
    rmSync(filePath + suffix, { force: true });
  }

  const client = createClient({ url });
  try {
    const db = drizzle(client, { schema });
    await migrate(db, { migrationsFolder: path.join(repoRoot(), "drizzle") });
    // Enforce the foreign key the migration declared, on this connection only.
    await client.execute("PRAGMA foreign_keys = ON");
    // Readers in other connections can run while one writer commits.
    await client.execute("PRAGMA journal_mode = WAL");
    await db.insert(events).values(set.events);
    await db.insert(availabilities).values(set.availabilities);

    const eventCount = await countRows(client, "events");
    const answerCount = await countRows(client, "availabilities");
    // A partial insert must not look like a successful reset.
    if (eventCount !== set.events.length || answerCount !== set.availabilities.length) {
      throw new Error(
        `E2E fixture counts mismatch: events ${eventCount}/${set.events.length}, answers ${answerCount}/${set.availabilities.length}`,
      );
    }
  } finally {
    client.close();
  }

  console.log(
    `E2E database reset: ${url} fixture=${set.name} events=${set.events.length} availabilities=${set.availabilities.length}`,
  );
  return set;
}

/**
 * Read `COUNT(*)` from one table.
 *
 * {@link resetE2eDatabase} uses this after insert. The table name is a
 * fixed literal from this file, not user input.
 *
 * @param client - Open libsql client pointed at the E2E file.
 * @param table - `events` or `availabilities`.
 * @returns Row count.
 */
async function countRows(
  client: ReturnType<typeof createClient>,
  table: "events" | "availabilities",
): Promise<number> {
  const result = await client.execute(`SELECT COUNT(*) AS n FROM ${table}`);
  const row = result.rows[0] as { n?: unknown } | undefined;
  return Number(row?.n ?? 0);
}
