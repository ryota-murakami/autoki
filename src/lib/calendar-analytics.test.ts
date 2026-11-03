import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { createClient } from "@libsql/client";
import { NextRequest } from "next/server";
import { POST as postAnalytics } from "@/app/api/analytics/route";
import { GET as downloadIcs } from "@/app/api/events/[id]/ics/route";
import { aggregateAnalytics } from "@/lib/analytics-aggregate";
import { calendarAddMetadata, icsDownloadPath, slotIntervalUtc } from "@/lib/calendar";
import { ensureDb, resetDbForTests, setDbClientForTests } from "@/lib/db";
import { analyticsEvents, events } from "@/lib/db/schema";

const eventId = "evtCalAdd01";
const slotKey = "2026-10-28T18:00";

describe("calendar add analytics", () => {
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
      confirmedSlot: slotKey,
      createdAt: "2026-10-20T00:00:00.000Z",
    });
    return db;
  }

  it("counts a Google Calendar click, an .ics download, and the demo file in calendar adds", async () => {
    // Arrange
    const db = await seed();
    const range = slotIntervalUtc(slotKey, "Asia/Tokyo", 60);
    const downloadPath = icsDownloadPath(eventId, range.start, range.end, "ja");

    // Act — the confirmed-time .ics control hits the download route
    const ics = await downloadIcs(new NextRequest(`http://localhost${downloadPath}`), {
      params: Promise.resolve({ id: eventId }),
    });
    // The Google Calendar control posts this payload from the browser.
    const google = await postAnalytics(
      new NextRequest("http://localhost/api/analytics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "calendar_add",
          visitorId: "visitor-calendaruser1",
          metadata: {
            ...calendarAddMetadata({ kind: "google", eventId, slotKey }),
            path: `/e/${eventId}`,
          },
        }),
      }),
    );
    // The demo has no event id, so the file is built in the browser and posted the same way.
    const demo = await postAnalytics(
      new NextRequest("http://localhost/api/analytics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "calendar_add",
          visitorId: "visitor-democalendar01",
          metadata: {
            ...calendarAddMetadata({ kind: "ics", eventId: null, slotKey }),
            path: "/demo",
          },
        }),
      }),
    );
    const rows = await db.select().from(analyticsEvents);
    const summary = aggregateAnalytics(rows, "UTC");
    const kinds = rows.map((row) => {
      const metadata = JSON.parse(row.metadata ?? "{}") as { type?: string };
      return metadata.type;
    });

    // Assert
    assert.equal(ics.status, 200);
    assert.match(ics.headers.get("content-type") ?? "", /text\/calendar/);
    assert.equal(google.status, 200);
    assert.equal(demo.status, 200);
    assert.equal(summary.totals.calendarAdds, 3);
    assert.equal(summary.daily[0]?.calendarAdds, 3);
    assert.equal(summary.totals.slotConfirms, 0);
    assert.deepEqual(kinds.sort(), ["google", "ics", "ics"]);
  });

  it("leaves a localhost or 127.0.0.1 referrer out of visitors after the page view is stored", async () => {
    // Arrange
    const db = await seed();

    // Act
    const loopback = await postAnalytics(
      new NextRequest("http://localhost/api/analytics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "page_view",
          visitorId: "visitor-loopbackaddr01",
          metadata: { path: "/", referrer: "http://127.0.0.1:43123/create" },
        }),
      }),
    );
    const fromLocalhost = await postAnalytics(
      new NextRequest("http://localhost/api/analytics", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          referer: "http://localhost:43123/create",
        },
        body: JSON.stringify({
          type: "page_view",
          visitorId: "visitor-fromlocalhost1",
          metadata: { path: "/create" },
        }),
      }),
    );
    const person = await postAnalytics(
      new NextRequest("http://localhost/api/analytics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "page_view",
          visitorId: "visitor-realperson0001",
          metadata: { path: "/", referrer: "https://www.google.com/search?q=autoki" },
        }),
      }),
    );
    const rows = await db.select().from(analyticsEvents);
    const summary = aggregateAnalytics(rows, "UTC");

    // Assert
    assert.equal(loopback.status, 200);
    assert.equal(fromLocalhost.status, 200);
    assert.equal(person.status, 200);
    assert.equal(summary.totals.uniqueVisitors, 1);
    assert.equal(summary.totals.pageViews, 1);
    assert.equal(summary.totals.internal, 2);
    assert.equal(
      rows.filter((row) => row.internal === 1).length,
      2,
    );
  });
});
