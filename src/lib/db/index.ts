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
CREATE INDEX IF NOT EXISTS analytics_events_visitor_id_idx ON analytics_events(visitor_id);
CREATE INDEX IF NOT EXISTS analytics_events_path_idx ON analytics_events(path);
`;

const ANALYTICS_ADDITIVE_COLUMNS: Array<[string, string]> = [
  ["visitor_id", "TEXT"],
  ["path", "TEXT"],
  ["referrer_host", "TEXT"],
];

/**
 * Add new analytics columns on existing Turso DBs without rebuilding the table.
 *
 * `CREATE TABLE IF NOT EXISTS` will not alter already-created tables, so
 * production must ALTER missing columns. Safe to call on every boot.
 *
 * @param databaseClient - Live libSQL client from {@link getDb}.
 */
async function migrateAnalyticsColumns(databaseClient: Client): Promise<void> {
  const info = await databaseClient.execute("PRAGMA table_info(analytics_events)");
  const names = new Set(
    info.rows.map((row) => {
      const named = row as unknown as { name?: unknown };
      return String(named.name ?? row[1] ?? "");
    }),
  );

  for (const [column, type] of ANALYTICS_ADDITIVE_COLUMNS) {
    // Existing production DBs created before these columns skip the ALTER.
    if (!names.has(column)) {
      await databaseClient.execute(
        `ALTER TABLE analytics_events ADD COLUMN ${column} ${type}`,
      );
    }
  }

  await databaseClient.execute(
    "CREATE INDEX IF NOT EXISTS analytics_events_visitor_id_idx ON analytics_events(visitor_id)",
  );
  await databaseClient.execute(
    "CREATE INDEX IF NOT EXISTS analytics_events_path_idx ON analytics_events(path)",
  );
}

let initPromise: Promise<void> | null = null;

/** Ensure tables exist before reads/writes; safe to call repeatedly. @example await ensureDb() */
export async function ensureDb(): Promise<LibSQLDatabase<typeof schema>> {
  const database = getDb();
  if (!initPromise) {
    initPromise = client!
      .executeMultiple(INIT_SQL)
      .then(() => migrateAnalyticsColumns(client!));
  }
  await initPromise;
  return database;
}
