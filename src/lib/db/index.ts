import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "./schema";

type AppDatabase = LibSQLDatabase<typeof schema> & { $client: Client };

let client: Client | null = null;
let db: AppDatabase | null = null;

/** Resolve libsql URL for local file or Turso remote. @example getDatabaseUrl() */
function getDatabaseUrl(): string {
  return process.env.TURSO_DATABASE_URL ?? "file:./data/autoki.db";
}

/** Singleton drizzle client; lazy-inits schema on first use. @example getDb() */
export function getDb(): AppDatabase {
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
  slot_duration_minutes INTEGER,
  time_start_minutes INTEGER,
  time_end_minutes INTEGER,
  specific_datetimes TEXT,
  organizer_key TEXT NOT NULL,
  confirmed_slot TEXT,
  added_slots TEXT,
  removed_slots TEXT,
  allow_maybe INTEGER,
  idempotency_key TEXT,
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
  created_at TEXT NOT NULL,
  ua_class TEXT,
  internal INTEGER,
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  ref TEXT,
  language TEXT,
  country TEXT
);

CREATE INDEX IF NOT EXISTS analytics_events_type_idx ON analytics_events(type);
CREATE INDEX IF NOT EXISTS analytics_events_created_at_idx ON analytics_events(created_at);
`;

const EVENTS_ADDITIVE_COLUMNS: Array<[string, string]> = [
  ["slot_duration_minutes", "INTEGER"],
  ["time_start_minutes", "INTEGER"],
  ["time_end_minutes", "INTEGER"],
  ["specific_datetimes", "TEXT"],
  ["confirmed_slot", "TEXT"],
  ["added_slots", "TEXT"],
  ["removed_slots", "TEXT"],
  // Null on rows that predate the column. Readers treat null as maybe allowed.
  ["allow_maybe", "INTEGER"],
  // Null on older rows and on creates that did not send a key.
  ["idempotency_key", "TEXT"],
];

const EVENTS_ADDITIVE_INDEXES = [
  "CREATE UNIQUE INDEX IF NOT EXISTS events_idempotency_key_idx ON events(idempotency_key)",
];

const ANALYTICS_ADDITIVE_COLUMNS: Array<[string, string]> = [
  ["visitor_id", "TEXT"],
  ["path", "TEXT"],
  ["referrer_host", "TEXT"],
  ["ua_class", "TEXT"],
  ["internal", "INTEGER"],
  ["utm_source", "TEXT"],
  ["utm_medium", "TEXT"],
  ["utm_campaign", "TEXT"],
  ["ref", "TEXT"],
  ["language", "TEXT"],
  ["country", "TEXT"],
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
      // libsql table_info rows always include `.name`. The index fallbacks
      // exist for a driver that returns a positional array instead.
      /* v8 ignore next */
      return String(named.name ?? row[1] ?? "");
    }),
  );
}

/**
 * Add one column when it is missing.
 *
 * Skips when {@link listColumnNames} already sees the column, and also
 * swallows "duplicate column name" so a manual Turso ALTER is not fatal.
 *
 * @param databaseClient - Live libSQL client from {@link getDb}.
 * @param table - SQLite table name (not user-provided).
 * @param column - Additive column name.
 * @param type - SQLite type fragment, e.g. `TEXT`.
 * @param existing - Column names from `PRAGMA table_info`.
 */
async function addMissingColumn(
  databaseClient: Client,
  table: string,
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
      `ALTER TABLE ${table} ADD COLUMN ${column} ${type}`,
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
 * `CREATE TABLE IF NOT EXISTS` cannot add columns to an already-created
 * production table. Event duration / minute / datetime / confirmed-slot /
 * slot-edit / allow-maybe / idempotency-key columns and analytics visitor columns are therefore ALTERed after CREATE, and
 * indexes that reference new columns run last so a warm Turso instance
 * never 500s with `no such column`. Each step is idempotent. Called by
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

  // Events first: later reads of generateSlotKeys depend on these columns
  // existing (NULL on old rows) before any SELECT through Drizzle.
  const eventNames = await listColumnNames(databaseClient, "events");
  for (const [column, type] of EVENTS_ADDITIVE_COLUMNS) {
    await addMissingColumn(
      databaseClient,
      "events",
      column,
      type,
      eventNames,
    );
  }

  // The unique lookup needs the column first. Multiple NULLs stay allowed.
  for (const sql of EVENTS_ADDITIVE_INDEXES) {
    try {
      await databaseClient.execute(sql);
    } catch (error) {
      if (!isIgnorableSchemaError(error)) {
        throw error;
      }
    }
  }

  const names = await listColumnNames(databaseClient, "analytics_events");
  for (const [column, type] of ANALYTICS_ADDITIVE_COLUMNS) {
    await addMissingColumn(
      databaseClient,
      "analytics_events",
      column,
      type,
      names,
    );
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
export async function ensureDb(): Promise<AppDatabase> {
  const database = getDb();
  if (!initPromise) {
    initPromise = (async () => {
      const url = process.env.TURSO_DATABASE_URL ?? "";
      // Shard workers share one libsql file. Wait out a writer instead of
      // failing the request. Remote Turso does not use this file URL.
      if (url.includes("/data/e2e")) {
        await client!.execute("PRAGMA busy_timeout = 5000");
      }
      await initializeSchema(client!);
    })().catch((error) => {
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
