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
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS analytics_events_type_idx ON analytics_events(type);
CREATE INDEX IF NOT EXISTS analytics_events_created_at_idx ON analytics_events(created_at);
`;

let initPromise: Promise<void> | null = null;

/** Ensure tables exist before reads/writes; safe to call repeatedly. @example await ensureDb() */
export async function ensureDb(): Promise<LibSQLDatabase<typeof schema>> {
  const database = getDb();
  if (!initPromise) {
    initPromise = client!.executeMultiple(INIT_SQL).then(() => undefined);
  }
  await initPromise;
  return database;
}
