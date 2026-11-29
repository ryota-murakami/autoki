import assert from "node:assert/strict";
import { afterEach, describe, it } from "vitest";
import { createClient, type Client } from "@libsql/client";
import { NextRequest } from "next/server";
import { POST as createEvent } from "@/app/api/events/route";
import { ensureDb, resetDbForTests, setDbClientForTests } from "@/lib/db";
import {
  CREATE_IDEMPOTENCY_WINDOW_MS,
  isFreshIdempotency,
  readIdempotencyKey,
} from "@/lib/create-idempotency";
import { resetRateLimitsForTests } from "@/lib/rate-limit";
import { addCalendarDays, calendarDateInTimeZone } from "@/lib/slots";

const rangeStart = addCalendarDays(calendarDateInTimeZone("Asia/Tokyo"), 10);
const rangeEnd = addCalendarDays(rangeStart, 1);
const KEY = "11111111-1111-4111-8111-111111111111";
const OTHER_KEY = "22222222-2222-4222-8222-222222222222";

function jsonRequest(body: unknown, ip: string): NextRequest {
  return new NextRequest("http://localhost/api/events", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
}

function scheduleBody(idempotencyKey?: string) {
  return {
    title: "二重送信の確認",
    organizerTimezone: "Asia/Tokyo",
    dateMode: "range",
    rangeStart,
    rangeEnd,
    timeStartMinutes: 10 * 60,
    timeEndMinutes: 12 * 60,
    slotDurationMinutes: 60,
    ...(idempotencyKey ? { idempotencyKey } : {}),
  };
}

type Created = { id: string; organizerKey: string; createdPath: string };

async function eventCount(client: Client): Promise<number> {
  const result = await client.execute("SELECT COUNT(*) AS n FROM events");
  return Number((result.rows[0] as { n?: unknown }).n ?? 0);
}

async function createCount(client: Client): Promise<number> {
  const result = await client.execute(
    "SELECT COUNT(*) AS n FROM analytics_events WHERE type = 'create_event'",
  );
  return Number((result.rows[0] as { n?: unknown }).n ?? 0);
}

describe("create idempotency key", () => {
  afterEach(() => {
    resetDbForTests();
    resetRateLimitsForTests();
  });

  it("returns the same event id when the same idempotency key is posted twice", async () => {
    // Arrange
    const client = createClient({ url: ":memory:" });
    setDbClientForTests(client);
    await ensureDb();

    // Act
    const firstResponse = await createEvent(
      jsonRequest(scheduleBody(KEY), "203.0.113.90"),
    );
    const secondResponse = await createEvent(
      jsonRequest(scheduleBody(KEY), "203.0.113.90"),
    );
    const first = (await firstResponse.json()) as Created;
    const second = (await secondResponse.json()) as Created;

    // Assert
    assert.equal(firstResponse.status, 200);
    assert.equal(secondResponse.status, 200);
    assert.equal(second.id, first.id);
    assert.equal(second.organizerKey, first.organizerKey);
    assert.equal(second.createdPath, first.createdPath);
    assert.equal(await eventCount(client), 1);
    assert.equal(await createCount(client), 1);
    const stored = await client.execute({
      sql: "SELECT idempotency_key FROM events WHERE id = ?",
      args: [first.id],
    });
    assert.equal(
      (stored.rows[0] as { idempotency_key?: unknown }).idempotency_key,
      KEY,
    );
    client.close();
  });

  it("returns one event when two creates with the same key run together", async () => {
    // Arrange
    const client = createClient({ url: ":memory:" });
    setDbClientForTests(client);
    await ensureDb();

    // Act
    const [leftResponse, rightResponse] = await Promise.all([
      createEvent(jsonRequest(scheduleBody(KEY), "203.0.113.91")),
      createEvent(jsonRequest(scheduleBody(KEY), "203.0.113.92")),
    ]);
    const left = (await leftResponse.json()) as Created;
    const right = (await rightResponse.json()) as Created;

    // Assert
    assert.equal(leftResponse.status, 200);
    assert.equal(rightResponse.status, 200);
    assert.equal(left.id, right.id);
    assert.equal(await eventCount(client), 1);
    assert.equal(await createCount(client), 1);
    client.close();
  });

  it("creates a new event when the same key is older than the idempotency window", async () => {
    // Arrange
    const client = createClient({ url: ":memory:" });
    setDbClientForTests(client);
    await ensureDb();
    const firstResponse = await createEvent(
      jsonRequest(scheduleBody(KEY), "203.0.113.93"),
    );
    const first = (await firstResponse.json()) as Created;
    const stale = new Date(Date.now() - CREATE_IDEMPOTENCY_WINDOW_MS - 1000).toISOString();
    await client.execute({
      sql: "UPDATE events SET created_at = ? WHERE id = ?",
      args: [stale, first.id],
    });

    // Act
    const secondResponse = await createEvent(
      jsonRequest(scheduleBody(KEY), "203.0.113.93"),
    );
    const second = (await secondResponse.json()) as Created;

    // Assert
    assert.equal(secondResponse.status, 200);
    assert.notEqual(second.id, first.id);
    assert.equal(await eventCount(client), 2);
    client.close();
  });

  it("creates a separate event when the idempotency key is omitted or different", async () => {
    // Arrange
    const client = createClient({ url: ":memory:" });
    setDbClientForTests(client);
    await ensureDb();

    // Act
    const plainA = (await (
      await createEvent(jsonRequest(scheduleBody(), "203.0.113.94"))
    ).json()) as Created;
    const plainB = (await (
      await createEvent(jsonRequest(scheduleBody(), "203.0.113.95"))
    ).json()) as Created;
    const other = (await (
      await createEvent(jsonRequest(scheduleBody(OTHER_KEY), "203.0.113.96"))
    ).json()) as Created;

    // Assert — older clients, and a new form mount, still create their own event
    assert.notEqual(plainA.id, plainB.id);
    assert.notEqual(other.id, plainA.id);
    assert.equal(await eventCount(client), 3);
    client.close();
  });

  it("rejects an idempotency key that is not a uuid and does not insert", async () => {
    // Arrange
    const client = createClient({ url: ":memory:" });
    setDbClientForTests(client);
    await ensureDb();

    // Act
    const response = await createEvent(
      jsonRequest({ ...scheduleBody(), idempotencyKey: "not-a-uuid" }, "203.0.113.97"),
    );

    // Assert
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error, "invalid_idempotency_key");
    assert.equal(await eventCount(client), 0);
    client.close();
  });
});

describe("idempotency key checks", () => {
  it("rejects a key that is not text and a timestamp that is not a date", () => {
    // Arrange / Act / Assert
    assert.equal(readIdempotencyKey(12), "invalid");
    assert.equal(readIdempotencyKey(null), null);
    assert.equal(isFreshIdempotency("not-a-date", Date.parse("2026-11-29T00:00:00.000Z")), false);
  });
});
