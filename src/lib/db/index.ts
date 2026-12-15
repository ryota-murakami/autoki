import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { createClient as createRemoteClient, type Client } from "@libsql/client/http";
import type { LibSQLDatabase } from "drizzle-orm/libsql/driver-core";
import { drizzle } from "drizzle-orm/libsql/http";
import * as schema from "./schema";

const require = createRequire(import.meta.url);

type AppDatabase = LibSQLDatabase<typeof schema> & { $client: Client };

/**
 * Bump when {@link initializeSchema} grows a column or index.
 *
 * Stored in SQLite `user_version`. A cold instance that already sees this
 * value skips the CREATE / ALTER round trips.
 */
const SCHEMA_VERSION = 2;

let client: Client | null = null;
let db: AppDatabase | null = null;

/** Resolve libsql URL for local file or Turso remote. @example getDatabaseUrl() */
function getDatabaseUrl(): string {
  return process.env.TURSO_DATABASE_URL ?? "file:./data/autoki.db";
}

/**
 * True for Turso and any other remote libSQL URL.
 *
 * File URLs stay on the native client. `libsql:` is what Turso issues;
 * {@link createRemoteClient} turns it into HTTPS.
 *
 * @param url - `TURSO_DATABASE_URL` or the local file default.
 * @returns Whether {@link openDatabaseClient} should skip the native addon.
 */
function isRemoteDatabaseUrl(url: string): boolean {
  return url.startsWith("libsql:") || url.startsWith("https:") || url.startsWith("http:");
}

/**
 * Open the native client for a file or `:memory:` database.
 *
 * Production never calls this. The require stays inside the function so a
 * cold Vercel instance does not dlopen the 9MB `libsql` addon while serving
 * `/e/[id]`.
 *
 * @param url - `file:` URL.
 * @returns A libSQL client bound to that file.
 */
function createLocalClient(url: string): Client {
  // libsql creates the file and not its parent. A clean checkout has no data/.
  // Remote Turso never calls this function.
  const filePath = url.replace(/^file:\/\//, "").replace(/^file:/, "");
  mkdirSync(dirname(filePath), { recursive: true });
  const { createClient } = require("@libsql/client") as typeof import("@libsql/client");
  return createClient({
    url,
    authToken: process.env.TURSO_AUTH_TOKEN,
  });
}

/**
 * Open HTTP for Turso and the native driver for a local file.
 *
 * {@link getDb} calls this once per process. The HTTP driver is what a
 * share-page cold start evaluates.
 *
 * @param url - Database URL from the environment, or the local file default.
 * @returns A libSQL client. No network yet.
 */
function openDatabaseClient(url: string): Client {
  // Remote Turso. The native addon is not loaded on this path.
  if (isRemoteDatabaseUrl(url)) {
    return createRemoteClient({
      url,
      authToken: process.env.TURSO_AUTH_TOKEN,
    });
  }
  return createLocalClient(url);
}

/** Singleton drizzle client; schema check is deferred to {@link ensureDb}. @example getDb() */
export function getDb(): AppDatabase {
  if (!db) {
    client = openDatabaseClient(getDatabaseUrl());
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
  excluded_days TEXT,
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
  // Null means the whole range is included. Old rows stay that way.
  ["excluded_days", "TEXT"],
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
 * never 500s with `no such column`. Each step is idempotent. Stamps
 * `PRAGMA user_version` so the next cold start can skip this work.
 * {@link applySchemaIfNeeded} calls it when the stamp is behind.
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

  // Readers treat this value as "columns and indexes above are in place".
  // A host that rejects the stamp still has the tables. The next boot runs
  // this function again; every statement above is idempotent.
  try {
    await databaseClient.execute(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  } catch (error) {
    // Keep the request alive. The next cold start repeats the idempotent init.
    void error;
  }
}

/**
 * Read the schema stamp. `0` means this process has never stamped the file.
 *
 * @param databaseClient - Live libSQL client.
 * @returns SQLite `user_version`, or `0` when the row is missing.
 */
async function readSchemaVersion(databaseClient: Client): Promise<number> {
  try {
    const info = await databaseClient.execute("PRAGMA user_version");
    const row = info.rows[0] as unknown as { user_version?: unknown } | undefined;
    // libsql names the column. The index fallback is for a positional row.
    /* v8 ignore next */
    const raw = row?.user_version ?? (info.rows[0] as unknown as unknown[] | undefined)?.[0] ?? 0;
    return Number(raw);
  } catch {
    // A host that rejects the pragma is treated as unstamped, then init runs.
    return 0;
  }
}

/**
 * Run {@link initializeSchema} only when the database is behind {@link SCHEMA_VERSION}.
 *
 * {@link ensureDb} calls this on the first request of a cold instance.
 * A current Turso database costs one `PRAGMA user_version` round trip
 * instead of the CREATE / PRAGMA table_info / CREATE INDEX sequence.
 * The build script calls it too, so production is usually already current
 * before the new deployment receives traffic.
 *
 * @param databaseClient - Live libSQL client.
 * @returns `current` when the stamp matches, `migrated` after a catch-up.
 * @example
 * ```ts
 * await applySchemaIfNeeded(client);
 * ```
 */
export async function applySchemaIfNeeded(
  databaseClient: Client,
): Promise<"current" | "migrated"> {
  const version = await readSchemaVersion(databaseClient);
  // Already migrated. Do not open another round trip for CREATE TABLE.
  if (version >= SCHEMA_VERSION) return "current";
  await initializeSchema(databaseClient);
  return "migrated";
}

/**
 * Remote Turso URL to migrate during a Vercel build, or null to skip.
 *
 * The build script calls this. Local `pnpm build` and E2E leave
 * `VERCEL` unset, so they never open the production database. A file URL
 * on Vercel is not Turso and is skipped too. A build that has the URL but
 * no auth token is skipped as well, so the deploy is not failed by a 401.
 *
 * @returns The remote URL, or null when this process must not migrate.
 * @example
 * ```ts
 * remoteSchemaTarget();
 * ```
 */
export function remoteSchemaTarget(): string | null {
  // Only the Vercel build should touch the shared Turso database.
  if (process.env.VERCEL !== "1") return null;
  const url = process.env.TURSO_DATABASE_URL ?? "";
  if (!isRemoteDatabaseUrl(url)) return null;
  // No token means the build cannot authenticate. The first request still
  // runs the idempotent init.
  if (!process.env.TURSO_AUTH_TOKEN) return null;
  return url;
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
      // One pragma when the stamp matches. Full init only on an old database.
      await applySchemaIfNeeded(client!);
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
