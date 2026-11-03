import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { createClient } from "@libsql/client";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/events/[id]/confirm/route";
import { aggregateAnalytics } from "@/lib/analytics-aggregate";
import { ensureDb, resetDbForTests, setDbClientForTests } from "@/lib/db";
import { analyticsEvents, events } from "@/lib/db/schema";

const eventId = "evtConfirm1";

describe("POST /api/events/[id]/confirm", () => {
  afterEach(() => {
    resetDbForTests();
  });

  async function seed() {
    const client = createClient({ url: ":memory:" });
    setDbClientForTests(client);
    const db = await ensureDb();
    await db.insert(events).values({
      id: eventId,
      title: "定例",
      organizerTimezone: "Asia/Tokyo",
      dateMode: "range",
      rangeStart: "2026-10-28",
      rangeEnd: "2026-10-28",
      timeStart: 18,
      timeEnd: 20,
      slotDurationMinutes: 60,
      timeStartMinutes: 18 * 60,
      timeEndMinutes: 20 * 60,
      organizerKey: "organizer-secret",
      confirmedSlot: null,
      createdAt: "2026-10-20T00:00:00.000Z",
    });
    return db;
  }

  function post(body: unknown, id = eventId) {
    return POST(
      new NextRequest(`http://localhost/api/events/${id}/confirm`, {
        method: "POST",
        body: JSON.stringify(body),
        headers: { "Content-Type": "application/json" },
      }),
      { params: Promise.resolve({ id }) },
    );
  }

  async function confirmRows(db: Awaited<ReturnType<typeof seed>>) {
    return db.select().from(analyticsEvents).where(eq(analyticsEvents.type, "slot_confirm"));
  }

  it("counts one slot confirm in the summary when the organizer confirms, and not when they repeat or clear it", async () => {
    // Arrange
    const db = await seed();

    // Act
    const confirmed = await post({ key: "organizer-secret", slotKey: "2026-10-28T18:00" });
    const again = await post({ key: "organizer-secret", slotKey: "2026-10-28T18:00" });
    const cleared = await post({ key: "organizer-secret", slotKey: null });
    const [event] = await db.select().from(events).where(eq(events.id, eventId));
    const rows = await confirmRows(db);

    // Assert — one new choice, one repeat, and a clear are a single confirm
    assert.equal(confirmed.status, 200);
    assert.equal((await confirmed.json()).confirmedSlot, "2026-10-28T18:00");
    assert.equal(again.status, 200);
    assert.equal(cleared.status, 200);
    assert.equal(event?.confirmedSlot, null);
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.path, "/e/evtConfirm1/results");
    const metadata = JSON.parse(rows[0]?.metadata ?? "{}") as { slotKey?: string; key?: string };
    assert.equal(metadata.slotKey, "2026-10-28T18:00");
    assert.equal(metadata.key, undefined);
    const summary = aggregateAnalytics(rows, "UTC");
    assert.equal(summary.totals.slotConfirms, 1);
    assert.equal(summary.daily[0]?.slotConfirms, 1);
    assert.equal(summary.totals.calendarAdds, 0);
  });

  it("does not record a confirm when the key is wrong or the slot is not a candidate", async () => {
    // Arrange
    const db = await seed();

    // Act
    const wrong = await post({ key: "someone-else", slotKey: "2026-10-28T18:00" });
    const invalid = await post({ key: "organizer-secret", slotKey: "2026-11-02T18:00" });
    const [event] = await db.select().from(events).where(eq(events.id, eventId));
    const rows = await confirmRows(db);

    // Assert
    assert.equal(wrong.status, 403);
    assert.equal(invalid.status, 400);
    assert.equal(event?.confirmedSlot, null);
    assert.equal(rows.length, 0);
  });
});
