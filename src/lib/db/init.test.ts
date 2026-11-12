import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { createClient, type Client } from "@libsql/client";
import {
  ensureDb,
  initializeSchema,
  resetDbForTests,
  setDbClientForTests,
} from "./index";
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
});
