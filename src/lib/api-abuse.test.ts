import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { createClient } from "@libsql/client";
import { NextRequest } from "next/server";
import { POST as createEvent } from "@/app/api/events/route";
import { POST as submitAvailability } from "@/app/api/events/[id]/availability/route";
import { PATCH as editEvent } from "@/app/api/events/[id]/edit/route";
import { GET as getEvent } from "@/app/api/events/[id]/route";
import { ensureDb, resetDbForTests, setDbClientForTests } from "@/lib/db";
import { resetRateLimitsForTests } from "@/lib/rate-limit";
import { addCalendarDays, calendarDateInTimeZone } from "@/lib/slots";

// A fixed 2026-11-02..06 window returns times_passed once that Friday's 12:00
// slot has ended in Tokyo. Keep the grid a week ahead so create stays 200.
const rangeStart = addCalendarDays(calendarDateInTimeZone("Asia/Tokyo"), 7);
const rangeEnd = addCalendarDays(rangeStart, 4);

const future = {
  title: "火曜の打ち合わせ",
  organizerTimezone: "Asia/Tokyo",
  dateMode: "range",
  rangeStart,
  rangeEnd,
  timeStartMinutes: 10 * 60,
  timeEndMinutes: 12 * 60,
  slotDurationMinutes: 30,
};

function jsonRequest(url: string, body: unknown): NextRequest {
  return new NextRequest(url, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.50" },
    body: JSON.stringify(body),
  });
}

describe("event write abuse limits", () => {
  afterEach(() => {
    resetDbForTests();
    resetRateLimitsForTests();
  });

  it("rejects a multi-year range and a non-id before writing a row", async () => {
    // Arrange
    setDbClientForTests(createClient({ url: ":memory:" }));
    await ensureDb();

    // Act
    const huge = await createEvent(
      jsonRequest("http://localhost/api/events", {
        ...future,
        rangeStart: "2020-01-01",
        rangeEnd: "2026-12-31",
      }),
    );
    const weird = await getEvent(new NextRequest("http://localhost/api/events/bad"), {
      params: Promise.resolve({ id: "1' OR 1=1" }),
    });

    // Assert
    assert.equal(huge.status, 400);
    assert.equal((await huge.json()).error, "too_many");
    assert.equal(weird.status, 404);
  });

  it("rejects an over-long display name and a wrong organizer key", async () => {
    // Arrange
    setDbClientForTests(createClient({ url: ":memory:" }));
    await ensureDb();
    const created = await createEvent(jsonRequest("http://localhost/api/events", future));
    const event = (await created.json()) as { id: string; organizerKey: string };
    assert.equal(created.status, 200);

    // Act
    const named = await submitAvailability(
      jsonRequest(`http://localhost/api/events/${event.id}/availability`, {
        displayName: "あ".repeat(81),
        answers: { [`${rangeStart}T10:00`]: "yes" },
        answersVersion: 3,
      }),
      { params: Promise.resolve({ id: event.id }) },
    );
    const edited = await editEvent(
      new NextRequest(`http://localhost/api/events/${event.id}/edit`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.51" },
        body: JSON.stringify({ key: "not-the-organizer", title: "改名" }),
      }),
      { params: Promise.resolve({ id: event.id }) },
    );

    // Assert
    assert.equal(named.status, 400);
    assert.equal((await named.json()).error, "name_too_long");
    assert.equal(edited.status, 403);
  });

  it("returns 429 after ten creates from the same address", async () => {
    // Arrange
    setDbClientForTests(createClient({ url: ":memory:" }));
    await ensureDb();

    // Act
    const statuses: number[] = [];
    for (let i = 0; i < 11; i += 1) {
      const response = await createEvent(
        jsonRequest("http://localhost/api/events", { ...future, title: `予定${i}` }),
      );
      statuses.push(response.status);
    }

    // Assert
    assert.deepEqual(statuses.slice(0, 10), [200, 200, 200, 200, 200, 200, 200, 200, 200, 200]);
    assert.equal(statuses[10], 429);
  });
});
