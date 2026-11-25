import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { createClient } from "@libsql/client";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { GET as getSummary } from "@/app/api/analytics/summary/route";
import { POST as submitAvailability } from "@/app/api/events/[id]/availability/route";
import { POST as confirmSlot } from "@/app/api/events/[id]/confirm/route";
import { POST as createEvent } from "@/app/api/events/route";
import { INTERNAL_CLIENT_HEADER, VISITOR_CLIENT_HEADER } from "@/lib/analytics-shared";
import { ensureDb, resetDbForTests, setDbClientForTests } from "@/lib/db";
import { analyticsEvents, events } from "@/lib/db/schema";
import { resetRateLimitsForTests } from "@/lib/rate-limit";
import { getSiteUrl } from "@/lib/site";
import { addCalendarDays, calendarDateInTimeZone } from "@/lib/slots";

const rangeStart = addCalendarDays(calendarDateInTimeZone("Asia/Tokyo"), 10);
const rangeEnd = addCalendarDays(rangeStart, 1);
const visitorId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

function schedule(title: string) {
  return {
    title,
    organizerTimezone: "Asia/Tokyo",
    dateMode: "range",
    rangeStart,
    rangeEnd,
    timeStartMinutes: 18 * 60,
    timeEndMinutes: 20 * 60,
    slotDurationMinutes: 60,
  };
}

/** Throwaway bearer used only when production has no `ANALYTICS_API_KEY`. */
const SUMMARY_TEST_KEY = "test-summary-key";

/**
 * Summary GET that stays authorized when the build has a key.
 *
 * The review-fixture tests call this. Vercel runs `pnpm test` with
 * `NODE_ENV=production` and `ANALYTICS_API_KEY` set, so
 * {@link analyticsSummaryAllowed} rejects a request with no bearer token.
 * When the key is unset, the header is omitted and a local `pnpm test` stays open.
 *
 * @param url - Absolute `/api/analytics/summary` URL, including the query.
 * @returns The request passed to the summary route.
 */
function summaryRequest(url: string): NextRequest {
  const headers = new Headers();
  const key = process.env.ANALYTICS_API_KEY?.trim();
  // Production builds set the key. Local `pnpm test` leaves it empty.
  if (key) headers.set("authorization", `Bearer ${key}`);
  return new NextRequest(url, { headers });
}

/**
 * Read the summary during a test, including `NODE_ENV=production` with no key.
 *
 * {@link analyticsSummaryAllowed} locks the route in production when
 * `ANALYTICS_API_KEY` is empty. These fixtures still need the aggregate, so
 * a throwaway key is installed for the call and then removed. A key that
 * was already set is left alone and sent as the bearer.
 *
 * @param url - Absolute summary URL.
 * @returns The route response.
 */
async function getAuthorizedSummary(url: string): Promise<Response> {
  const previous = process.env.ANALYTICS_API_KEY;
  const installFallback = process.env.NODE_ENV === "production" && !previous?.trim();
  if (installFallback) process.env.ANALYTICS_API_KEY = SUMMARY_TEST_KEY;
  try {
    return await getSummary(summaryRequest(url));
  } finally {
    // A return here would replace the summary response.
    if (installFallback) {
      if (previous === undefined) delete process.env.ANALYTICS_API_KEY;
      else process.env.ANALYTICS_API_KEY = previous;
    }
  }
}

function createRequest(
  body: unknown,
  ip: string,
  headers: Record<string, string> = {},
): NextRequest {
  const origin = getSiteUrl();
  return new NextRequest(`${origin}/api/events`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": ip,
      referer: `${origin}/create`,
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

describe("server events and the summary", () => {
  afterEach(() => {
    resetDbForTests();
    resetRateLimitsForTests();
  });

  async function openDb() {
    const client = createClient({ url: ":memory:" });
    setDbClientForTests(client);
    return ensureDb();
  }

  async function creates() {
    const db = await ensureDb();
    return db.select().from(analyticsEvents).where(eq(analyticsEvents.type, "create_event"));
  }

  it("counts a normal create when the visit has no internal cookie or header", async () => {
    // Arrange
    await openDb();

    // Act
    const response = await createEvent(
      createRequest(schedule("週次レビュー確認"), "203.0.113.60"),
    );
    const rows = await creates();

    // Assert — an ordinary title is still a real create
    assert.equal(response.status, 200);
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.internal, 0);
    assert.equal(rows[0]?.visitorId, null);
  });

  it("stores the internal header and the visitor id when the cookie is missing", async () => {
    // Arrange
    await openDb();

    // Act
    const response = await createEvent(
      createRequest(schedule("定例"), "203.0.113.61", {
        [INTERNAL_CLIENT_HEADER]: "1",
        [VISITOR_CLIENT_HEADER]: visitorId,
      }),
    );
    const rows = await creates();

    // Assert — the page flag reaches the server event
    assert.equal(response.status, 200);
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.internal, 1);
    assert.equal(rows[0]?.visitorId, visitorId);
  });

  it("stores a [test] create as internal without a cookie or header", async () => {
    // Arrange
    await openDb();

    // Act
    const response = await createEvent(
      createRequest(schedule("  [TEST] 出欠 週次レビュー "), "203.0.113.62"),
    );
    const rows = await creates();

    // Assert
    assert.equal(response.status, 200);
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.internal, 1);
  });

  it("stores the internal cookie on a create the same way a page view does", async () => {
    // Arrange
    await openDb();

    // Act
    const response = await createEvent(
      createRequest(schedule("飲み会"), "203.0.113.63", {
        cookie: `autoki_internal=1; autoki_vid=${visitorId}`,
      }),
    );
    const rows = await creates();

    // Assert
    assert.equal(response.status, 200);
    assert.equal(rows[0]?.internal, 1);
    assert.equal(rows[0]?.visitorId, visitorId);
  });

  it("keeps a normal answer and confirm, and leaves the [test] event out of the summary", async () => {
    // Arrange
    const db = await openDb();
    const plainResponse = await createEvent(
      createRequest(schedule("週次レビュー確認"), "203.0.113.64"),
    );
    const testResponse = await createEvent(
      createRequest(schedule("[test] 週次レビュー 11/22"), "203.0.113.65"),
    );
    const plain = (await plainResponse.json()) as { id: string; organizerKey: string };
    const review = (await testResponse.json()) as { id: string; organizerKey: string };
    const slotKey = `${rangeStart}T18:00`;
    const origin = getSiteUrl();
    const answer = async (id: string, ip: string) =>
      submitAvailability(
        new NextRequest(`${origin}/api/events/${id}/availability`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-forwarded-for": ip,
            referer: `${origin}/e/${id}`,
          },
          body: JSON.stringify({
            displayName: "参加者",
            answers: { [slotKey]: "yes" },
            answersVersion: 3,
          }),
        }),
        { params: Promise.resolve({ id }) },
      );
    const confirm = async (id: string, key: string, ip: string) =>
      confirmSlot(
        new NextRequest(`${origin}/api/events/${id}/confirm`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-forwarded-for": ip,
            referer: `${origin}/e/${id}/results`,
          },
          body: JSON.stringify({ key, slotKey }),
        }),
        { params: Promise.resolve({ id }) },
      );

    // Act
    const plainAnswer = await answer(plain.id, "203.0.113.66");
    const reviewAnswer = await answer(review.id, "203.0.113.67");
    const plainConfirm = await confirm(plain.id, plain.organizerKey, "203.0.113.68");
    const reviewConfirm = await confirm(review.id, review.organizerKey, "203.0.113.69");
    const summaryResponse = await getAuthorizedSummary(
      `${origin}/api/analytics/summary?tz=Asia/Tokyo`,
    );
    const summary = (await summaryResponse.json()) as {
      totals: {
        eventsCreated: number;
        availabilitySubmissions: number;
        slotConfirms: number;
        internal: number;
      };
    };
    const stored = await db.select().from(analyticsEvents);

    // Assert — one real create, answer, and confirm; the review copy is internal
    assert.equal(plainResponse.status, 200);
    assert.equal(testResponse.status, 200);
    assert.equal(plainAnswer.status, 200);
    assert.equal(reviewAnswer.status, 200);
    assert.equal(plainConfirm.status, 200);
    assert.equal(reviewConfirm.status, 200);
    assert.equal(summaryResponse.status, 200);
    assert.equal(summary.totals.eventsCreated, 1);
    assert.equal(summary.totals.availabilitySubmissions, 1);
    assert.equal(summary.totals.slotConfirms, 1);
    assert.equal(summary.totals.internal, 3);
    const reviewRows = stored.filter((row) => row.metadata?.includes(review.id));
    assert.equal(reviewRows.length, 3);
    assert.equal(reviewRows.every((row) => row.internal === 1), true);
  });

  it("drops 11/22 [test] rows that were saved as real traffic and keeps 週次レビュー確認", async () => {
    // Arrange — the rows as they already exist, before this fix
    const db = await openDb();
    const when = "2026-11-22T03:00:00.000Z";
    await db.insert(events).values([
      {
        id: "testEvt22",
        title: "[test] 週次レビュー 11/22",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "range",
        rangeStart: "2026-11-24",
        rangeEnd: "2026-11-24",
        timeStart: 18,
        timeEnd: 20,
        organizerKey: "organizer-secret",
        createdAt: when,
      },
      {
        id: "plainEvt22",
        title: "週次レビュー確認",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "range",
        rangeStart: "2026-11-24",
        rangeEnd: "2026-11-24",
        timeStart: 18,
        timeEnd: 20,
        organizerKey: "organizer-secret",
        createdAt: when,
      },
    ]);
    await db.insert(analyticsEvents).values([
      {
        id: "row-page",
        type: "page_view",
        visitorId: "visitor-real-0001",
        path: "/",
        internal: 0,
        uaClass: "desktop",
        createdAt: when,
      },
      {
        id: "row-test-create",
        type: "create_event",
        metadata: JSON.stringify({ eventId: "testEvt22", maybe_enabled: true }),
        path: "/create",
        internal: 0,
        uaClass: "desktop",
        createdAt: when,
      },
      {
        id: "row-test-answer",
        type: "availability_submit",
        metadata: JSON.stringify({ eventId: "testEvt22", slotCount: 1 }),
        path: "/e/testEvt22",
        internal: 0,
        uaClass: "desktop",
        createdAt: when,
      },
      {
        id: "row-test-confirm",
        type: "slot_confirm",
        metadata: JSON.stringify({ eventId: "testEvt22", slotKey: "2026-11-24T18:00" }),
        path: "/e/testEvt22/results",
        internal: 0,
        uaClass: "desktop",
        createdAt: when,
      },
      {
        id: "row-plain-create",
        type: "create_event",
        metadata: JSON.stringify({ eventId: "plainEvt22", maybe_enabled: false }),
        path: "/create",
        internal: 0,
        uaClass: "desktop",
        createdAt: when,
      },
      {
        id: "row-plain-answer",
        type: "availability_submit",
        metadata: JSON.stringify({ eventId: "plainEvt22", slotCount: 1 }),
        path: "/e/plainEvt22",
        internal: 0,
        uaClass: "desktop",
        createdAt: when,
      },
      {
        id: "row-plain-confirm",
        type: "slot_confirm",
        metadata: JSON.stringify({ eventId: "plainEvt22", slotKey: "2026-11-24T18:00" }),
        path: "/e/plainEvt22/results",
        internal: 0,
        uaClass: "desktop",
        createdAt: when,
      },
    ]);

    // Act
    const response = await getAuthorizedSummary(
      `${getSiteUrl()}/api/analytics/summary?from=2026-11-22&to=2026-11-22&tz=Asia/Tokyo`,
    );
    const summary = (await response.json()) as {
      totals: {
        eventsCreated: number;
        availabilitySubmissions: number;
        slotConfirms: number;
        pageViews: number;
        uniqueVisitors: number;
        internal: number;
        maybeEnabled: number;
        maybeDisabled: number;
      };
      daily: Array<{
        date: string;
        eventsCreated: number;
        availabilitySubmissions: number;
        slotConfirms: number;
      }>;
    };

    // Assert — the stored test rows leave the human day; the ordinary event stays
    assert.equal(response.status, 200);
    assert.equal(summary.totals.eventsCreated, 1);
    assert.equal(summary.totals.availabilitySubmissions, 1);
    assert.equal(summary.totals.slotConfirms, 1);
    assert.equal(summary.totals.pageViews, 1);
    assert.equal(summary.totals.uniqueVisitors, 1);
    assert.equal(summary.totals.internal, 3);
    assert.equal(summary.totals.maybeEnabled, 0);
    assert.equal(summary.totals.maybeDisabled, 1);
    assert.equal(summary.daily[0]?.date, "2026-11-22");
    assert.equal(summary.daily[0]?.eventsCreated, 1);
    assert.equal(summary.daily[0]?.availabilitySubmissions, 1);
    assert.equal(summary.daily[0]?.slotConfirms, 1);
  });
});
