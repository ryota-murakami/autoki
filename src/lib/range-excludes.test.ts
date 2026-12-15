import assert from "node:assert/strict";
import { afterEach, describe, it } from "vitest";
import { createClient } from "@libsql/client";
import { NextRequest } from "next/server";
import { POST as createEvent } from "@/app/api/events/route";
import { GET as getEvent } from "@/app/api/events/[id]/route";
import { POST as submitAvailability } from "@/app/api/events/[id]/availability/route";
import { PATCH as editEvent } from "@/app/api/events/[id]/edit/route";
import { GET as getResults } from "@/app/api/events/[id]/results/route";
import { aggregateAnalytics, typeToSummaryKey } from "@/lib/analytics-aggregate";
import { isAnalyticsType } from "@/lib/analytics-types";
import { ensureDb, resetDbForTests, setDbClientForTests } from "@/lib/db";
import { readEventDraft } from "@/lib/event-draft";
import { editedSlotConfig } from "@/lib/event-edit";
import {
  daysInsideRange,
  excludedDayCount,
  excludedDaysColumn,
  inclusiveRangeDayCount,
  listRangeDays,
  normalizeExcludedDays,
} from "@/lib/range-excludes";
import { resetRateLimitsForTests } from "@/lib/rate-limit";
import { generateSlotKeys, parseExcludedDays } from "@/lib/slots";

const NOW = new Date("2026-10-01T00:00:00.000Z");

const range = {
  title: "[test] 予備審査",
  organizerTimezone: "Asia/Tokyo",
  dateMode: "range" as const,
  rangeStart: "2026-11-15",
  rangeEnd: "2026-11-19",
  timeStartMinutes: 10 * 60,
  timeEndMinutes: 11 * 60,
  slotDurationMinutes: 60,
};

function jsonRequest(url: string, body: unknown, ip: string, method = "POST"): NextRequest {
  return new NextRequest(url, {
    method,
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
}

describe("range day exclusion", () => {
  it("lists a range and keeps only real days inside it", () => {
    // Arrange / Act / Assert
    assert.equal(inclusiveRangeDayCount("2026-01-15", "2026-01-19"), 5);
    assert.equal(inclusiveRangeDayCount("2026-01-19", "2026-01-15"), null);
    assert.equal(inclusiveRangeDayCount("nope", "2026-01-15"), null);
    assert.equal(inclusiveRangeDayCount("2026-02-31", "2026-03-01"), null);
    assert.deepEqual(listRangeDays("2026-01-15", "2026-01-17"), [
      "2026-01-15",
      "2026-01-16",
      "2026-01-17",
    ]);
    assert.deepEqual(listRangeDays("2026-01-19", "2026-01-15"), []);
    assert.deepEqual(
      daysInsideRange(
        ["2026-01-17", "2026-01-17", "2026-02-01", "nope"],
        "2026-01-15",
        "2026-01-19",
      ),
      ["2026-01-17"],
    );
    assert.deepEqual(daysInsideRange(["2026-01-17"], "2026-01-19", "2026-01-15"), []);
    assert.deepEqual(
      normalizeExcludedDays(
        ["2026-01-19", "2026-01-17", "2026-01-17", "2026-02-01", "nope", 3],
        "2026-01-15",
        "2026-01-19",
        366,
      ),
      { ok: true, days: ["2026-01-17", "2026-01-19"] },
    );
    assert.deepEqual(normalizeExcludedDays(null, "2026-01-15", "2026-01-19", 366), {
      ok: true,
      days: [],
    });
    assert.deepEqual(normalizeExcludedDays("nope", "2026-01-15", "2026-01-19", 366), {
      ok: true,
      days: [],
    });
    assert.deepEqual(normalizeExcludedDays(["2026-01-17"], "2026-01-19", "2026-01-15", 366), {
      ok: true,
      days: [],
    });
    assert.deepEqual(
      normalizeExcludedDays(Array.from({ length: 367 }, () => "2026-01-17"), "2026-01-15", "2026-01-19", 366),
      { ok: false, error: "too_many" },
    );
    assert.equal(excludedDaysColumn([]), null);
    assert.equal(excludedDaysColumn(["2026-01-17"]), '["2026-01-17"]');
    assert.equal(excludedDayCount(null), 0);
    assert.equal(excludedDayCount(""), 0);
    assert.equal(excludedDayCount("{"), 0);
    assert.equal(excludedDayCount("1"), 0);
    assert.equal(excludedDayCount('["2026-01-17"]'), 1);
  });

  it("omits a left-out day from slot keys and ignores a broken column", () => {
    // Arrange
    const base = {
      organizerTimezone: "Asia/Tokyo",
      dateMode: "range" as const,
      rangeStart: "2026-01-15",
      rangeEnd: "2026-01-17",
      timeStart: 10,
      timeEnd: 11,
      slotDurationMinutes: 60,
      timeStartMinutes: 10 * 60,
      timeEndMinutes: 11 * 60,
    };

    // Act / Assert
    assert.deepEqual(
      generateSlotKeys({ ...base, excludedDays: '["2026-01-16","2026-01-16"]' }),
      ["2026-01-15T10:00", "2026-01-17T10:00"],
    );
    assert.deepEqual(generateSlotKeys({ ...base, excludedDays: ["2026-01-16"] }), [
      "2026-01-15T10:00",
      "2026-01-17T10:00",
    ]);
    assert.deepEqual(generateSlotKeys({ ...base, excludedDays: "{" }), [
      "2026-01-15T10:00",
      "2026-01-16T10:00",
      "2026-01-17T10:00",
    ]);
    assert.deepEqual(generateSlotKeys({ ...base, excludedDays: "{}" }), [
      "2026-01-15T10:00",
      "2026-01-16T10:00",
      "2026-01-17T10:00",
    ]);
    assert.deepEqual(
      parseExcludedDays(["2026-01-16", "2026-02-31", "2026-01-16", 4]),
      ["2026-01-16"],
    );
    assert.deepEqual(
      generateSlotKeys({
        ...base,
        dateMode: "specific",
        specificDays: '["2026-01-16"]',
        excludedDays: '["2026-01-16"]',
      }),
      ["2026-01-16T10:00"],
    );
  });

  it("stores null when every day stays and rejects a range with nothing left", () => {
    // Arrange / Act
    const kept = readEventDraft(range, NOW);
    const dropped = readEventDraft(
      { ...range, excludedDays: ["2026-11-19", "2026-11-17", "2026-02-01", "nope"] },
      NOW,
    );
    const ignored = readEventDraft({ ...range, excludedDays: "nope" }, NOW);
    const empty = readEventDraft(
      { ...range, rangeStart: "2099-06-01", rangeEnd: "2099-06-01", excludedDays: ["2099-06-01"] },
      NOW,
    );
    const tooMany = readEventDraft(
      { ...range, excludedDays: Array.from({ length: 367 }, () => "2026-01-17") },
      NOW,
    );
    const specific = readEventDraft(
      {
        ...range,
        dateMode: "specific",
        specificDays: ["2026-11-16"],
        excludedDays: ["2026-11-16"],
      },
      NOW,
    );

    // Assert
    assert.equal(kept.ok, true);
    if (!kept.ok) return;
    assert.equal(kept.draft.excludedDays, null);
    assert.equal(kept.slotKeys.includes("2026-11-17T10:00"), true);
    assert.equal(dropped.ok, true);
    if (!dropped.ok) return;
    assert.equal(dropped.draft.excludedDays, '["2026-11-17","2026-11-19"]');
    assert.equal(dropped.slotKeys.some((key) => key.startsWith("2026-11-17")), false);
    assert.equal(dropped.slotKeys.includes("2026-11-15T10:00"), true);
    assert.equal(ignored.ok, true);
    if (!ignored.ok) return;
    assert.equal(ignored.draft.excludedDays, null);
    assert.deepEqual(empty, { ok: false, error: "dates_required" });
    assert.deepEqual(tooMany, { ok: false, error: "too_many" });
    assert.equal(specific.ok, true);
    if (!specific.ok) return;
    assert.equal(specific.draft.excludedDays, null);
    assert.equal(editedSlotConfig(
      {
        organizerTimezone: "Asia/Tokyo",
        dateMode: "specific",
        specificDays: '["2026-11-16"]',
        timeStart: 10,
        timeEnd: 11,
        excludedDays: '["2026-11-16"]',
      },
      specific.draft,
    ).excludedDays, null);
  });

  it("counts create_range_exclude on the summary totals", () => {
    // Arrange
    const rows = [
      {
        type: "create_range_exclude",
        createdAt: "2026-12-15T01:00:00.000Z",
        visitorId: "visitor-exclude000001",
        path: "/create",
        metadata: '{"eventId":"evtExclude1","excluded_days":2}',
        internal: 0,
        uaClass: "mobile" as const,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert
    assert.equal(isAnalyticsType("create_range_exclude"), true);
    assert.equal(typeToSummaryKey("create_range_exclude"), "createRangeExcludes");
    assert.equal(summary.totals.createRangeExcludes, 1);
    assert.equal(summary.daily[0]?.createRangeExcludes, 1);
    assert.equal(summary.daily[0]?.date, "2026-12-15");
  });
});

describe("create and edit with a day left out", () => {
  afterEach(() => {
    resetDbForTests();
    resetRateLimitsForTests();
  });

  it("hides the day on the answer and results payloads and keeps the answer row", async () => {
    // Arrange
    const client = createClient({ url: ":memory:" });
    setDbClientForTests(client);
    await ensureDb();
    const body = {
      title: "[test] 期間から1日外す",
      organizerTimezone: "Asia/Tokyo",
      dateMode: "range",
      rangeStart: "2099-01-15",
      rangeEnd: "2099-01-19",
      timeStartMinutes: 10 * 60,
      timeEndMinutes: 11 * 60,
      slotDurationMinutes: 60,
      excludedDays: ["2099-01-17"],
    };

    // Act
    const created = await createEvent(jsonRequest("http://localhost/api/events", body, "203.0.113.90"));
    const plain = await createEvent(
      jsonRequest(
        "http://localhost/api/events",
        { ...body, title: "[test] 全部残す", excludedDays: undefined },
        "203.0.113.91",
      ),
    );
    const event = (await created.json()) as { id: string; organizerKey: string };
    const answered = await submitAvailability(
      jsonRequest(
        `http://localhost/api/events/${event.id}/availability`,
        {
          displayName: "[test] guest",
          answers: { "2099-01-17T10:00": "yes", "2099-01-15T10:00": "yes" },
          answersVersion: 3,
        },
        "203.0.113.92",
      ),
      { params: Promise.resolve({ id: event.id }) },
    );
    const loaded = await getEvent(new NextRequest(`http://localhost/api/events/${event.id}`), {
      params: Promise.resolve({ id: event.id }),
    });
    const results = await getResults(
      new NextRequest(
        `http://localhost/api/events/${event.id}/results?key=${encodeURIComponent(event.organizerKey)}`,
      ),
      { params: Promise.resolve({ id: event.id }) },
    );
    const edited = await editEvent(
      jsonRequest(
        `http://localhost/api/events/${event.id}/edit`,
        { ...body, key: event.organizerKey, excludedDays: ["2099-01-16"] },
        "203.0.113.93",
        "PATCH",
      ),
      { params: Promise.resolve({ id: event.id }) },
    );
    const titled = await editEvent(
      jsonRequest(
        `http://localhost/api/events/${event.id}/edit`,
        { key: event.organizerKey, title: "[test] 名前だけ" },
        "203.0.113.94",
        "PATCH",
      ),
      { params: Promise.resolve({ id: event.id }) },
    );

    // Assert — the left-out day is not a candidate, and the answer row stays
    assert.equal(created.status, 200);
    assert.equal(plain.status, 200);
    assert.equal(answered.status, 200);
    const publicEvent = (await loaded.json()) as { slotKeys: string[]; excludedDays?: string[] };
    assert.deepEqual(publicEvent.excludedDays, ["2099-01-17"]);
    assert.equal(publicEvent.slotKeys.some((key) => key.startsWith("2099-01-17")), false);
    assert.equal(publicEvent.slotKeys.includes("2099-01-15T10:00"), true);
    assert.equal(publicEvent.slotKeys.includes("2099-01-19T10:00"), true);
    const resultBody = (await results.json()) as {
      event?: { slotKeys?: string[] };
      bestSlots?: { slotKey: string }[];
    };
    assert.equal(results.status, 200);
    assert.equal(
      resultBody.event?.slotKeys?.some((key) => key.startsWith("2099-01-17")),
      false,
    );
    assert.equal(
      (resultBody.bestSlots ?? []).some((slot) => slot.slotKey.startsWith("2099-01-17")),
      false,
    );
    const plainId = ((await plain.json()) as { id: string }).id;
    const plainEvent = (await (
      await getEvent(new NextRequest(`http://localhost/api/events/${plainId}`), {
        params: Promise.resolve({ id: plainId }),
      })
    ).json()) as { excludedDays?: string[] };
    assert.equal(plainEvent.excludedDays, undefined);
    const column = await client.execute({
      sql: "SELECT excluded_days FROM events WHERE id = ?",
      args: [plainId],
    });
    assert.equal((column.rows[0] as { excluded_days?: unknown }).excluded_days, null);
    const tracked = await client.execute(
      "SELECT metadata FROM analytics_events WHERE type = 'create_range_exclude'",
    );
    assert.equal(tracked.rows.length, 1);
    assert.equal(
      JSON.parse(String((tracked.rows[0] as { metadata?: unknown }).metadata)).excluded_days,
      1,
    );
    assert.equal(edited.status, 200);
    assert.equal(titled.status, 200);
    const afterEdit = await client.execute({
      sql: "SELECT title, excluded_days FROM events WHERE id = ?",
      args: [event.id],
    });
    const row = afterEdit.rows[0] as { title?: unknown; excluded_days?: unknown };
    assert.equal(row.title, "[test] 名前だけ");
    assert.equal(row.excluded_days, '["2099-01-16"]');
    const answers = await client.execute({
      sql: "SELECT COUNT(*) AS count FROM availabilities WHERE event_id = ?",
      args: [event.id],
    });
    assert.equal(Number((answers.rows[0] as { count?: unknown }).count), 1);
    const specific = await createEvent(
      jsonRequest(
        "http://localhost/api/events",
        {
          title: "[test] 個別",
          organizerTimezone: "Asia/Tokyo",
          dateMode: "specific",
          specificDays: ["2099-01-17"],
          timeStartMinutes: 10 * 60,
          timeEndMinutes: 11 * 60,
          slotDurationMinutes: 60,
          excludedDays: ["2099-01-17"],
        },
        "203.0.113.95",
      ),
    );
    assert.equal(specific.status, 200);
    const specificId = ((await specific.json()) as { id: string }).id;
    const specificLoaded = (await (
      await getEvent(new NextRequest(`http://localhost/api/events/${specificId}`), {
        params: Promise.resolve({ id: specificId }),
      })
    ).json()) as { excludedDays?: string[]; slotKeys: string[] };
    assert.equal(specificLoaded.excludedDays, undefined);
    assert.deepEqual(specificLoaded.slotKeys, ["2099-01-17T10:00"]);
    client.close();
  });
});
