import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "./schema";

let client: Client | null = null;
let db: LibSQLDatabase<typeof schema> | null = null;

/** Resolve libsql URL for local file or Turso remote. @example getDatabaseUrl() */
function getDatabaseUrl(): string {
  return process.env.TURSO_DATABASE_URL ?? "file:./data/autoki.db";
}

/** Singleton drizzle client; lazy-inits schema on first use. @example getDb() */
export function getDb(): LibSQLDatabase<typeof schema> {
  if (!db) {
    client = createClient({
      url: getDatabaseUrl(),
      authToken: process.env.TURSO_AUTH_TOKEN,
    });
    db = drizzle(client, { schema });
  }
  return db;
}

/**
 * Baseline tables and indexes that are safe on both empty and pre-migration DBs.
 *
 * New analytics columns are listed on `CREATE TABLE` for fresh installs, but
 * `IF NOT EXISTS` will not add them to an already-created table. Indexes that
 * reference those columns are created later by {@link initializeSchema}.
 */
const INIT_SQL = `
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  organizer_timezone TEXT NOT NULL,
  date_mode TEXT NOT NULL,
  range_start TEXT,
  range_end TEXT,
  specific_days TEXT,
  time_start INTEGER NOT NULL,
  time_end INTEGER NOT NULL,
  organizer_key TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS availabilities (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  slots TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS availabilities_event_id_idx ON availabilities(event_id);

CREATE TABLE IF NOT EXISTS analytics_events (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  metadata TEXT,
  visitor_id TEXT,
  path TEXT,
  referrer_host TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS analytics_events_type_idx ON analytics_events(type);
CREATE INDEX IF NOT EXISTS analytics_events_created_at_idx ON analytics_events(created_at);
`;

const ANALYTICS_ADDITIVE_COLUMNS: Array<[string, string]> = [
  ["visitor_id", "TEXT"],
  ["path", "TEXT"],
  ["referrer_host", "TEXT"],
];

const ANALYTICS_ADDITIVE_INDEXES = [
  "CREATE INDEX IF NOT EXISTS analytics_events_visitor_id_idx ON analytics_events(visitor_id)",
  "CREATE INDEX IF NOT EXISTS analytics_events_path_idx ON analytics_events(path)",
];

/**
 * True when a schema statement raced or was applied manually on Turso.
 *
 * @param error - libSQL / SQLite rejection from ALTER or CREATE INDEX.
 */
function isIgnorableSchemaError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /duplicate column name|already exists/i.test(message);
}

/**
 * Read current column names for one table.
 *
 * @param databaseClient - Live libSQL client.
 * @param table - SQLite table name (not user-provided).
 */
async function listColumnNames(
  databaseClient: Client,
  table: string,
): Promise<Set<string>> {
  const info = await databaseClient.execute(`PRAGMA table_info(${table})`);
  return new Set(
    info.rows.map((row) => {
      const named = row as unknown as { name?: unknown };
      return String(named.name ?? row[1] ?? "");
    }),
  );
}

/**
 * Add one analytics column when it is missing.
 *
 * Skips when {@link listColumnNames} already sees the column, and also
 * swallows "duplicate column name" so a manual Turso ALTER is not fatal.
 *
 * @param databaseClient - Live libSQL client from {@link getDb}.
 * @param column - Additive column name.
 * @param type - SQLite type fragment, e.g. `TEXT`.
 * @param existing - Column names from `PRAGMA table_info`.
 */
async function addAnalyticsColumn(
  databaseClient: Client,
  column: string,
  type: string,
  existing: Set<string>,
): Promise<void> {
  // Existing production DBs created before these columns skip the ALTER.
  if (existing.has(column)) {
    return;
  }

  try {
    await databaseClient.execute(
      `ALTER TABLE analytics_events ADD COLUMN ${column} ${type}`,
    );
  } catch (error) {
    // Prod may already have the column from a manual ALTER or a raced boot.
    if (!isIgnorableSchemaError(error)) {
      throw error;
    }
  }
}

/**
 * Bring an empty or pre-migration libSQL database up to the current schema.
 *
 * Column ALTERs run before indexes that reference those columns so a
 * production DB created before visitor_id / path / referrer_host does not
 * fail with `no such column`. Each step is idempotent. Called by
 * {@link ensureDb} on first use per process.
 *
 * @param databaseClient - Live libSQL client from {@link getDb} or a test.
 * @example
 * ```ts
 * await initializeSchema(client);
 * ```
 */
export async function initializeSchema(databaseClient: Client): Promise<void> {
  await databaseClient.executeMultiple(INIT_SQL);

  const names = await listColumnNames(databaseClient, "analytics_events");
  for (const [column, type] of ANALYTICS_ADDITIVE_COLUMNS) {
    await addAnalyticsColumn(databaseClient, column, type, names);
  }

  for (const sql of ANALYTICS_ADDITIVE_INDEXES) {
    try {
      await databaseClient.execute(sql);
    } catch (error) {
      // Manual prod indexes must not fail a later boot.
      if (!isIgnorableSchemaError(error)) {
        throw error;
      }
    }
  }
}

let initPromise: Promise<void> | null = null;

/**
 * Ensure tables exist before reads/writes; safe to call repeatedly.
 *
 * A rejected init is not cached: the next request retries so a warm
 * serverless instance can recover after a one-shot schema failure.
 *
 * @returns Drizzle client bound to the process-wide libSQL connection.
 * @example
 * ```ts
 * const db = await ensureDb();
 * ```
 */
export async function ensureDb(): Promise<LibSQLDatabase<typeof schema>> {
  const database = getDb();
  if (!initPromise) {
    initPromise = initializeSchema(client!).catch((error) => {
      // Drop the rejected promise so the next request can retry init.
      initPromise = null;
      throw error;
    });
  }
  await initPromise;
  return database;
}

/**
 * Drop cached client and init promise so tests can open a different database.
 *
 * Only used by unit tests. App callers of {@link ensureDb} never need this.
 */
export function resetDbForTests(): void {
  initPromise = null;
  if (client) {
    try {
      client.close();
    } catch {
      // Closing a client that never connected is fine.
    }
  }
  client = null;
  db = null;
}

/**
 * Inject a libSQL client so tests can exercise {@link ensureDb} retry.
 *
 * @param next - Client to reuse, or null to clear.
 */
export function setDbClientForTests(next: Client | null): void {
  initPromise = null;
  client = next;
  db = next ? drizzle(next, { schema }) : null;
}
