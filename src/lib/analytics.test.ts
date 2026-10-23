import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  aggregateAnalytics,
  analyticsRangeBounds,
  bucketDate,
  resolveTimeZone,
} from "./analytics-aggregate";
import {
  classifyUserAgent,
  createPageViewDeduper,
  isBotUserAgent,
  PAGE_VIEW_DEDUP_MS,
  isProductHuntRef,
  refFromReferrerHost,
  refFromSearchParams,
  referrerHost,
  resolveVisitRef,
  sanitizePath,
  sanitizeRef,
  sanitizeUtm,
  sanitizeVisitorId,
  utmFromSearchParams,
} from "./analytics-shared";

describe("sanitizeVisitorId", () => {
  it("accepts a random UUID and rejects email-like PII", () => {
    // Arrange
    const uuid = "550e8400-e29b-41d4-a716-446655440000";

    // Act / Assert
    assert.equal(sanitizeVisitorId(uuid), uuid);
    assert.equal(sanitizeVisitorId("user@example.com"), null);
    assert.equal(sanitizeVisitorId("short"), null);
    assert.equal(sanitizeVisitorId(null), null);
  });
});

describe("sanitizePath", () => {
  it("strips query strings so organizer keys never become analytics paths", () => {
    // Arrange
    const raw = "/e/abc/results?key=super-secret";

    // Act
    const path = sanitizePath(raw);

    // Assert
    assert.equal(path, "/e/abc/results");
    assert.equal(sanitizePath("https://evil.example/"), null);
    assert.equal(sanitizePath("/"), "/");
  });
});

describe("isBotUserAgent", () => {
  it("ignores obvious crawlers and unfurl bots but not a normal Chrome UA", () => {
    // Arrange
    const chrome =
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36";
    const slack = "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)";
    const google = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";

    // Act / Assert
    assert.equal(isBotUserAgent(chrome), false);
    assert.equal(isBotUserAgent(slack), true);
    assert.equal(isBotUserAgent(google), true);
    assert.equal(isBotUserAgent(""), false);
    assert.equal(isBotUserAgent(null), false);
    assert.equal(isBotUserAgent("curl/8.7.1"), true);
    assert.equal(
      isBotUserAgent(
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/129.0.0.0 Safari/537.36",
      ),
      true,
    );
  });
});

describe("classifyUserAgent", () => {
  it("labels bots, phones, and desktop browsers separately", () => {
    // Arrange
    const chrome =
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36";
    const iphone =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";

    // Act / Assert
    assert.equal(classifyUserAgent(chrome), "desktop");
    assert.equal(classifyUserAgent(iphone), "mobile");
    assert.equal(classifyUserAgent("Mozilla/5.0 (compatible; Googlebot/2.1)"), "bot");
    assert.equal(classifyUserAgent("Playwright/1.49"), "bot");
    assert.equal(classifyUserAgent(null), "desktop");
  });
});

describe("utm query values", () => {
  it("keeps campaign tags and drops empty or unsafe values", () => {
    // Arrange
    const params = new URLSearchParams(
      "utm_source=newsletter&utm_medium=email&utm_campaign=oct-2026",
    );

    // Act
    const utm = utmFromSearchParams(params);

    // Assert
    assert.deepEqual(utm, {
      source: "newsletter",
      medium: "email",
      campaign: "oct-2026",
    });
    assert.equal(utmFromSearchParams(new URLSearchParams("q=日程")), null);
    assert.equal(sanitizeUtm("has space"), null);
    assert.equal(sanitizeUtm("ok_tag"), "ok_tag");
  });
});

describe("visit ref", () => {
  it("keeps ?ref= and treats a producthunt.com referrer as producthunt", () => {
    // Arrange
    const params = new URLSearchParams("ref=ProductHunt&utm_source=ph");

    // Act / Assert
    assert.equal(refFromSearchParams(params), "producthunt");
    assert.equal(sanitizeRef("has space"), null);
    assert.equal(sanitizeRef("newsletter"), "newsletter");
    assert.equal(refFromReferrerHost("www.producthunt.com"), "producthunt");
    assert.equal(refFromReferrerHost("producthunt.com"), "producthunt");
    assert.equal(refFromReferrerHost("news.ycombinator.com"), null);
    assert.equal(resolveVisitRef(["producthunt"], "google.com"), "producthunt");
    assert.equal(resolveVisitRef([null], "www.producthunt.com"), "producthunt");
    assert.equal(resolveVisitRef(["newsletter"], "producthunt.com"), "newsletter");
    assert.equal(resolveVisitRef([null, ""], "t.co"), null);
    assert.equal(isProductHuntRef("ProductHunt"), true);
    assert.equal(isProductHuntRef("newsletter"), false);
  });
});

describe("referrerHost", () => {
  it("stores the external hostname and treats same-origin navigation as direct", () => {
    // Arrange
    const site = "https://autoki.app";

    // Act / Assert
    assert.equal(referrerHost("https://t.co/abc", site), "t.co");
    assert.equal(referrerHost("https://www.google.com/search?q=日程調整", site), "google.com");
    assert.equal(referrerHost("https://autoki.app/create", site), null);
    assert.equal(referrerHost("", site), null);
  });
});

describe("time zone day buckets", () => {
  it("places a late-UTC instant on the next calendar day in Asia/Tokyo", () => {
    // Arrange
    const instant = "2026-09-09T15:30:00.000Z";

    // Act / Assert
    assert.equal(bucketDate(instant, "UTC"), "2026-09-09");
    assert.equal(bucketDate(instant, "Asia/Tokyo"), "2026-09-10");
    assert.equal(resolveTimeZone("Asia/Tokyo"), "Asia/Tokyo");
    assert.equal(resolveTimeZone("Not/AZone"), "UTC");
  });

  it("interprets from/to bounds as JST midnight instead of UTC midnight", () => {
    // Arrange / Act
    const bounds = analyticsRangeBounds("2026-09-10", "2026-09-10", "Asia/Tokyo");

    // Assert
    assert.equal(bounds.start, "2026-09-09T15:00:00.000Z");
    assert.equal(bounds.end, "2026-09-10T14:59:59.999Z");
  });
});

describe("page view remount dedupe", () => {
  it("records one page_view per path inside the remount window then allows a later navigation", () => {
    // Arrange
    const deduper = createPageViewDeduper();
    const t0 = 1_000_000;

    // Act
    const first = deduper.shouldRecord("/", t0);
    const remount = deduper.shouldRecord("/", t0 + 10);
    const later = deduper.shouldRecord("/", t0 + PAGE_VIEW_DEDUP_MS + 1);
    const otherPath = deduper.shouldRecord("/create", t0 + 20);

    // Assert
    assert.equal(first, true);
    assert.equal(remount, false);
    assert.equal(later, true);
    assert.equal(otherPath, true);
  });
});

describe("aggregateAnalytics", () => {
  it("counts unique visitors per JST day and does not sum daily uniques into totals", () => {
    // Arrange
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-09-09T15:10:00.000Z",
        visitorId: "visitor-aaaaaaaaaaaa",
        path: "/",
        referrerHost: "t.co",
      },
      {
        type: "page_view",
        createdAt: "2026-09-09T15:20:00.000Z",
        visitorId: "visitor-aaaaaaaaaaaa",
        path: "/",
        referrerHost: null,
      },
      {
        type: "page_view",
        createdAt: "2026-09-10T01:00:00.000Z",
        visitorId: "visitor-bbbbbbbbbbbb",
        path: "/create",
        referrerHost: null,
      },
      {
        type: "page_view",
        createdAt: "2026-09-10T01:05:00.000Z",
        visitorId: "visitor-aaaaaaaaaaaa",
        path: "/create",
        referrerHost: null,
      },
      {
        type: "create_event",
        createdAt: "2026-09-10T01:06:00.000Z",
        visitorId: "visitor-aaaaaaaaaaaa",
        path: "/create",
        referrerHost: null,
      },
    ];

    // Act
    const utc = aggregateAnalytics(rows, "UTC");
    const jst = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert — UTC still has two calendar days; JST folds the first two views onto 2026-09-10
    assert.equal(utc.daily.length, 2);
    assert.equal(utc.daily[0]?.date, "2026-09-09");
    assert.equal(utc.daily[0]?.pageViews, 2);
    assert.equal(utc.daily[0]?.uniqueVisitors, 1);
    assert.equal(jst.daily.length, 1);
    assert.equal(jst.daily[0]?.date, "2026-09-10");
    assert.equal(jst.daily[0]?.pageViews, 4);
    assert.equal(jst.daily[0]?.uniqueVisitors, 2);
    assert.equal(jst.daily[0]?.eventsCreated, 1);
    assert.equal(jst.totals.pageViews, 4);
    assert.equal(jst.totals.uniqueVisitors, 2);
    assert.equal(jst.totals.eventsCreated, 1);
    assert.deepEqual(jst.paths, [
      { path: "/", pageViews: 2, uniqueVisitors: 1 },
      { path: "/create", pageViews: 2, uniqueVisitors: 2 },
    ]);
    assert.deepEqual(jst.referrers, [
      { host: "(direct)", pageViews: 3, uniqueVisitors: 2 },
      { host: "t.co", pageViews: 1, uniqueVisitors: 1 },
    ]);
  });

  it("reads path from legacy metadata JSON when the new column is empty", () => {
    // Arrange
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-09-09T00:00:00.000Z",
        visitorId: null,
        path: null,
        referrerHost: null,
        metadata: '{"path":"/e/legacy"}',
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "UTC");

    // Assert
    assert.equal(summary.totals.pageViews, 1);
    assert.equal(summary.totals.uniqueVisitors, 0);
    assert.deepEqual(summary.paths, [
      { path: "/e/legacy", pageViews: 1, uniqueVisitors: 0 },
    ]);
    assert.equal(summary.totals.bots, 0);
    assert.equal(summary.totals.internal, 0);
    assert.deepEqual(summary.utm, []);
  });

  it("excludes bots and internal browsers from unique visitors and page views", () => {
    // Arrange
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-10-18T01:00:00.000Z",
        visitorId: "visitor-humanhumanhum",
        path: "/",
        referrerHost: null,
        uaClass: "desktop",
        internal: 0,
        utmSource: "newsletter",
        utmMedium: "email",
        utmCampaign: "oct",
      },
      {
        type: "page_view",
        createdAt: "2026-10-18T01:05:00.000Z",
        visitorId: "visitor-botbotbotbot11",
        path: "/",
        referrerHost: null,
        uaClass: "bot",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-10-18T01:06:00.000Z",
        visitorId: "visitor-internalint1",
        path: "/create",
        referrerHost: null,
        uaClass: "desktop",
        internal: 1,
      },
      {
        type: "create_event",
        createdAt: "2026-10-18T01:07:00.000Z",
        visitorId: "visitor-internalint1",
        path: "/create",
        uaClass: "desktop",
        internal: 1,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "UTC");

    // Assert
    assert.equal(summary.totals.pageViews, 1);
    assert.equal(summary.totals.uniqueVisitors, 1);
    assert.equal(summary.totals.eventsCreated, 0);
    assert.equal(summary.totals.total, 1);
    assert.equal(summary.totals.bots, 1);
    assert.equal(summary.totals.internal, 2);
    assert.deepEqual(summary.paths, [{ path: "/", pageViews: 1, uniqueVisitors: 1 }]);
    assert.deepEqual(summary.utm, [
      {
        source: "newsletter",
        medium: "email",
        campaign: "oct",
        pageViews: 1,
        uniqueVisitors: 1,
      },
    ]);
  });

  it("counts demo views and completions apart from real availability submissions", () => {
    // Arrange
    const rows = [
      {
        type: "demo_view",
        createdAt: "2026-10-20T01:00:00.000Z",
        visitorId: "visitor-demodemodemo1",
        path: "/demo",
        internal: 0,
      },
      {
        type: "demo_complete",
        createdAt: "2026-10-20T01:01:00.000Z",
        visitorId: "visitor-demodemodemo1",
        path: "/demo",
        internal: 0,
      },
      {
        type: "availability_submit",
        createdAt: "2026-10-20T01:02:00.000Z",
        visitorId: "visitor-realeventuser1",
        path: "/e/abc",
        internal: 0,
      },
      {
        type: "demo_view",
        createdAt: "2026-10-20T01:03:00.000Z",
        visitorId: "visitor-internalint1",
        path: "/en/demo",
        internal: 1,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "UTC");

    // Assert
    assert.equal(summary.totals.demoViews, 1);
    assert.equal(summary.totals.demoCompletions, 1);
    assert.equal(summary.totals.availabilitySubmissions, 1);
    assert.equal(summary.totals.internal, 1);
    assert.equal(summary.totals.total, 3);
    assert.equal(summary.daily[0]?.demoViews, 1);
    assert.equal(summary.daily[0]?.demoCompletions, 1);
  });

  it("counts create-prompt clicks in totals and still returns the existing counters", () => {
    // Arrange
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-10-21T01:00:00.000Z",
        visitorId: "visitor-participant01",
        path: "/e/abc",
        internal: 0,
        utmSource: "line",
        utmMedium: "share",
        utmCampaign: null,
      },
      {
        type: "cta_click",
        createdAt: "2026-10-21T01:02:00.000Z",
        visitorId: "visitor-participant01",
        path: "/e/abc",
        metadata: '{"placement":"participant_cta"}',
        internal: 0,
      },
      {
        type: "cta_click",
        createdAt: "2026-10-21T01:03:00.000Z",
        visitorId: "visitor-internalint1",
        path: "/e/abc",
        metadata: '{"placement":"footer"}',
        internal: 1,
      },
      {
        type: "availability_submit",
        createdAt: "2026-10-21T01:01:00.000Z",
        visitorId: "visitor-participant01",
        path: "/e/abc",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "UTC");

    // Assert
    assert.equal(summary.totals.ctaClicks, 1);
    assert.equal(summary.totals.pageViews, 1);
    assert.equal(summary.totals.availabilitySubmissions, 1);
    assert.equal(summary.totals.eventsCreated, 0);
    assert.equal(summary.totals.internal, 1);
    assert.equal(summary.totals.total, 3);
    assert.equal(summary.daily[0]?.ctaClicks, 1);
    assert.equal(summary.utm[0]?.source, "line");
    assert.equal(summary.utm[0]?.medium, "share");
  });

  it("counts Google Calendar and .ics clicks and leaves internal ones out of the total", () => {
    // Arrange
    const rows = [
      {
        type: "calendar_add",
        createdAt: "2026-10-22T01:00:00.000Z",
        visitorId: "visitor-calendaruser1",
        path: "/e/abc/results",
        metadata: '{"type":"google","eventId":"abc"}',
        internal: 0,
      },
      {
        type: "calendar_add",
        createdAt: "2026-10-22T01:01:00.000Z",
        visitorId: "visitor-calendaruser1",
        path: "/e/abc",
        metadata: '{"type":"ics","eventId":"abc"}',
        internal: 0,
      },
      {
        type: "calendar_add",
        createdAt: "2026-10-22T01:02:00.000Z",
        visitorId: "visitor-internalint1",
        path: "/e/abc",
        metadata: '{"type":"google"}',
        internal: 1,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "UTC");

    // Assert
    assert.equal(summary.totals.calendarAdds, 2);
    assert.equal(summary.totals.internal, 1);
    assert.equal(summary.totals.total, 2);
    assert.equal(summary.daily[0]?.calendarAdds, 2);
    assert.equal(summary.totals.ctaClicks, 0);
  });

  it("breaks page views down by ref and leaves bots, internal traffic, and direct visits out", () => {
    // Arrange
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-10-27T01:00:00.000Z",
        visitorId: "visitor-phvisitor0001",
        path: "/",
        referrerHost: "producthunt.com",
        ref: "producthunt",
        uaClass: "desktop",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-10-27T01:01:00.000Z",
        visitorId: "visitor-phvisitor0001",
        path: "/en",
        referrerHost: "(direct)",
        ref: "producthunt",
        uaClass: "desktop",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-10-27T01:02:00.000Z",
        visitorId: "visitor-phvisitor0002",
        path: "/en",
        referrerHost: null,
        ref: "producthunt",
        uaClass: "mobile",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-10-27T01:03:00.000Z",
        visitorId: "visitor-newsletter001",
        path: "/",
        ref: "newsletter",
        uaClass: "desktop",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-10-27T01:04:00.000Z",
        visitorId: "visitor-legacyph00001",
        path: "/",
        referrerHost: "producthunt.com",
        ref: null,
        uaClass: "desktop",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-10-27T01:05:00.000Z",
        visitorId: "visitor-directdirect1",
        path: "/",
        referrerHost: null,
        ref: null,
        uaClass: "desktop",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-10-27T01:06:00.000Z",
        visitorId: "visitor-botbotbotbot11",
        path: "/",
        ref: "producthunt",
        uaClass: "bot",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-10-27T01:07:00.000Z",
        visitorId: "visitor-internalint1",
        path: "/",
        ref: "producthunt",
        uaClass: "desktop",
        internal: 1,
      },
      {
        type: "create_event",
        createdAt: "2026-10-27T01:08:00.000Z",
        visitorId: "visitor-phvisitor0001",
        path: "/en/create",
        ref: "producthunt",
        uaClass: "desktop",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "UTC");

    // Assert — existing human totals ignore bots and internal rows
    assert.equal(summary.totals.pageViews, 6);
    assert.equal(summary.totals.uniqueVisitors, 5);
    assert.equal(summary.totals.eventsCreated, 1);
    assert.equal(summary.totals.bots, 1);
    assert.equal(summary.totals.internal, 1);
    assert.equal(summary.totals.total, 7);
    assert.deepEqual(summary.refs, [
      { ref: "producthunt", pageViews: 4, uniqueVisitors: 3 },
      { ref: "newsletter", pageViews: 1, uniqueVisitors: 1 },
    ]);
    assert.equal(
      summary.referrers.some((row) => row.host === "producthunt.com"),
      true,
    );
  });
});
