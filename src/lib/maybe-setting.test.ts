import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { createClient, type Client } from "@libsql/client";
import { NextRequest } from "next/server";
import { POST as createEvent } from "@/app/api/events/route";
import { GET as getEvent } from "@/app/api/events/[id]/route";
import { POST as submitAvailability } from "@/app/api/events/[id]/availability/route";
import { PATCH as editEvent } from "@/app/api/events/[id]/edit/route";
import { GET as getResults } from "@/app/api/events/[id]/results/route";
import { ensureDb, resetDbForTests, setDbClientForTests } from "@/lib/db";
import { resetRateLimitsForTests } from "@/lib/rate-limit";
import { addCalendarDays, calendarDateInTimeZone } from "@/lib/slots";

const rangeStart = addCalendarDays(calendarDateInTimeZone("Asia/Tokyo"), 10);
const rangeEnd = addCalendarDays(rangeStart, 1);

function jsonRequest(url: string, body: unknown, ip: string, method = "POST"): NextRequest {
  return new NextRequest(url, {
    method,
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
}

function scheduleBody(allowMaybe?: boolean) {
  return {
    title: "たぶん切替の確認",
    organizerTimezone: "Asia/Tokyo",
    dateMode: "range",
    rangeStart,
    rangeEnd,
    timeStartMinutes: 10 * 60,
    timeEndMinutes: 12 * 60,
    slotDurationMinutes: 60,
    ...(allowMaybe === undefined ? {} : { allowMaybe }),
  };
}

async function column(client: Client, sql: string): Promise<Record<string, unknown>> {
  const result = await client.execute(sql);
  return (result.rows[0] ?? {}) as Record<string, unknown>;
}

describe("maybe switch on an event", () => {
  afterEach(() => {
    resetDbForTests();
    resetRateLimitsForTests();
  });

  it("rejects a new maybe when the organizer created the event with maybe off", async () => {
    // Arrange
    const client = createClient({ url: ":memory:" });
    setDbClientForTests(client);
    await ensureDb();
    const created = await createEvent(
      jsonRequest("http://localhost/api/events", scheduleBody(false), "203.0.113.70"),
    );
    const event = (await created.json()) as { id: string };
    assert.equal(created.status, 200);
    const slot = `${rangeStart}T10:00`;

    // Act
    const loaded = await getEvent(new NextRequest(`http://localhost/api/events/${event.id}`), {
      params: Promise.resolve({ id: event.id }),
    });
    const denied = await submitAvailability(
      jsonRequest(
        `http://localhost/api/events/${event.id}/availability`,
        { displayName: "田中", answers: { [slot]: "maybe" }, answersVersion: 3 },
        "203.0.113.71",
      ),
      { params: Promise.resolve({ id: event.id }) },
    );
    const accepted = await submitAvailability(
      jsonRequest(
        `http://localhost/api/events/${event.id}/availability`,
        {
          displayName: "田中",
          answers: { [slot]: "yes", [`${rangeStart}T11:00`]: "no" },
          answersVersion: 3,
        },
        "203.0.113.71",
      ),
      { params: Promise.resolve({ id: event.id }) },
    );

    // Assert
    assert.equal((await loaded.json()).allowMaybe, false);
    assert.equal(denied.status, 400);
    assert.equal((await denied.json()).error, "maybe_disabled");
    assert.equal(accepted.status, 200);
    const stored = await column(client, `SELECT allow_maybe FROM events WHERE id = '${event.id}'`);
    assert.equal(stored.allow_maybe, 0);
    const tracked = await client.execute(
      "SELECT metadata FROM analytics_events WHERE type = 'create_event'",
    );
    const metadata = JSON.parse(String((tracked.rows[0] as { metadata?: unknown }).metadata));
    assert.equal(metadata.maybe_enabled, false);
    client.close();
  });

  it("turns maybe off after a maybe answer exists and keeps that answer out of the score", async () => {
    // Arrange
    const client = createClient({ url: ":memory:" });
    setDbClientForTests(client);
    await ensureDb();
    const created = await createEvent(
      jsonRequest("http://localhost/api/events", scheduleBody(), "203.0.113.80"),
    );
    const event = (await created.json()) as { id: string; organizerKey: string };
    assert.equal(created.status, 200);
    const yesSlot = `${rangeStart}T10:00`;
    const maybeSlot = `${rangeStart}T11:00`;
    const answered = await submitAvailability(
      jsonRequest(
        `http://localhost/api/events/${event.id}/availability`,
        {
          displayName: "佐藤",
          answers: { [yesSlot]: "yes", [maybeSlot]: "maybe" },
          answersVersion: 3,
        },
        "203.0.113.81",
      ),
      { params: Promise.resolve({ id: event.id }) },
    );
    assert.equal(answered.status, 200);

    // Act
    const edited = await editEvent(
      jsonRequest(
        `http://localhost/api/events/${event.id}/edit`,
        { key: event.organizerKey, title: "たぶん切替の確認", allowMaybe: false },
        "203.0.113.82",
        "PATCH",
      ),
      { params: Promise.resolve({ id: event.id }) },
    );
    const again = await submitAvailability(
      jsonRequest(
        `http://localhost/api/events/${event.id}/availability`,
        { displayName: "鈴木", answers: { [maybeSlot]: "maybe", [yesSlot]: "yes" }, answersVersion: 3 },
        "203.0.113.83",
      ),
      { params: Promise.resolve({ id: event.id }) },
    );
    const results = await getResults(
      new NextRequest(
        `http://localhost/api/events/${event.id}/results?key=${encodeURIComponent(event.organizerKey)}`,
      ),
      { params: Promise.resolve({ id: event.id }) },
    );

    // Assert — the old たぶん stays stored, the score uses ○ only, and a new たぶん is refused
    assert.equal(edited.status, 200);
    assert.equal((await edited.json()).allowMaybe, false);
    const flag = await column(client, `SELECT allow_maybe FROM events WHERE id = '${event.id}'`);
    assert.equal(flag.allow_maybe, 0);
    const kept = await column(
      client,
      `SELECT slots FROM availabilities WHERE event_id = '${event.id}'`,
    );
    assert.match(String(kept.slots), /maybe/);
    assert.equal(again.status, 400);
    assert.equal((await again.json()).error, "maybe_disabled");
    const body = (await results.json()) as {
      event: { allowMaybe: boolean };
      overlaps: Array<{ slotKey: string; score: number; maybeCount: number; everyoneCanAttend: boolean }>;
    };
    assert.equal(body.event.allowMaybe, false);
    const maybeRow = body.overlaps.find((slot) => slot.slotKey === maybeSlot);
    const yesRow = body.overlaps.find((slot) => slot.slotKey === yesSlot);
    assert.equal(maybeRow?.maybeCount, 1);
    assert.equal(maybeRow?.score, 0);
    assert.equal(maybeRow?.everyoneCanAttend, false);
    assert.equal(yesRow?.score, 1);
    const toggled = await client.execute(
      "SELECT metadata FROM analytics_events WHERE type = 'settings_maybe_toggled'",
    );
    const metadata = JSON.parse(String((toggled.rows[0] as { metadata?: unknown }).metadata));
    assert.equal(metadata.from, true);
    assert.equal(metadata.to, false);
    assert.equal(metadata.had_existing_maybe, true);
    client.close();
  });

  it("still accepts 未定 on an attendance event", async () => {
    // Arrange
    const client = createClient({ url: ":memory:" });
    setDbClientForTests(client);
    await ensureDb();
    const day = addCalendarDays(calendarDateInTimeZone("Asia/Tokyo"), 14);
    const created = await createEvent(
      jsonRequest(
        "http://localhost/api/events",
        {
          title: "出欠",
          organizerTimezone: "Asia/Tokyo",
          dateMode: "fixed",
          fixedBlocks: [{ date: day, startMinutes: 18 * 60, endMinutes: 20 * 60 }],
          allowMaybe: false,
        },
        "203.0.113.90",
      ),
    );
    assert.equal(created.status, 200);
    const event = (await created.json()) as { id: string };

    // Act
    const answered = await submitAvailability(
      jsonRequest(
        `http://localhost/api/events/${event.id}/availability`,
        { displayName: "高橋", answers: { [`${day}T18:00`]: "maybe" }, answersVersion: 3 },
        "203.0.113.91",
      ),
      { params: Promise.resolve({ id: event.id }) },
    );

    // Assert
    assert.equal(answered.status, 200);
    client.close();
  });
});
