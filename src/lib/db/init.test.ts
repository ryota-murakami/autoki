import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { createClient, type Client } from "@libsql/client";
import {
  ensureDb,
  initializeSchema,
  resetDbForTests,
  setDbClientForTests,
} from "./index";

const OLD_ANALYTICS_SQL = `
CREATE TABLE analytics_events (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  metadata TEXT,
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
    ]);
    assert.deepEqual(await analyticsIndexNames(client), [
      "analytics_events_created_at_idx",
      "analytics_events_path_idx",
      "analytics_events_type_idx",
      "analytics_events_visitor_id_idx",
    ]);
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
    ]);
  });
});
