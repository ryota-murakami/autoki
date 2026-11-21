import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { createClient } from "@libsql/client";
import { NextRequest } from "next/server";
import { POST as createEvent } from "@/app/api/events/route";
import { ensureDb, resetDbForTests, setDbClientForTests } from "@/lib/db";
import { resetRateLimitsForTests } from "@/lib/rate-limit";
import { addCalendarDays, calendarDateInTimeZone } from "@/lib/slots";

const rangeStart = addCalendarDays(calendarDateInTimeZone("Asia/Tokyo"), 10);
const rangeEnd = addCalendarDays(rangeStart, 1);

function jsonRequest(body: unknown, ip: string): NextRequest {
  return new NextRequest("http://localhost/api/events", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
}

function scheduleBody(template?: unknown) {
  return {
    title: "忘年会",
    organizerTimezone: "Asia/Tokyo",
    dateMode: "range",
    rangeStart,
    rangeEnd,
    timeStartMinutes: 19 * 60,
    timeEndMinutes: 22 * 60,
    slotDurationMinutes: 60,
    ...(template === undefined ? {} : { template }),
  };
}

describe("create event template analytics", () => {
  afterEach(() => {
    resetDbForTests();
    resetRateLimitsForTests();
  });

  it("stores the occasion id on create_event and ignores a slug", async () => {
    // Arrange
    const client = createClient({ url: ":memory:" });
    setDbClientForTests(client);
    await ensureDb();

    // Act
    const withTemplate = await createEvent(
      jsonRequest(scheduleBody("bonenkai"), "203.0.113.40"),
    );
    const withSlug = await createEvent(
      jsonRequest(scheduleBody("holiday-party"), "203.0.113.41"),
    );
    const blank = await createEvent(jsonRequest(scheduleBody(), "203.0.113.42"));

    // Assert — the event is created either way, and only a real id is recorded
    assert.equal(withTemplate.status, 200);
    assert.equal(withSlug.status, 200);
    assert.equal(blank.status, 200);
    const tracked = await client.execute(
      "SELECT metadata FROM analytics_events WHERE type = 'create_event'",
    );
    const rows = tracked.rows.map((row) =>
      JSON.parse(String((row as { metadata?: unknown }).metadata)) as {
        template?: string;
        maybe_enabled?: boolean;
      },
    );
    const templated = rows.filter((row) => row.template);
    assert.equal(rows.length, 3);
    assert.deepEqual(
      templated.map((row) => row.template),
      ["bonenkai"],
    );
    assert.equal(templated[0]?.maybe_enabled, true);
    assert.equal(rows.filter((row) => row.template === undefined).length, 2);
    const stored = await client.execute("SELECT title FROM events");
    assert.equal(stored.rows.length, 3);
    client.close();
  });
});
