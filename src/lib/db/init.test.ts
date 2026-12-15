import assert from "node:assert/strict";
import { afterEach, describe, it } from "vitest";
import { createClient, type Client } from "@libsql/client";
import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getTableConfig } from "drizzle-orm/sqlite-core";
import {
  applySchemaIfNeeded,
  ensureDb,
  getDb,
  initializeSchema,
  remoteSchemaTarget,
  resetDbForTests,
  setDbClientForTests,
} from "./index";
import { availabilities } from "./schema";
import { eventAllowsMaybe } from "../availability";
import { generateSlotKeys } from "../slots";

const OLD_ANALYTICS_SQL = `
CREATE TABLE analytics_events (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  metadata TEXT,
  created_at TEXT NOT NULL
);
`;

const OLD_EVENTS_SQL = `
CREATE TABLE events (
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
`;

async function analyticsColumnNames(client: Client): Promise<string[]> {
  const info = await client.execute("PRAGMA table_info(analytics_events)");
  return info.rows.map((row) => {
    const named = row as unknown as { name?: unknown };
    return String(named.name ?? row[1] ?? "");
  });
}

async function analyticsIndexNames(client: Client): Promise<string[]> {
  const result = await client.execute(
    "SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'analytics_events' ORDER BY name",
  );
  return result.rows
    .map((row) => String((row as { name?: unknown }).name ?? row[0] ?? ""))
    .filter((name) => !name.startsWith("sqlite_autoindex_"));
}

describe("initializeSchema", () => {
  it("adds visitor_id, path, and referrer_host on a pre-migration analytics_events table so existing prod DBs boot", async () => {
    // Arrange — schema as shipped before the analytics/SEO PR
    const client = createClient({ url: ":memory:" });
    await client.execute(OLD_ANALYTICS_SQL);

    // Act
    await initializeSchema(client);

    // Assert — ALTER appends the three columns after created_at
    assert.deepEqual(await analyticsColumnNames(client), [
      "id",
      "type",
      "metadata",
      "created_at",
      "visitor_id",
      "path",
      "referrer_host",
      "ua_class",
      "internal",
      "utm_source",
      "utm_medium",
      "utm_campaign",
      "ref",
      "language",
      "country",
    ]);
    assert.deepEqual(await analyticsIndexNames(client), [
      "analytics_events_created_at_idx",
      "analytics_events_path_idx",
      "analytics_events_type_idx",
      "analytics_events_visitor_id_idx",
    ]);

    await client.execute({
      sql: "INSERT INTO analytics_events (id, type, visitor_id, path, referrer_host, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      args: [
        "evt_old",
        "page_view",
        "visitor-aaaaaaaaaaaa",
        "/e/8qGAa9iM_X",
        "t.co",
        "2026-10-17T00:00:00.000Z",
      ],
    });
    const inserted = await client.execute(
      "SELECT visitor_id, path, referrer_host FROM analytics_events WHERE id = 'evt_old'",
    );
    const row = inserted.rows[0] as {
      visitor_id?: unknown;
      path?: unknown;
      referrer_host?: unknown;
    };
    assert.equal(row.visitor_id, "visitor-aaaaaaaaaaaa");
    assert.equal(row.path, "/e/8qGAa9iM_X");
    assert.equal(row.referrer_host, "t.co");
    client.close();
  });

  it("does not fail when visitor_id, path, referrer_host and their indexes already exist", async () => {
    // Arrange — matches prod Turso after the columns/indexes were added manually
    const client = createClient({ url: ":memory:" });
    await client.execute(OLD_ANALYTICS_SQL);
    await client.execute(
      "ALTER TABLE analytics_events ADD COLUMN visitor_id TEXT",
    );
    await client.execute("ALTER TABLE analytics_events ADD COLUMN path TEXT");
    await client.execute(
      "ALTER TABLE analytics_events ADD COLUMN referrer_host TEXT",
    );
    await client.execute(
      "CREATE INDEX analytics_events_visitor_id_idx ON analytics_events(visitor_id)",
    );
    await client.execute(
      "CREATE INDEX analytics_events_path_idx ON analytics_events(path)",
    );

    // Act
    await initializeSchema(client);

    // Assert
    assert.deepEqual(await analyticsColumnNames(client), [
      "id",
      "type",
      "metadata",
      "created_at",
      "visitor_id",
      "path",
      "referrer_host",
      "ua_class",
      "internal",
      "utm_source",
      "utm_medium",
      "utm_campaign",
      "ref",
      "language",
      "country",
    ]);
    assert.deepEqual(await analyticsIndexNames(client), [
      "analytics_events_created_at_idx",
      "analytics_events_path_idx",
      "analytics_events_type_idx",
      "analytics_events_visitor_id_idx",
    ]);

    // A second boot must not throw once the new columns exist.
    await initializeSchema(client);
    client.close();
  });
});

describe("initializeSchema events columns", () => {
  it("adds duration and datetime columns on a pre-migration events table so prod Turso keeps serving old rows", async () => {
    // Arrange — schema as shipped before slot-duration / individual datetimes
    const client = createClient({ url: ":memory:" });
    await client.execute(OLD_EVENTS_SQL);
    await client.execute({
      sql: `INSERT INTO events (id, title, organizer_timezone, date_mode, range_start, range_end, specific_days, time_start, time_end, organizer_key, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        "oldEvent01",
        "既存イベント",
        "Asia/Tokyo",
        "range",
        "2026-10-19",
        "2026-10-19",
        null,
        9,
        11,
        "secret-key-old-1",
        "2026-10-17T00:00:00.000Z",
      ],
    });

    // Act
    await initializeSchema(client);

    // Assert — ALTER appends the four new columns
    const info = await client.execute("PRAGMA table_info(events)");
    const names = info.rows.map((row) =>
      String((row as { name?: unknown }).name ?? row[1] ?? ""),
    );
    for (const column of [
      "slot_duration_minutes",
      "time_start_minutes",
      "time_end_minutes",
      "specific_datetimes",
      "confirmed_slot",
      "added_slots",
      "removed_slots",
      "allow_maybe",
      "idempotency_key",
      "excluded_days",
    ]) {
      assert.equal(names.includes(column), true, `missing ${column}`);
    }

    const selected = await client.execute(
      "SELECT slot_duration_minutes, time_start_minutes, specific_datetimes, time_start, time_end FROM events WHERE id = 'oldEvent01'",
    );
    const row = selected.rows[0] as {
      slot_duration_minutes?: unknown;
      time_start_minutes?: unknown;
      specific_datetimes?: unknown;
      time_start?: unknown;
      time_end?: unknown;
    };
    assert.equal(row.slot_duration_minutes, null);
    assert.equal(row.time_start_minutes, null);
    assert.equal(row.specific_datetimes, null);
    const edits = await client.execute(
      "SELECT added_slots, removed_slots FROM events WHERE id = 'oldEvent01'",
    );
    const editRow = edits.rows[0] as {
      added_slots?: unknown;
      removed_slots?: unknown;
    };
    assert.equal(editRow.added_slots, null);
    assert.equal(editRow.removed_slots, null);
    const maybeColumn = await client.execute(
      "SELECT allow_maybe FROM events WHERE id = 'oldEvent01'",
    );
    // Null is the pre-migration value. Readers still allow たぶん.
    assert.equal(
      (maybeColumn.rows[0] as { allow_maybe?: unknown }).allow_maybe,
      null,
    );
    const idempotencyColumn = await client.execute(
      "SELECT idempotency_key FROM events WHERE id = 'oldEvent01'",
    );
    assert.equal(
      (idempotencyColumn.rows[0] as { idempotency_key?: unknown }).idempotency_key,
      null,
    );
    const excludedColumn = await client.execute(
      "SELECT excluded_days FROM events WHERE id = 'oldEvent01'",
    );
    // Null keeps the whole range. Rows from before the column stay included.
    assert.equal(
      (excludedColumn.rows[0] as { excluded_days?: unknown }).excluded_days,
      null,
    );
    const idempotencyIndex = await client.execute(
      "SELECT sql FROM sqlite_master WHERE name = 'events_idempotency_key_idx'",
    );
    assert.match(
      String((idempotencyIndex.rows[0] as { sql?: unknown } | undefined)?.sql ?? ""),
      /unique/i,
    );
    assert.equal(eventAllowsMaybe(null, "range"), true);
    assert.equal(eventAllowsMaybe(0, "range"), false);
    assert.equal(eventAllowsMaybe(1, "range"), true);
    assert.equal(eventAllowsMaybe(0, "fixed"), true);

    const keys = generateSlotKeys({
      organizerTimezone: "Asia/Tokyo",
      dateMode: "range",
      rangeStart: "2026-10-19",
      rangeEnd: "2026-10-19",
      timeStart: Number(row.time_start),
      timeEnd: Number(row.time_end),
      slotDurationMinutes: row.slot_duration_minutes as number | null,
      timeStartMinutes: row.time_start_minutes as number | null,
      specificDatetimes: row.specific_datetimes as string | null,
    });
    assert.deepEqual(keys, ["2026-10-19T09", "2026-10-19T10"]);

    await client.execute({
      sql: `INSERT INTO events (id, title, organizer_timezone, date_mode, range_start, range_end, specific_days, time_start, time_end, slot_duration_minutes, time_start_minutes, time_end_minutes, specific_datetimes, organizer_key, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        "newEvent01",
        "新イベント",
        "Asia/Tokyo",
        "datetimes",
        null,
        null,
        null,
        0,
        24,
        60,
        null,
        null,
        JSON.stringify(["2026-10-19T14:00"]),
        "secret-key-new-1",
        "2026-10-17T00:00:00.000Z",
      ],
    });
    const inserted = await client.execute(
      "SELECT specific_datetimes FROM events WHERE id = 'newEvent01'",
    );
    assert.equal(
      (inserted.rows[0] as { specific_datetimes?: unknown }).specific_datetimes,
      '["2026-10-19T14:00"]',
    );
    client.close();
  });

  it("does not fail when event duration columns already exist", async () => {
    // Arrange
    const client = createClient({ url: ":memory:" });
    await client.execute(OLD_EVENTS_SQL);
    await client.execute(
      "ALTER TABLE events ADD COLUMN slot_duration_minutes INTEGER",
    );
    await client.execute(
      "ALTER TABLE events ADD COLUMN time_start_minutes INTEGER",
    );
    await client.execute(
      "ALTER TABLE events ADD COLUMN time_end_minutes INTEGER",
    );
    await client.execute(
      "ALTER TABLE events ADD COLUMN specific_datetimes TEXT",
    );

    // Act / Assert
    await initializeSchema(client);
    client.close();
  });
});

describe("ensureDb", () => {
  afterEach(() => {
    resetDbForTests();
  });

  it("retries schema init after a failed first attempt so a warm instance recovers", async () => {
    // Arrange
    const inner = createClient({ url: ":memory:" });
    let shouldFail = true;
    const flaky = new Proxy(inner, {
      get(target, prop, receiver) {
        // First executeMultiple rejects; later calls use the real client.
        if (prop === "executeMultiple" && shouldFail) {
          shouldFail = false;
          return async () => {
            throw new Error("simulated init failure");
          };
        }
        const value = Reflect.get(target, prop, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    }) as Client;
    setDbClientForTests(flaky);

    // Act
    await assert.rejects(() => ensureDb(), /simulated init failure/);
    await ensureDb();

    // Assert
    assert.deepEqual(await analyticsColumnNames(inner), [
      "id",
      "type",
      "metadata",
      "visitor_id",
      "path",
      "referrer_host",
      "created_at",
      "ua_class",
      "internal",
      "utm_source",
      "utm_medium",
      "utm_campaign",
      "ref",
      "language",
      "country",
    ]);
  });

  it("opens the file named by TURSO_DATABASE_URL and waits on an e2e shard file", async () => {
    // Arrange
    const dir = mkdtempSync(join(tmpdir(), "autoki-db-"));
    mkdirSync(join(dir, "data"), { recursive: true });
    const previous = process.env.TURSO_DATABASE_URL;
    process.env.TURSO_DATABASE_URL = `file:${join(dir, "data", "e2e-unit.db")}`;
    resetDbForTests();

    try {
      // Act
      const db = getDb();
      await ensureDb();
      const timeout = await db.$client.execute("PRAGMA busy_timeout");

      // Assert — shard files share one database, so a writer gets five seconds
      assert.equal(Number(timeout.rows[0]?.[0] ?? timeout.rows[0]?.busy_timeout), 5000);
    } finally {
      resetDbForTests();
      if (previous === undefined) delete process.env.TURSO_DATABASE_URL;
      else process.env.TURSO_DATABASE_URL = previous;
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("opens a local database when its directory does not exist yet", async () => {
    // Arrange — a clean checkout has no data/ directory
    const dir = mkdtempSync(join(tmpdir(), "autoki-db-"));
    const file = join(dir, "missing", "clean.db");
    const previous = process.env.TURSO_DATABASE_URL;
    process.env.TURSO_DATABASE_URL = `file:${file}`;
    resetDbForTests();

    try {
      // Act
      const db = getDb();
      await ensureDb();

      // Assert
      assert.equal(existsSync(file), true);
      assert.equal((db.$client as { protocol?: string }).protocol, "file");
    } finally {
      resetDbForTests();
      if (previous === undefined) delete process.env.TURSO_DATABASE_URL;
      else process.env.TURSO_DATABASE_URL = previous;
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("uses the local file when no Turso URL is set", async () => {
    // Arrange
    const previous = process.env.TURSO_DATABASE_URL;
    delete process.env.TURSO_DATABASE_URL;
    resetDbForTests();

    try {
      // Act
      const db = getDb();
      await ensureDb();
      const tables = await db.$client.execute(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'events'",
      );

      // Assert
      assert.equal(String(tables.rows[0]?.[0] ?? (tables.rows[0] as { name?: string }).name), "events");
      assert.equal((db.$client as { protocol?: string }).protocol, "file");
    } finally {
      resetDbForTests();
      if (previous === undefined) delete process.env.TURSO_DATABASE_URL;
      else process.env.TURSO_DATABASE_URL = previous;
      rmSync("data/autoki.db", { force: true });
    }
  });

  it("still drops the cached client when close throws", () => {
    // Arrange
    const inner = createClient({ url: ":memory:" });
    const client = new Proxy(inner, {
      get(target, prop, receiver) {
        if (prop === "close") {
          return () => {
            throw new Error("already closed");
          };
        }
        const value = Reflect.get(target, prop, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    }) as Client;
    setDbClientForTests(client);

    // Act / Assert — the next test can open a different database
    resetDbForTests();
    setDbClientForTests(null);
    const opened: unknown = getDb();
    assert.equal(opened === client, false);
    resetDbForTests();
  });
});

describe("schema version gate", () => {
  afterEach(() => {
    resetDbForTests();
  });

  it("records the schema version so the next boot does not create tables again", async () => {
    // Arrange
    const client = createClient({ url: ":memory:" });

    // Act
    const first = await applySchemaIfNeeded(client);
    const second = await applySchemaIfNeeded(client);
    const version = await client.execute("PRAGMA user_version");

    // Assert — a current database is one pragma, not another CREATE TABLE
    assert.equal(first, "migrated");
    assert.equal(second, "current");
    assert.equal(
      Number((version.rows[0] as unknown as { user_version: number }).user_version),
      2,
    );
    client.close();
  });

  it("creates the tables when the schema version cannot be read", async () => {
    // Arrange — the version pragma is rejected once, then the real client runs
    const inner = createClient({ url: ":memory:" });
    let versionReads = 0;
    const client = new Proxy(inner, {
      get(target, prop, receiver) {
        if (prop === "execute") {
          return async (statement: Parameters<Client["execute"]>[0]) => {
            const sql =
              typeof statement === "string" ? statement : (statement as { sql: string }).sql;
            if (sql === "PRAGMA user_version") {
              versionReads += 1;
              // The first read is the gate. Later reads belong to the test.
              if (versionReads === 1) throw new Error("pragma rejected");
            }
            return target.execute(statement);
          };
        }
        const value = Reflect.get(target, prop, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    }) as Client;

    // Act
    const result = await applySchemaIfNeeded(client);
    const tables = await inner.execute(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'events'",
    );

    // Assert — a rejected pragma still leaves a usable events table
    assert.equal(result, "migrated");
    assert.equal(tables.rows.length, 1);
    inner.close();
  });

  it("leaves the tables in place when the schema version cannot be stamped", async () => {
    // Arrange — the stamp write is the only statement that fails
    const inner = createClient({ url: ":memory:" });
    const client = new Proxy(inner, {
      get(target, prop, receiver) {
        if (prop === "execute") {
          return async (statement: Parameters<Client["execute"]>[0]) => {
            const sql =
              typeof statement === "string" ? statement : (statement as { sql: string }).sql;
            if (sql.startsWith("PRAGMA user_version =")) {
              throw new Error("stamp rejected");
            }
            return target.execute(statement);
          };
        }
        const value = Reflect.get(target, prop, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    }) as Client;

    // Act
    await initializeSchema(client);
    const tables = await inner.execute(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'events'",
    );

    // Assert
    assert.equal(tables.rows.length, 1);
    inner.close();
  });

  it("does not run CREATE TABLE when a cold instance finds the schema version already current", async () => {
    // Arrange — the build migration already stamped this database
    const inner = createClient({ url: ":memory:" });
    await initializeSchema(inner);
    const calls: string[] = [];
    const client = new Proxy(inner, {
      get(target, prop, receiver) {
        if (prop === "execute") {
          return async (statement: Parameters<Client["execute"]>[0]) => {
            const sql = typeof statement === "string" ? statement : (statement as { sql: string }).sql;
            calls.push(sql);
            return target.execute(statement);
          };
        }
        if (prop === "executeMultiple") {
          return async () => {
            throw new Error("schema sql should not run");
          };
        }
        const value = Reflect.get(target, prop, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    }) as Client;
    setDbClientForTests(client);

    // Act
    await ensureDb();

    // Assert
    assert.deepEqual(calls, ["PRAGMA user_version"]);
  });

  it("opens a Turso URL with the HTTP driver so a cold start does not load the native addon", () => {
    // Arrange
    const previousUrl = process.env.TURSO_DATABASE_URL;
    const previousToken = process.env.TURSO_AUTH_TOKEN;
    process.env.TURSO_DATABASE_URL = "libsql://autoki-test.turso.io";
    process.env.TURSO_AUTH_TOKEN = "test-token";
    resetDbForTests();

    try {
      // Act
      const db = getDb();

      // Assert
      assert.equal((db.$client as { protocol?: string }).protocol, "http");
    } finally {
      resetDbForTests();
      if (previousUrl === undefined) delete process.env.TURSO_DATABASE_URL;
      else process.env.TURSO_DATABASE_URL = previousUrl;
      if (previousToken === undefined) delete process.env.TURSO_AUTH_TOKEN;
      else process.env.TURSO_AUTH_TOKEN = previousToken;
    }
  });

  it("migrates only a remote database during a Vercel build", () => {
    // Arrange
    const previousVercel = process.env.VERCEL;
    const previousUrl = process.env.TURSO_DATABASE_URL;
    const previousToken = process.env.TURSO_AUTH_TOKEN;
    process.env.VERCEL = "1";
    process.env.TURSO_AUTH_TOKEN = "test-token";
    process.env.TURSO_DATABASE_URL = "libsql://autoki-test.turso.io";

    try {
      // Act
      const libsql = remoteSchemaTarget();
      process.env.TURSO_DATABASE_URL = "https://autoki-test.turso.io";
      const https = remoteSchemaTarget();
      process.env.TURSO_DATABASE_URL = "http://127.0.0.1:8080";
      const http = remoteSchemaTarget();
      process.env.TURSO_DATABASE_URL = "file:./data/autoki.db";
      const file = remoteSchemaTarget();
      delete process.env.TURSO_DATABASE_URL;
      const missing = remoteSchemaTarget();
      delete process.env.VERCEL;
      process.env.TURSO_DATABASE_URL = "libsql://autoki-test.turso.io";
      const localBuild = remoteSchemaTarget();
      process.env.VERCEL = "1";
      delete process.env.TURSO_AUTH_TOKEN;
      const noToken = remoteSchemaTarget();

      // Assert
      assert.equal(libsql, "libsql://autoki-test.turso.io");
      assert.equal(https, "https://autoki-test.turso.io");
      assert.equal(http, "http://127.0.0.1:8080");
      assert.equal(file, null);
      assert.equal(missing, null);
      assert.equal(localBuild, null);
      assert.equal(noToken, null);
    } finally {
      if (previousVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = previousVercel;
      if (previousUrl === undefined) delete process.env.TURSO_DATABASE_URL;
      else process.env.TURSO_DATABASE_URL = previousUrl;
      if (previousToken === undefined) delete process.env.TURSO_AUTH_TOKEN;
      else process.env.TURSO_AUTH_TOKEN = previousToken;
    }
  });
});

describe("initializeSchema races", () => {
  it("treats a duplicate-column ALTER as already migrated", async () => {
    // Arrange — an old events table still needs the additive columns
    const inner = createClient({ url: ":memory:" });
    await inner.execute(OLD_EVENTS_SQL);
    let raced = false;
    const client = new Proxy(inner, {
      get(target, prop, receiver) {
        if (prop === "execute") {
          return async (statement: Parameters<Client["execute"]>[0]) => {
            const sql = typeof statement === "string" ? statement : (statement as { sql: string }).sql;
            if (!raced && sql.startsWith("ALTER TABLE")) {
              raced = true;
              await target.execute(statement);
              return target.execute(statement);
            }
            // A raced CREATE INDEX reports "already exists", sometimes as a string.
            if (sql.startsWith("CREATE UNIQUE INDEX")) throw "already exists";
            if (sql.startsWith("CREATE INDEX")) throw new Error("index already exists");
            return target.execute(statement);
          };
        }
        const value = Reflect.get(target, prop, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    }) as Client;

    // Act / Assert
    await initializeSchema(client);
    assert.equal(raced, true);
    client.close();
  });

  it("stops boot when a schema change fails for a reason other than a duplicate", async () => {
    // Arrange — the old table is missing the columns, so ALTER runs
    const inner = createClient({ url: ":memory:" });
    await inner.execute(OLD_EVENTS_SQL);
    const client = new Proxy(inner, {
      get(target, prop, receiver) {
        if (prop === "execute") {
          return async (statement: Parameters<Client["execute"]>[0]) => {
            const sql = typeof statement === "string" ? statement : (statement as { sql: string }).sql;
            if (sql.startsWith("ALTER TABLE")) throw new Error("disk I/O error");
            return target.execute(statement);
          };
        }
        const value = Reflect.get(target, prop, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    }) as Client;

    // Act / Assert
    await assert.rejects(() => initializeSchema(client), /disk I\/O error/);
    client.close();
  });

  it("stops boot when creating an index fails after the columns are in place", async () => {
    // Arrange
    const inner = createClient({ url: ":memory:" });
    await inner.execute(OLD_EVENTS_SQL);
    const client = new Proxy(inner, {
      get(target, prop, receiver) {
        if (prop === "execute") {
          return async (statement: Parameters<Client["execute"]>[0]) => {
            const sql = typeof statement === "string" ? statement : (statement as { sql: string }).sql;
            if (sql.startsWith("CREATE UNIQUE INDEX")) throw new Error("disk I/O error");
            return target.execute(statement);
          };
        }
        const value = Reflect.get(target, prop, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    }) as Client;

    // Act / Assert — the events index fails before analytics indexes run
    await assert.rejects(() => initializeSchema(client), /disk I\/O error/);
    client.close();
  });

  it("stops boot when an analytics index cannot be created", async () => {
    // Arrange — event columns and the events index succeed
    const inner = createClient({ url: ":memory:" });
    await inner.execute(OLD_EVENTS_SQL);
    const client = new Proxy(inner, {
      get(target, prop, receiver) {
        if (prop === "execute") {
          return async (statement: Parameters<Client["execute"]>[0]) => {
            const sql = typeof statement === "string" ? statement : (statement as { sql: string }).sql;
            if (sql.includes("analytics_events_visitor_id_idx")) {
              throw new Error("disk I/O error");
            }
            return target.execute(statement);
          };
        }
        const value = Reflect.get(target, prop, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    }) as Client;

    // Act / Assert
    await assert.rejects(() => initializeSchema(client), /disk I\/O error/);
    client.close();
  });
});

describe("schema relations", () => {
  it("points an availability row at its event", () => {
    // Arrange / Act
    const config = getTableConfig(availabilities);

    // Assert
    assert.equal(config.foreignKeys.length, 1);
    const reference = config.foreignKeys[0]?.reference();
    assert.equal(reference?.columns[0]?.name, "event_id");
    assert.equal(reference?.foreignColumns[0]?.name, "id");
  });
});
