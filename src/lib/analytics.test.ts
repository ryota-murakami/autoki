import assert from "node:assert/strict";
import { afterEach, describe, it, test } from "vitest";
import { createClient } from "@libsql/client";
import { NextRequest } from "next/server";
import { ensureDb, resetDbForTests, setDbClientForTests } from "./db";
import { events } from "./db/schema";
import {
  analyticsContextFromRequest,
  analyticsSummaryAllowed,
  isAnalyticsType,
  listTestEventIds,
  mergeUtm,
  readVisitorIdFromRequest,
  serverAnalyticsFromRequest,
  trackAnalytics,
  trackAnalyticsSafe,
} from "./analytics";
import {
  aggregateAnalytics,
  analyticsRangeBounds,
  bucketDate,
  CREATE_TEMPLATE_NONE,
  pathFromRow,
  refFromRow,
  resolveTimeZone,
  DISTRIBUTED_CRAWLER_MAX_TOP_COUNTRY_SHARE,
  DISTRIBUTED_CRAWLER_MIN_COUNTRIES,
  DISTRIBUTED_CRAWLER_MIN_PATHS,
  DISTRIBUTED_CRAWLER_MIN_VISITORS,
  SUSPECTED_CRAWLER_MAX_SPAN_MS,
  typeToSummaryKey,
} from "./analytics-aggregate";
import {
  classifyUserAgent,
  countryFromVercelHeader,
  answerFunnelKey,
  claimAnswerFunnelStep,
  isCreateValidationReason,
  createEngagementScheduler,
  createPageViewDeduper,
  ENGAGE_VISIBLE_MS,
  isBotUserAgent,
  PAGE_VIEW_DEDUP_MS,
  primaryLanguageSubtag,
  shouldScheduleEngagement,
  internalCookieAction,
  isInternalTraffic,
  isLoopbackReferrerHost,
  pageUrlMarksInternal,
  isTestEventTitle,
  resolveStoredInternalFlag,
  isProductHuntRef,
  refFromReferrerHost,
  refFromSearchParams,
  referrerHost,
  resolveVisitRef,
  sanitizeAnalyticsMetadata,
  isUntrackedDocumentPath,
  languageSwitchMetadata,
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

describe("language switch metadata", () => {
  it("stores from, to, and the page path for a language switch", () => {
    // Arrange / Act — the created URL's key must not be stored
    const home = languageSwitchMetadata("ja", "ko", "/");
    const created = languageSwitchMetadata("ko", "ja", "/ko/e/h1BBVoe69P/created?key=secret");
    const dropped = languageSwitchMetadata("en", "ja", "https://evil.example/");

    // Assert
    assert.deepEqual(home, { from: "ja", to: "ko", path: "/" });
    assert.deepEqual(created, { from: "ko", to: "ja", path: "/ko/e/h1BBVoe69P/created" });
    assert.deepEqual(dropped, { from: "en", to: "ja", path: "/" });
  });
});

describe("page-view tracking", () => {
  it("leaves /llms.txt out of page-view tracking", () => {
    // Arrange
    const agentFile = "/llms.txt";
    const slashed = "/llms.txt/";

    // Act / Assert
    assert.equal(isUntrackedDocumentPath(agentFile), true);
    assert.equal(isUntrackedDocumentPath(slashed), true);
    assert.equal(isUntrackedDocumentPath("/"), false);
    assert.equal(isUntrackedDocumentPath("/create"), false);
    assert.equal(isUntrackedDocumentPath("/en"), false);
    assert.equal(isUntrackedDocumentPath("/en/create"), false);
    assert.equal(isUntrackedDocumentPath("/e/abc/opengraph-image"), true);
    assert.equal(isUntrackedDocumentPath("/e/abc/opengraph-image-1qystc"), true);
    assert.equal(isUntrackedDocumentPath("/e/abc/opengraph-image-1qystc/"), true);
    assert.equal(isUntrackedDocumentPath("/en/e/abc/opengraph-image-1mfkpi"), true);
    assert.equal(isUntrackedDocumentPath("/ko/e/abc/opengraph-image-11fy2y"), true);
    assert.equal(isUntrackedDocumentPath("/e/abc"), false);
    assert.equal(isUntrackedDocumentPath("/ko"), false);
    assert.equal(isUntrackedDocumentPath("/ko/create"), false);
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

  it("classifies preview fetchers and uptime checks as bots without flagging real browsers", () => {
    // Arrange
    const humans = [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:130.0) Gecko/20100101 Firefox/130.0",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Safari/605.1.15",
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36 Edg/129.0.0.0",
      "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36",
      "Mozilla/5.0 (Linux; Android 10; CUBOT_X30) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36",
      "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.0.0 Mobile Safari/537.36 DuckDuckGo/5",
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 YaBrowser/24.1.0.0 Safari/537.36",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21F90 [FBAN/FBIOS;FBDV/iPhone15,2]",
    ];
    const bots = [
      "Mozilla/5.0 (compatible; UptimeRobot/2.0; http://www.uptimerobot.com/)",
      "Mozilla/5.0 (compatible; Pinterestbot/1.0; +http://www.pinterest.com/bot.html)",
      "Mozilla/5.0 (compatible; redditbot/1.0; +http://www.reddit.com/feedback)",
      "Mozilla/5.0 (compatible; vercel-screenshot/1.0; +https://vercel.com)",
      "meta-externalfetcher/1.1",
      "meta-externalagent/1.1",
      "Slack-ImgProxy (+https://api.slack.com/robots)",
      "node-fetch/1.0 (+https://github.com/bitinn/node-fetch)",
      "Checkly/1.0 (https://www.checklyhq.com)",
      "GoogleHC/1.0",
      "Site24x7",
      "Mozilla/5.0 (compatible; Quora Link Preview/1.0; +https://www.quora.com)",
      "Mozilla/5.0 (compatible; msnbot/2.0; +http://search.msn.com/msnbot.htm)",
      "BetterUptimeBot/1.0 (+https://betteruptime.com/)",
      "Mozilla/5.0 (compatible; vkShare; +http://vk.com/dev/Share)",
    ];

    // Act / Assert
    for (const ua of humans) {
      assert.equal(isBotUserAgent(ua), false, ua);
    }
    for (const ua of bots) {
      assert.equal(isBotUserAgent(ua), true, ua);
    }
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
    assert.deepEqual(utmFromSearchParams(new URLSearchParams("s=copy")), {
      source: "copy",
      medium: "share",
      campaign: null,
    });
    assert.deepEqual(utmFromSearchParams(new URLSearchParams("s=line")), {
      source: "line",
      medium: "share",
      campaign: null,
    });
    assert.deepEqual(utmFromSearchParams(new URLSearchParams("s=confirm-copy")), {
      source: "copy",
      medium: "confirm",
      campaign: null,
    });
    assert.deepEqual(
      utmFromSearchParams(new URLSearchParams("utm_source=copy&utm_medium=confirm")),
      { source: "copy", medium: "confirm", campaign: null },
    );
    assert.equal(utmFromSearchParams(new URLSearchParams("s=newsletter")), null);
    assert.deepEqual(
      utmFromSearchParams(new URLSearchParams("utm_source=newsletter&s=copy")),
      { source: "newsletter", medium: null, campaign: null },
    );
    assert.equal(sanitizeUtm("has space"), null);
    assert.equal(sanitizeUtm("ok_tag"), "ok_tag");
    assert.deepEqual(
      utmFromSearchParams(new URLSearchParams("utm_source=event&utm_medium=organizer_copy")),
      { source: "event", medium: "organizer_copy", campaign: null },
    );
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
    assert.equal(referrerHost("http://localhost:43123/create", site), "localhost");
    assert.equal(referrerHost("http://127.0.0.1:43123/create", site), "127.0.0.1");
  });
});

describe("loopback referrers", () => {
  it("treats localhost and 127.0.0.1 as internal traffic", () => {
    // Arrange / Act / Assert
    assert.equal(isLoopbackReferrerHost("localhost"), true);
    assert.equal(isLoopbackReferrerHost("127.0.0.1"), true);
    assert.equal(isLoopbackReferrerHost("[::1]"), true);
    assert.equal(isLoopbackReferrerHost("localhost:43123"), true);
    assert.equal(isLoopbackReferrerHost("google.com"), false);
    assert.equal(isLoopbackReferrerHost(null), false);
    assert.equal(isInternalTraffic({ cookie: null, referrerHostName: "127.0.0.1" }), true);
    assert.equal(isInternalTraffic({ cookie: "1", referrerHostName: "google.com" }), true);
    assert.equal(isInternalTraffic({ cookie: null, referrerHostName: "google.com" }), false);
  });

  it("marks a loopback Referer internal on the request context", () => {
    // Arrange
    const local = new NextRequest("https://autoki.app/api/analytics", {
      headers: { referer: "http://127.0.0.1:43123/create" },
    });
    const live = new NextRequest("https://autoki.app/api/analytics", {
      headers: { referer: "https://autoki.app/e/abc" },
    });

    // Act
    const localContext = analyticsContextFromRequest(local);
    const liveContext = analyticsContextFromRequest(live);

    // Assert — a dev check is internal; a same-site production visit is not
    assert.equal(localContext.internal, 1);
    assert.equal(localContext.referrerHost, "127.0.0.1");
    assert.equal(liveContext.internal, 0);
    assert.equal(liveContext.referrerHost, null);
  });

  it("keeps the post-create page view internal when the redirect still has internal=1", () => {
    // Arrange — cookie not stored yet; the created URL still carries the flag
    const created = new NextRequest("https://autoki.app/api/analytics", {
      headers: {
        referer: "https://autoki.app/e/abc/created?key=secret&internal=1",
      },
    });
    const plain = new NextRequest("https://autoki.app/api/analytics", {
      headers: { referer: "https://autoki.app/e/abc/created?key=secret" },
    });

    // Act
    const createdContext = analyticsContextFromRequest(created);
    const plainContext = analyticsContextFromRequest(plain);

    // Assert — same-origin, no cookie, but the flag on the page URL still excludes it
    assert.equal(createdContext.internal, 1);
    assert.equal(createdContext.referrerHost, null);
    assert.equal(plainContext.internal, 0);
    assert.equal(
      isInternalTraffic({
        cookie: null,
        referrerHostName: null,
        pageUrl: "https://autoki.app/e/abc/created?key=secret&internal=1",
      }),
      true,
    );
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
        type: "create_title_input",
        createdAt: "2026-09-10T01:00:30.000Z",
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
      { path: "/", pageViews: 2, uniqueVisitors: 1, engagedVisitors: 0 },
      { path: "/create", pageViews: 2, uniqueVisitors: 2, engagedVisitors: 0 },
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
      { path: "/e/legacy", pageViews: 1, uniqueVisitors: 0, engagedVisitors: 0 },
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
    assert.deepEqual(summary.paths, [
      { path: "/", pageViews: 1, uniqueVisitors: 1, engagedVisitors: 0 },
    ]);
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

  it("counts an answer-done create click in the same cta total as the older pill", () => {
    // Arrange
    const rows = [
      {
        type: "cta_click",
        createdAt: "2026-11-28T01:00:00.000Z",
        visitorId: "visitor-answerdone0001",
        path: "/e/abc",
        metadata: '{"placement":"answer_done_create","eventId":"abc"}',
        internal: 0,
      },
      {
        type: "cta_click",
        createdAt: "2026-11-28T01:05:00.000Z",
        visitorId: "visitor-answerdone0002",
        path: "/e/def",
        metadata: '{"placement":"participant_cta"}',
        internal: 0,
      },
      {
        type: "availability_submit",
        createdAt: "2026-11-28T00:59:00.000Z",
        visitorId: "visitor-answerdone0001",
        path: "/e/abc",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert — a new placement still lands in ctaClicks and leaves the other counters alone
    assert.equal(summary.totals.ctaClicks, 2);
    assert.equal(summary.totals.availabilitySubmissions, 1);
    assert.equal(summary.totals.eventsCreated, 0);
    assert.equal(summary.totals.pageViews, 0);
    assert.equal(summary.daily[0]?.ctaClicks, 2);
  });

  it("lists organizer_copy in the utm table when create is opened from that link", () => {
    // Arrange
    const rows = [
      {
        type: "cta_click",
        createdAt: "2026-11-26T00:59:00.000Z",
        visitorId: "visitor-organizer0001",
        path: "/e/abc/created",
        metadata: '{"placement":"organizer_copy","path":"/e/abc"}',
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-26T01:00:00.000Z",
        visitorId: "visitor-organizer0001",
        path: "/create",
        internal: 0,
        utmSource: "event",
        utmMedium: "organizer_copy",
        utmCampaign: null,
      },
      {
        type: "cta_click",
        createdAt: "2026-11-26T01:01:00.000Z",
        visitorId: "visitor-internalint1",
        path: "/e/abc/created",
        metadata: '{"placement":"organizer_copy"}',
        internal: 1,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "UTC");

    // Assert
    assert.equal(summary.totals.ctaClicks, 1);
    assert.equal(summary.totals.pageViews, 1);
    assert.equal(summary.totals.internal, 1);
    assert.deepEqual(summary.utm, [
      {
        source: "event",
        medium: "organizer_copy",
        campaign: "(none)",
        pageViews: 1,
        uniqueVisitors: 1,
      },
    ]);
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
    assert.equal(summary.totals.eventEdits, 0);
  });

  it("counts organizer edits apart from events created", () => {
    // Arrange
    const rows = [
      {
        type: "create_event",
        createdAt: "2026-10-28T01:00:00.000Z",
        visitorId: "visitor-organizer0001",
        path: "/create",
      },
      {
        type: "event_edit",
        createdAt: "2026-10-28T01:05:00.000Z",
        visitorId: "visitor-organizer0001",
        path: "/e/abc/edit",
        metadata: '{"eventId":"abc","structural":true,"answerCount":0}',
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "UTC");

    // Assert — an edit must not look like a second event.
    assert.equal(summary.totals.eventsCreated, 1);
    assert.equal(summary.totals.eventEdits, 1);
    assert.equal(summary.totals.total, 2);
    assert.equal(summary.daily[0]?.eventEdits, 1);
    assert.equal(summary.daily[0]?.eventsCreated, 1);
  });

  it("leaves localhost and 127.0.0.1 referrers out of visitors", () => {
    // Arrange — stored before the internal flag, so the host is the only signal
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-11-01T01:00:00.000Z",
        visitorId: "visitor-localdev000001",
        path: "/",
        referrerHost: "localhost",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-01T01:01:00.000Z",
        visitorId: "visitor-localdev000002",
        path: "/create",
        referrerHost: null,
        metadata: '{"referrer":"http://127.0.0.1:43123/create"}',
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-01T01:02:00.000Z",
        visitorId: "visitor-realperson0001",
        path: "/",
        referrerHost: "google.com",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "UTC");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 1);
    assert.equal(summary.totals.pageViews, 1);
    assert.equal(summary.totals.internal, 2);
    assert.equal(summary.totals.total, 1);
    assert.equal(
      summary.referrers.some((row) => row.host === "localhost" || row.host === "127.0.0.1"),
      false,
    );
  });

  it("counts a confirmed slot apart from calendar adds and new events", () => {
    // Arrange — an internal confirm must not look like a real one
    const rows = [
      {
        type: "slot_confirm",
        createdAt: "2026-10-29T01:00:00.000Z",
        visitorId: "visitor-organizer0001",
        path: "/e/abc/results",
        metadata: '{"eventId":"abc","slotKey":"2026-10-28T18:00"}',
        internal: 0,
      },
      {
        type: "slot_confirm",
        createdAt: "2026-10-29T01:05:00.000Z",
        visitorId: "visitor-internalint1",
        path: "/e/abc/results",
        internal: 1,
      },
      {
        type: "calendar_add",
        createdAt: "2026-10-29T01:06:00.000Z",
        visitorId: "visitor-organizer0001",
        path: "/e/abc/results",
        metadata: '{"type":"google"}',
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "UTC");

    // Assert
    assert.equal(summary.totals.slotConfirms, 1);
    assert.equal(summary.totals.calendarAdds, 1);
    assert.equal(summary.totals.eventsCreated, 0);
    assert.equal(summary.totals.internal, 1);
    assert.equal(summary.totals.total, 2);
    assert.equal(summary.daily[0]?.slotConfirms, 1);
    assert.equal(summary.daily[0]?.calendarAdds, 1);
  });

  test("counts a copied decided-time message apart from calendar adds and internal checks", () => {
    // Arrange — copying the LINE paste is not a calendar add
    const rows = [
      {
        type: "confirm_share_copy",
        createdAt: "2026-10-29T02:00:00.000Z",
        visitorId: "visitor-organizer0001",
        path: "/e/abc/results",
        internal: 0,
      },
      {
        type: "confirm_share_copy",
        createdAt: "2026-10-29T02:05:00.000Z",
        visitorId: "visitor-internalint1",
        path: "/e/abc/results",
        internal: 1,
      },
      {
        type: "calendar_add",
        createdAt: "2026-10-29T02:06:00.000Z",
        visitorId: "visitor-guest00000001",
        path: "/e/abc",
        metadata: '{"type":"google"}',
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "UTC");

    // Assert
    assert.equal(summary.totals.confirmShareCopies, 1);
    assert.equal(summary.totals.shareClicks, 0);
    assert.equal(summary.totals.calendarAdds, 1);
    assert.equal(summary.totals.slotConfirms, 0);
    assert.equal(summary.totals.internal, 1);
    assert.equal(summary.daily[0]?.confirmShareCopies, 1);
    assert.equal(summary.daily[0]?.shareClicks, 0);
  });

  test("counts organizer share clicks by day and leaves the decided-time copy on its own counter", () => {
    // Arrange — two real presses one day, one the next, plus an internal press and the decided-time paste
    const rows = [
      {
        type: "share_click",
        createdAt: "2026-11-16T01:00:00.000Z",
        visitorId: "visitor-organizer0001",
        path: "/e/abc/created",
        metadata: '{"eventId":"abc","placement":"created","channel":"copy"}',
        internal: 0,
      },
      {
        type: "share_click",
        createdAt: "2026-11-16T15:00:00.000Z",
        visitorId: "visitor-organizer0001",
        path: "/e/abc/results",
        metadata: '{"eventId":"abc","placement":"results","channel":"line"}',
        internal: 0,
      },
      {
        type: "share_click",
        createdAt: "2026-11-17T01:00:00.000Z",
        visitorId: "visitor-organizer0002",
        path: "/e/def/results",
        metadata: '{"eventId":"def","placement":"results","channel":"native"}',
        internal: 0,
      },
      {
        type: "share_click",
        createdAt: "2026-11-16T02:00:00.000Z",
        visitorId: "visitor-internalint1",
        path: "/e/abc/results",
        metadata: '{"eventId":"abc","placement":"results","channel":"copy"}',
        internal: 1,
      },
      {
        type: "confirm_share_copy",
        createdAt: "2026-11-16T03:00:00.000Z",
        visitorId: "visitor-organizer0001",
        path: "/e/abc/results",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "UTC");

    // Assert
    assert.equal(isAnalyticsType("share_click"), true);
    assert.equal(typeToSummaryKey("share_click"), "shareClicks");
    assert.equal(summary.totals.shareClicks, 3);
    assert.equal(summary.totals.confirmShareCopies, 1);
    assert.equal(summary.totals.shareOpens, 0);
    assert.equal(summary.totals.internal, 1);
    assert.equal(summary.totals.total, 4);
    assert.equal(summary.daily[0]?.date, "2026-11-16");
    assert.equal(summary.daily[0]?.shareClicks, 2);
    assert.equal(summary.daily[0]?.confirmShareCopies, 1);
    assert.equal(summary.daily[1]?.date, "2026-11-17");
    assert.equal(summary.daily[1]?.shareClicks, 1);
    assert.equal(summary.daily[1]?.confirmShareCopies, 0);
  });

  it("counts a language switch and leaves an internal click out", () => {
    // Arrange — the 12/7 trace would have been one of these if the header was clicked
    const rows = [
      {
        type: "language_switch",
        createdAt: "2026-12-07T07:39:24.000Z",
        visitorId: "visitor-organizer0001",
        path: "/",
        metadata: '{"from":"ja","to":"ko","path":"/"}',
        internal: 0,
      },
      {
        type: "language_switch",
        createdAt: "2026-12-07T07:45:08.000Z",
        visitorId: "visitor-internalint1",
        path: "/ko/e/h1BBVoe69P/created",
        metadata: '{"from":"ko","to":"ja","path":"/ko/e/h1BBVoe69P/created"}',
        internal: 1,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "UTC");

    // Assert
    assert.equal(isAnalyticsType("language_switch"), true);
    assert.equal(typeToSummaryKey("language_switch"), "languageSwitches");
    assert.equal(summary.totals.languageSwitches, 1);
    assert.equal(summary.totals.internal, 1);
    assert.equal(summary.totals.total, 1);
    assert.equal(summary.daily[0]?.date, "2026-12-07");
    assert.equal(summary.daily[0]?.languageSwitches, 1);
  });

  it("counts recreate notices in totals and keeps that visitor out of suspectedCrawler", () => {
    // Arrange — a zh desktop landing on /create would be a crawler without the notice
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-12-12T10:28:00.000Z",
        visitorId: "visitor-recreate0001",
        path: "/create",
        language: "zh",
        uaClass: "desktop",
        country: "US",
        referrerHost: null,
        internal: 0,
      },
      {
        type: "recreate_hint_view",
        createdAt: "2026-12-12T10:28:01.000Z",
        visitorId: "visitor-recreate0001",
        path: "/create",
        metadata: '{"eventId":"evtYobi"}',
        internal: 0,
      },
      {
        type: "recreate_hint_edit",
        createdAt: "2026-12-12T10:28:02.000Z",
        visitorId: "visitor-recreate0001",
        path: "/create",
        internal: 0,
      },
      {
        type: "recreate_confirm_view",
        createdAt: "2026-12-12T10:28:03.000Z",
        visitorId: "visitor-recreate0001",
        path: "/create",
        internal: 0,
      },
      {
        type: "recreate_confirm_edit",
        createdAt: "2026-12-12T10:28:04.000Z",
        visitorId: "visitor-recreate0001",
        path: "/create",
        internal: 0,
      },
      {
        type: "recreate_confirm_new",
        createdAt: "2026-12-12T10:28:05.000Z",
        visitorId: "visitor-recreate0001",
        path: "/create",
        internal: 0,
      },
      {
        type: "recreate_hint_view",
        createdAt: "2026-12-12T10:29:00.000Z",
        visitorId: "visitor-internalint1",
        path: "/create",
        internal: 1,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "UTC");

    // Assert
    assert.equal(isAnalyticsType("recreate_hint_view"), true);
    assert.equal(isAnalyticsType("recreate_hint_edit"), true);
    assert.equal(isAnalyticsType("recreate_confirm_view"), true);
    assert.equal(isAnalyticsType("recreate_confirm_edit"), true);
    assert.equal(isAnalyticsType("recreate_confirm_new"), true);
    assert.equal(typeToSummaryKey("recreate_hint_view"), "recreateHintViews");
    assert.equal(typeToSummaryKey("recreate_hint_edit"), "recreateHintEdits");
    assert.equal(typeToSummaryKey("recreate_confirm_view"), "recreateConfirmViews");
    assert.equal(typeToSummaryKey("recreate_confirm_edit"), "recreateConfirmEdits");
    assert.equal(typeToSummaryKey("recreate_confirm_new"), "recreateConfirmNew");
    assert.equal(summary.totals.recreateHintViews, 1);
    assert.equal(summary.totals.recreateHintEdits, 1);
    assert.equal(summary.totals.recreateConfirmViews, 1);
    assert.equal(summary.totals.recreateConfirmEdits, 1);
    assert.equal(summary.totals.recreateConfirmNew, 1);
    assert.equal(summary.totals.pageViews, 1);
    assert.equal(summary.totals.uniqueVisitors, 1);
    assert.equal(summary.totals.internal, 1);
    assert.equal(summary.totals.total, 6);
    assert.equal(summary.totals.suspectedCrawler, 0);
    assert.equal(summary.daily[0]?.date, "2026-12-12");
    assert.equal(summary.daily[0]?.recreateHintViews, 1);
    assert.equal(summary.daily[0]?.recreateConfirmNew, 1);
  });

  it("counts a create-form draft restore and keeps that visitor out of suspectedCrawler", () => {
    // Arrange — a restore is a person returning to an unfinished form
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-12-21T03:00:00.000Z",
        visitorId: "visitor-draftrestor1",
        path: "/create",
        language: "zh",
        uaClass: "desktop",
        country: "US",
        referrerHost: null,
        internal: 0,
      },
      {
        type: "create_draft_restored",
        createdAt: "2026-12-21T03:00:01.000Z",
        visitorId: "visitor-draftrestor1",
        path: "/create",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "UTC");

    // Assert
    assert.equal(isAnalyticsType("create_draft_restored"), true);
    assert.equal(typeToSummaryKey("create_draft_restored"), "createDraftRestores");
    assert.equal(summary.totals.createDraftRestores, 1);
    assert.equal(summary.totals.pageViews, 1);
    assert.equal(summary.totals.uniqueVisitors, 1);
    assert.equal(summary.totals.suspectedCrawler, 0);
    assert.equal(summary.daily[0]?.createDraftRestores, 1);
  });

  it("counts answer steps in the daily summary and leaves bot and internal rows out", () => {
    // Arrange — one person reaches each step; a bot and an internal browser do the same
    const rows = [
      {
        type: "answer_name_input",
        createdAt: "2026-11-10T01:00:00.000Z",
        visitorId: "visitor-answering0001",
        path: "/e/abc",
        internal: 0,
        uaClass: "mobile",
      },
      {
        type: "answer_slot_pick",
        createdAt: "2026-11-10T01:01:00.000Z",
        visitorId: "visitor-answering0001",
        path: "/e/abc",
        internal: 0,
        uaClass: "mobile",
      },
      {
        type: "answer_submit_invalid",
        createdAt: "2026-11-10T01:02:00.000Z",
        visitorId: "visitor-answering0001",
        path: "/e/abc",
        metadata: '{"reason":"name_required"}',
        internal: 0,
        uaClass: "mobile",
      },
      {
        type: "answer_submit_invalid",
        createdAt: "2026-11-10T01:03:00.000Z",
        visitorId: "visitor-answering0001",
        path: "/e/abc",
        metadata: '{"reason":"slots_required"}',
        internal: 0,
        uaClass: "mobile",
      },
      {
        type: "answer_slot_pick",
        createdAt: "2026-11-10T01:04:00.000Z",
        visitorId: "visitor-botanswer0001",
        path: "/e/abc",
        internal: 0,
        uaClass: "bot",
      },
      {
        type: "answer_name_input",
        createdAt: "2026-11-10T01:05:00.000Z",
        visitorId: "visitor-internalint1",
        path: "/en/e/abc",
        internal: 1,
        uaClass: "desktop",
      },
      {
        type: "availability_submit",
        createdAt: "2026-11-10T01:06:00.000Z",
        visitorId: "visitor-answering0001",
        path: "/e/abc",
        internal: 0,
        uaClass: "mobile",
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert — two invalid reasons stay two rows; bot and internal stay out
    assert.equal(summary.totals.answerNameInputs, 1);
    assert.equal(summary.totals.answerSlotPicks, 1);
    assert.equal(summary.totals.answerSubmitInvalids, 2);
    assert.equal(summary.totals.availabilitySubmissions, 1);
    assert.equal(summary.totals.bots, 1);
    assert.equal(summary.totals.internal, 1);
    assert.equal(summary.totals.total, 5);
    assert.equal(summary.daily[0]?.date, "2026-11-10");
    assert.equal(summary.daily[0]?.answerNameInputs, 1);
    assert.equal(summary.daily[0]?.answerSlotPicks, 1);
    assert.equal(summary.daily[0]?.answerSubmitInvalids, 2);
    assert.equal(summary.daily[0]?.availabilitySubmissions, 1);
    assert.equal(summary.totals.shareOpens, 0);
    assert.equal(summary.totals.pageViews, 0);
  });

  it("keeps a deep-page landing when the visitor also marks an answer slot", () => {
    // Arrange — a slot pick is a person, even on an SEO path
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-11-09T04:00:00.000Z",
        visitorId: "visitor-slotpicker001",
        path: "/jisa/tokyo-auckland",
        referrerHost: null,
        uaClass: "desktop",
        internal: 0,
      },
      {
        type: "answer_slot_pick",
        createdAt: "2026-11-09T04:01:00.000Z",
        visitorId: "visitor-slotpicker001",
        path: "/e/abc",
        uaClass: "desktop",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert
    assert.equal(summary.totals.suspectedCrawler, 0);
    assert.equal(summary.totals.uniqueVisitors, 1);
    assert.equal(summary.totals.pageViews, 1);
    assert.equal(summary.totals.answerSlotPicks, 1);
    assert.equal(summary.totals.total, 2);
  });

  it("records the first answer step once per event and still records a different validation reason", () => {
    // Arrange
    const seen = new Set<string>();
    const slot = answerFunnelKey("answer_slot_pick", "abc", "");
    const name = answerFunnelKey("answer_name_input", "abc");
    const missingName = answerFunnelKey("answer_submit_invalid", "abc", "name_required");
    const missingSlot = answerFunnelKey("answer_submit_invalid", "abc", "slots_required");

    // Act
    const firstSlot = claimAnswerFunnelStep(seen, slot);
    const secondSlot = claimAnswerFunnelStep(seen, slot);
    const firstName = claimAnswerFunnelStep(seen, name);
    const firstInvalid = claimAnswerFunnelStep(seen, missingName);
    const secondInvalid = claimAnswerFunnelStep(seen, missingName);
    const otherInvalid = claimAnswerFunnelStep(seen, missingSlot);

    // Assert — one slot, one name, and both failure reasons
    assert.equal(firstSlot, true);
    assert.equal(secondSlot, false);
    assert.equal(firstName, true);
    assert.equal(firstInvalid, true);
    assert.equal(secondInvalid, false);
    assert.equal(otherInvalid, true);
    assert.equal(slot, "answer_slot_pick:abc:");
    assert.equal(missingName, "answer_submit_invalid:abc:name_required");
  });

  it("counts create-form steps in the daily summary and leaves bot and internal rows out", () => {
    // Arrange — one person reaches each step; a bot and an internal browser do the same
    const rows = [
      {
        type: "create_title_input",
        createdAt: "2026-11-12T01:00:00.000Z",
        visitorId: "visitor-creating00001",
        path: "/create",
        internal: 0,
        uaClass: "desktop",
      },
      {
        type: "create_date_pick",
        createdAt: "2026-11-12T01:01:00.000Z",
        visitorId: "visitor-creating00001",
        path: "/create",
        internal: 0,
        uaClass: "desktop",
      },
      {
        type: "create_time_change",
        createdAt: "2026-11-12T01:02:00.000Z",
        visitorId: "visitor-creating00001",
        path: "/create",
        internal: 0,
        uaClass: "desktop",
      },
      {
        type: "create_submit_invalid",
        createdAt: "2026-11-12T01:03:00.000Z",
        visitorId: "visitor-creating00001",
        path: "/create",
        metadata: '{"reason":"title_required"}',
        internal: 0,
        uaClass: "desktop",
      },
      {
        type: "create_submit_invalid",
        createdAt: "2026-11-12T01:04:00.000Z",
        visitorId: "visitor-creating00001",
        path: "/en/create",
        metadata: '{"reason":"dates_required"}',
        internal: 0,
        uaClass: "desktop",
      },
      {
        type: "create_title_input",
        createdAt: "2026-11-12T01:05:00.000Z",
        visitorId: "visitor-createbot0001",
        path: "/create",
        internal: 0,
        uaClass: "bot",
      },
      {
        type: "create_date_pick",
        createdAt: "2026-11-12T01:06:00.000Z",
        visitorId: "visitor-createintl001",
        path: "/create",
        internal: 1,
        uaClass: "mobile",
      },
      {
        type: "create_event",
        createdAt: "2026-11-12T01:07:00.000Z",
        visitorId: "visitor-creating00001",
        path: "/create",
        internal: 0,
        uaClass: "desktop",
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert — two invalid reasons stay two rows; bot and internal stay out
    assert.equal(summary.totals.createTitleInputs, 1);
    assert.equal(summary.totals.createDatePicks, 1);
    assert.equal(summary.totals.createTimeChanges, 1);
    assert.equal(summary.totals.createSubmitInvalids, 2);
    assert.equal(summary.totals.eventsCreated, 1);
    assert.equal(summary.totals.bots, 1);
    assert.equal(summary.totals.internal, 1);
    assert.equal(summary.totals.total, 6);
    assert.equal(summary.daily[0]?.date, "2026-11-12");
    assert.equal(summary.daily[0]?.createTitleInputs, 1);
    assert.equal(summary.daily[0]?.createDatePicks, 1);
    assert.equal(summary.daily[0]?.createTimeChanges, 1);
    assert.equal(summary.daily[0]?.createSubmitInvalids, 2);
    assert.equal(summary.totals.answerSlotPicks, 0);
    assert.equal(summary.totals.pageViews, 0);
  });

  it("counts a missing title and a bad range as create validation, and skips a rate limit", () => {
    // Arrange / Act / Assert
    assert.equal(isCreateValidationReason("title_required"), true);
    assert.equal(isCreateValidationReason("dates_required"), true);
    assert.equal(isCreateValidationReason("time_invalid"), true);
    assert.equal(isCreateValidationReason("window_too_short"), true);
    assert.equal(isCreateValidationReason("times_passed"), true);
    assert.equal(isCreateValidationReason("title_too_long"), true);
    assert.equal(isCreateValidationReason("timezone_invalid"), true);
    assert.equal(isCreateValidationReason("too_many"), true);
    assert.equal(isCreateValidationReason("rate_limited"), false);
    assert.equal(isCreateValidationReason("generic"), false);
    assert.equal(isCreateValidationReason("invalid_idempotency_key"), false);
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

  it("counts engaged visitors from the beacon without adding page views", () => {
    // Arrange — two humans on /, only one stays; a bot beacon must not count
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-10-24T01:00:00.000Z",
        visitorId: "visitor-bounce000001",
        path: "/",
        uaClass: "desktop",
        language: "ja",
        country: "JP",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-10-24T02:00:00.000Z",
        visitorId: "visitor-engaged00001",
        path: "/",
        uaClass: "mobile",
        language: "en-US",
        country: "us",
        internal: 0,
      },
      {
        type: "page_engage",
        createdAt: "2026-10-24T02:00:05.000Z",
        visitorId: "visitor-engaged00001",
        path: "/",
        uaClass: "mobile",
        language: "en-US",
        country: "US",
        internal: 0,
      },
      {
        type: "page_engage",
        createdAt: "2026-10-24T02:00:06.000Z",
        visitorId: "visitor-engaged00001",
        path: "/create",
        uaClass: "mobile",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-10-25T01:00:00.000Z",
        visitorId: "visitor-engaged00001",
        path: "/",
        uaClass: "mobile",
        language: "en",
        country: "US",
        internal: 0,
      },
      {
        type: "page_engage",
        createdAt: "2026-10-24T03:00:00.000Z",
        visitorId: "visitor-botbotbotbot11",
        path: "/",
        uaClass: "bot",
        internal: 0,
      },
      {
        type: "page_engage",
        createdAt: "2026-10-24T03:01:00.000Z",
        visitorId: "visitor-internalint1",
        path: "/",
        uaClass: "desktop",
        internal: 1,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "UTC");

    // Assert
    assert.equal(summary.totals.pageViews, 3);
    assert.equal(summary.totals.uniqueVisitors, 2);
    assert.equal(summary.totals.engagedVisitors, 1);
    assert.equal(summary.totals.total, 3);
    assert.equal(summary.totals.bots, 1);
    assert.equal(summary.totals.internal, 1);
    assert.equal(summary.daily[0]?.date, "2026-10-24");
    assert.equal(summary.daily[0]?.uniqueVisitors, 2);
    assert.equal(summary.daily[0]?.engagedVisitors, 1);
    assert.equal(summary.daily[1]?.date, "2026-10-25");
    assert.equal(summary.daily[1]?.uniqueVisitors, 1);
    assert.equal(summary.daily[1]?.engagedVisitors, 0);
    assert.deepEqual(summary.paths, [
      { path: "/", pageViews: 3, uniqueVisitors: 2, engagedVisitors: 1 },
      { path: "/create", pageViews: 0, uniqueVisitors: 0, engagedVisitors: 1 },
    ]);
    assert.deepEqual(summary.devices, [
      { device: "mobile", pageViews: 2, uniqueVisitors: 1 },
      { device: "desktop", pageViews: 1, uniqueVisitors: 1 },
    ]);
    assert.deepEqual(summary.languages, [
      { language: "en", pageViews: 2, uniqueVisitors: 1 },
      { language: "ja", pageViews: 1, uniqueVisitors: 1 },
    ]);
    assert.deepEqual(summary.countries, [
      { country: "US", pageViews: 2, uniqueVisitors: 1 },
      { country: "JP", pageViews: 1, uniqueVisitors: 1 },
    ]);
  });

  it("buckets page views with no device, language, or country as unknown", () => {
    // Arrange
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-10-24T01:00:00.000Z",
        visitorId: "visitor-legacylegacy1",
        path: "/",
        uaClass: null,
        language: null,
        country: "XX",
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "UTC");

    // Assert
    assert.equal(summary.totals.engagedVisitors, 0);
    assert.deepEqual(summary.devices, [
      { device: "(unknown)", pageViews: 1, uniqueVisitors: 1 },
    ]);
    assert.deepEqual(summary.languages, [
      { language: "(unknown)", pageViews: 1, uniqueVisitors: 1 },
    ]);
    assert.deepEqual(summary.countries, [
      { country: "(unknown)", pageViews: 1, uniqueVisitors: 1 },
    ]);
  });

  it("leaves a one-minute burst of direct page views out of unique visitors", () => {
    // Arrange — 8 bare desktop landings on /en/create, first to last is exactly 60s.
    // A referred human and a UA bot in the same minute must not join the burst.
    const start = Date.parse("2026-11-03T15:01:00.000Z");
    const burst = Array.from({ length: 8 }, (_, index) => ({
      type: "page_view",
      createdAt: new Date(start + Math.round((60_000 * index) / 7)).toISOString(),
      visitorId: `burst-visitor-${index}`,
      path: "/en/create",
      referrerHost: null,
      uaClass: "desktop",
      language: "en",
      country: index % 2 === 0 ? "US" : "GB",
      utmSource: null,
      utmMedium: null,
      utmCampaign: null,
      internal: 0,
    }));
    const rows = [
      ...burst,
      {
        type: "page_view",
        createdAt: "2026-11-03T15:01:10.000Z",
        visitorId: "visitor-from-twitter1",
        path: "/en/create",
        referrerHost: "t.co",
        uaClass: "mobile",
        language: "ja",
        country: "JP",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-03T15:01:12.000Z",
        visitorId: "visitor-known-bot0001",
        path: "/en/create",
        referrerHost: null,
        uaClass: "bot",
        language: "en",
        country: "US",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert — the fleet is gone from the goal count and every breakdown.
    assert.equal(summary.totals.uniqueVisitors, 1);
    assert.equal(summary.totals.pageViews, 1);
    assert.equal(summary.totals.engagedVisitors, 0);
    assert.equal(summary.totals.total, 1);
    assert.equal(summary.totals.suspectedAutomated, 8);
    assert.equal(summary.totals.bots, 1);
    assert.equal(summary.totals.internal, 0);
    assert.equal(summary.daily[0]?.date, "2026-11-04");
    assert.equal(summary.daily[0]?.uniqueVisitors, 1);
    assert.equal(summary.daily[0]?.pageViews, 1);
    assert.deepEqual(summary.paths, [
      { path: "/en/create", pageViews: 1, uniqueVisitors: 1, engagedVisitors: 0 },
    ]);
    assert.deepEqual(summary.referrers, [{ host: "t.co", pageViews: 1, uniqueVisitors: 1 }]);
    assert.deepEqual(summary.devices, [{ device: "mobile", pageViews: 1, uniqueVisitors: 1 }]);
    assert.deepEqual(summary.languages, [{ language: "ja", pageViews: 1, uniqueVisitors: 1 }]);
    assert.deepEqual(summary.countries, [{ country: "JP", pageViews: 1, uniqueVisitors: 1 }]);
    assert.deepEqual(summary.utm, []);
  });

  it("keeps engaged visitors who open a shared event link together", () => {
    // Arrange — 8 people, same /e/ id, utm_source=copy, each one engages, inside one minute.
    const start = Date.parse("2026-11-03T12:00:00.000Z");
    const rows = Array.from({ length: 8 }, (_, index) => {
      const visitorId = `share-visitor-${index}`;
      const openedAt = new Date(start + index * 4_000).toISOString();
      return [
        {
          type: "page_view",
          createdAt: openedAt,
          visitorId,
          path: "/e/abc",
          referrerHost: null,
          uaClass: "mobile",
          language: "ja",
          country: "JP",
          utmSource: "copy",
          utmMedium: "share",
          utmCampaign: null,
          internal: 0,
        },
        {
          type: "page_engage",
          createdAt: new Date(start + index * 4_000 + 4_000).toISOString(),
          visitorId,
          path: "/e/abc",
          referrerHost: null,
          uaClass: "mobile",
          utmSource: "copy",
          utmMedium: "share",
          internal: 0,
        },
      ];
    }).flat();

    // Act
    const summary = aggregateAnalytics(rows, "UTC");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 8);
    assert.equal(summary.totals.engagedVisitors, 8);
    assert.equal(summary.totals.pageViews, 8);
    assert.equal(summary.totals.suspectedAutomated, 0);
    assert.equal(summary.totals.bots, 0);
    assert.deepEqual(summary.paths, [
      { path: "/e/abc", pageViews: 8, uniqueVisitors: 8, engagedVisitors: 8 },
    ]);
    assert.deepEqual(summary.utm, [
      {
        source: "copy",
        medium: "share",
        campaign: "(none)",
        pageViews: 8,
        uniqueVisitors: 8,
      },
    ]);
  });

  it("keeps share-link visitors who arrive together before anyone engages", () => {
    // Arrange — copied link, no page_engage yet, still a real group.
    const start = Date.parse("2026-11-03T12:02:00.000Z");
    const rows = Array.from({ length: 8 }, (_, index) => ({
      type: "page_view",
      createdAt: new Date(start + index * 3_000).toISOString(),
      visitorId: `copy-visitor-${index}`,
      path: "/e/abc",
      referrerHost: null,
      uaClass: "mobile",
      utmSource: "copy",
      utmMedium: "share",
      internal: 0,
    }));

    // Act
    const summary = aggregateAnalytics(rows, "UTC");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 8);
    assert.equal(summary.totals.engagedVisitors, 0);
    assert.equal(summary.totals.pageViews, 8);
    assert.equal(summary.totals.suspectedAutomated, 0);
  });

  it("keeps a visitor who types a title during a direct create burst", () => {
    // Arrange — the fleet never engages. Starting the form is a person, even on /en/create.
    const start = Date.parse("2026-11-03T15:01:00.000Z");
    const burst = Array.from({ length: 8 }, (_, index) => ({
      type: "page_view",
      createdAt: new Date(start + index * 1_000).toISOString(),
      visitorId: `burst-visitor-${index}`,
      path: "/en/create",
      referrerHost: null,
      uaClass: "desktop",
      language: "en",
      country: "US",
      internal: 0,
    }));
    const rows = [
      ...burst,
      {
        type: "page_view",
        createdAt: "2026-11-03T15:01:03.000Z",
        visitorId: "visitor-stayed-00001",
        path: "/en/create",
        referrerHost: null,
        uaClass: "desktop",
        language: "en",
        country: "FR",
        internal: 0,
      },
      {
        type: "page_engage",
        createdAt: "2026-11-03T15:01:08.000Z",
        visitorId: "visitor-stayed-00001",
        path: "/en/create",
        referrerHost: null,
        uaClass: "desktop",
        internal: 0,
      },
      {
        type: "create_title_input",
        createdAt: "2026-11-03T15:01:09.000Z",
        visitorId: "visitor-stayed-00001",
        path: "/en/create",
        referrerHost: null,
        uaClass: "desktop",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "UTC");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 1);
    assert.equal(summary.totals.engagedVisitors, 1);
    assert.equal(summary.totals.pageViews, 1);
    assert.equal(summary.totals.createTitleInputs, 1);
    assert.equal(summary.totals.suspectedAutomated, 8);
    assert.equal(summary.totals.suspectedCrawler, 0);
    assert.deepEqual(summary.countries, [{ country: "FR", pageViews: 1, uniqueVisitors: 1 }]);
  });

  it("keeps one direct visitor who never engages", () => {
    // Arrange — home is a direct open. A lone /create hit is covered with the crawler landings.
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-11-03T15:01:00.000Z",
        visitorId: "visitor-alone-direct1",
        path: "/",
        referrerHost: null,
        uaClass: "desktop",
        language: "en",
        country: "US",
        utmSource: null,
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "UTC");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 1);
    assert.equal(summary.totals.pageViews, 1);
    assert.equal(summary.totals.engagedVisitors, 0);
    assert.equal(summary.totals.suspectedAutomated, 0);
    assert.deepEqual(summary.paths, [
      { path: "/", pageViews: 1, uniqueVisitors: 1, engagedVisitors: 0 },
    ]);
    assert.deepEqual(summary.referrers, [
      { host: "(direct)", pageViews: 1, uniqueVisitors: 1 },
    ]);
  });

  it("keeps bare visitors who arrive together on different paths", () => {
    // Arrange — 4 on the home page and 4 on create. Neither path is a burst.
    const start = Date.parse("2026-11-03T15:01:00.000Z");
    const rows = ["/", "/demo"].flatMap((path, pathIndex) =>
      Array.from({ length: 4 }, (_, index) => ({
        type: "page_view",
        createdAt: new Date(start + index * 1_000).toISOString(),
        visitorId: `path-visitor-${pathIndex}-${index}`,
        path,
        referrerHost: null,
        uaClass: "desktop",
        internal: 0,
      })),
    );

    // Act
    const summary = aggregateAnalytics(rows, "UTC");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 8);
    assert.equal(summary.totals.pageViews, 8);
    assert.equal(summary.totals.suspectedAutomated, 0);
  });

  it("keeps seven direct visitors who land together", () => {
    // Arrange — one short of a burst on the home page, so a small group stays human.
    const start = Date.parse("2026-11-03T15:01:00.000Z");
    const rows = Array.from({ length: 7 }, (_, index) => ({
      type: "page_view",
      createdAt: new Date(start + index * 1_000).toISOString(),
        visitorId: `small-group-${index}`,
        path: "/",
      referrerHost: null,
      uaClass: "desktop",
      language: "en",
      country: "US",
      internal: 0,
    }));

    // Act
    const summary = aggregateAnalytics(rows, "UTC");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 7);
    assert.equal(summary.totals.pageViews, 7);
    assert.equal(summary.totals.suspectedAutomated, 0);
  });

  it("keeps direct visitors when the eighth arrives after the minute window", () => {
    // Arrange — 7 together, then one more 60s + 1ms later. Not one burst.
    const start = Date.parse("2026-11-03T17:07:00.000Z");
    const rows = [
      ...Array.from({ length: 7 }, (_, index) => ({
        type: "page_view",
        createdAt: new Date(start + index * 1_000).toISOString(),
        visitorId: `spread-visitor-${index}`,
        path: "/",
        referrerHost: null,
        uaClass: "desktop",
        language: "en",
        country: "IN",
        internal: 0,
      })),
      {
        type: "page_view",
        createdAt: new Date(start + 60_001).toISOString(),
        visitorId: "spread-visitor-late",
        path: "/",
        referrerHost: null,
        uaClass: "desktop",
        language: "en",
        country: "US",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "UTC");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 8);
    assert.equal(summary.totals.pageViews, 8);
    assert.equal(summary.totals.suspectedAutomated, 0);
  });
});

describe("suspected crawler landings", () => {
  it("drops a no-referrer single landing on a deep /jisa page from the visitor count", () => {
    // Arrange — the 2026-11-09 shape: zh, desktop, one city-pair URL, no acquisition.
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-11-09T02:15:00.000Z",
        visitorId: "crawler-zh-jisa-0001",
        path: "/jisa/tokyo-auckland",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        utmSource: null,
        utmMedium: null,
        utmCampaign: null,
        ref: null,
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-09T03:00:00.000Z",
        visitorId: "human-home-00000001",
        path: "/",
        referrerHost: null,
        uaClass: "mobile",
        language: "ja",
        country: "JP",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert — the crawler is gone from the goal count, the person on / stays.
    assert.equal(summary.totals.uniqueVisitors, 1);
    assert.equal(summary.totals.pageViews, 1);
    assert.equal(summary.totals.engagedVisitors, 0);
    assert.equal(summary.totals.total, 1);
    assert.equal(summary.totals.suspectedCrawler, 1);
    assert.equal(summary.totals.suspectedAutomated, 0);
    assert.equal(summary.totals.bots, 0);
    assert.equal(summary.daily[0]?.date, "2026-11-09");
    assert.equal(summary.daily[0]?.uniqueVisitors, 1);
    assert.equal(summary.daily[0]?.pageViews, 1);
    assert.equal(summary.daily[0]?.suspectedCrawler, 1);
    assert.deepEqual(summary.paths, [
      { path: "/", pageViews: 1, uniqueVisitors: 1, engagedVisitors: 0 },
    ]);
    assert.deepEqual(summary.languages, [{ language: "ja", pageViews: 1, uniqueVisitors: 1 }]);
    assert.deepEqual(summary.countries, [{ country: "JP", pageViews: 1, uniqueVisitors: 1 }]);
  });

  it("drops a deep-page landing when the only extra event is page_engage on that path", () => {
    // Arrange — JS crawlers sometimes fire the engagement beacon and nothing else.
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-11-09T04:00:00.000Z",
        visitorId: "crawler-engage-00001",
        path: "/jisa/tokyo-auckland",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "HK",
        internal: 0,
      },
      {
        type: "page_engage",
        createdAt: "2026-11-09T04:00:05.000Z",
        visitorId: "crawler-engage-00001",
        path: "/jisa/tokyo-auckland",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "HK",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 0);
    assert.equal(summary.totals.engagedVisitors, 0);
    assert.equal(summary.totals.pageViews, 0);
    assert.equal(summary.totals.suspectedCrawler, 1);
    assert.deepEqual(summary.paths, []);
  });

  it("keeps a deep-page landing that arrived from google.com", () => {
    // Arrange — English. A zh desktop bounce outside Japan is a separate rule.
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-11-09T02:15:00.000Z",
        visitorId: "human-from-google01",
        path: "/jisa/tokyo-auckland",
        referrerHost: "google.com",
        uaClass: "desktop",
        language: "en",
        country: "US",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 1);
    assert.equal(summary.totals.pageViews, 1);
    assert.equal(summary.totals.suspectedCrawler, 0);
    assert.deepEqual(summary.paths, [
      { path: "/jisa/tokyo-auckland", pageViews: 1, uniqueVisitors: 1, engagedVisitors: 0 },
    ]);
    assert.deepEqual(summary.referrers, [
      { host: "google.com", pageViews: 1, uniqueVisitors: 1 },
    ]);
  });

  it("keeps a deep-page landing that carried a utm parameter", () => {
    // Arrange
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-11-09T02:15:00.000Z",
        visitorId: "human-with-utm-0001",
        path: "/jisa/tokyo-auckland",
        referrerHost: null,
        uaClass: "desktop",
        language: "en",
        country: "US",
        utmSource: "google",
        utmMedium: "organic",
        utmCampaign: null,
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 1);
    assert.equal(summary.totals.suspectedCrawler, 0);
    assert.deepEqual(summary.utm, [
      {
        source: "google",
        medium: "organic",
        campaign: "(none)",
        pageViews: 1,
        uniqueVisitors: 1,
      },
    ]);
  });

  it("keeps a deep-page landing that carried a ref", () => {
    // Arrange
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-11-09T02:15:00.000Z",
        visitorId: "human-with-ref-0001",
        path: "/hikaku",
        referrerHost: null,
        uaClass: "desktop",
        language: "ja",
        country: "JP",
        ref: "newsletter",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 1);
    assert.equal(summary.totals.suspectedCrawler, 0);
    assert.deepEqual(summary.refs, [{ ref: "newsletter", pageViews: 1, uniqueVisitors: 1 }]);
  });

  it("keeps a visitor who opened a second page the same day", () => {
    // Arrange — two deep URLs on one JST day is a person browsing, not one landing.
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-11-09T02:15:00.000Z",
        visitorId: "human-two-pages-001",
        path: "/jisa/tokyo-auckland",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-09T02:20:00.000Z",
        visitorId: "human-two-pages-001",
        path: "/jisa/tokyo-london",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 1);
    assert.equal(summary.totals.pageViews, 2);
    assert.equal(summary.totals.suspectedCrawler, 0);
    assert.equal(summary.daily[0]?.suspectedCrawler, 0);
  });

  it("keeps a deep-page visitor who created an event or clicked a CTA", () => {
    // Arrange
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-11-09T02:15:00.000Z",
        visitorId: "human-created-00001",
        path: "/jisa/tokyo-auckland",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        internal: 0,
      },
      {
        type: "create_event",
        createdAt: "2026-11-09T02:16:00.000Z",
        visitorId: "human-created-00001",
        path: "/create",
        referrerHost: null,
        uaClass: "desktop",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-09T05:00:00.000Z",
        visitorId: "human-clicked-cta01",
        path: "/tsukaikata/bonenkai",
        referrerHost: null,
        uaClass: "mobile",
        language: "ja",
        country: "JP",
        internal: 0,
      },
      {
        type: "cta_click",
        createdAt: "2026-11-09T05:01:00.000Z",
        visitorId: "human-clicked-cta01",
        path: "/tsukaikata/bonenkai",
        referrerHost: null,
        uaClass: "mobile",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 2);
    assert.equal(summary.totals.pageViews, 2);
    assert.equal(summary.totals.eventsCreated, 1);
    assert.equal(summary.totals.ctaClicks, 1);
    assert.equal(summary.totals.suspectedCrawler, 0);
  });

  it("keeps a single no-referrer hit on the home page, demo, or a shared event", () => {
    // Arrange — people open these by typing or from a chat app that strips the referrer.
    const rows = [
      "/",
      "/e/abc",
      "/en",
      "/en/e/abc",
      "/demo",
      "/ko",
      "/ko/e/abc",
      "/ko/demo",
      "/e/abc/results",
    ].map((path, index) => ({
      type: "page_view",
      createdAt: "2026-11-09T02:15:00.000Z",
      visitorId: `direct-product-${index}`,
      path,
      referrerHost: null,
      uaClass: "mobile",
      language: "ja",
      country: "JP",
      internal: 0,
    }));

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 9);
    assert.equal(summary.totals.pageViews, 9);
    assert.equal(summary.totals.suspectedCrawler, 0);
  });

  it("keeps a single no-referrer hit on a directory index or a diary post", () => {
    // Arrange — `/jisa` and `/tsukaikata` are product indexes. Diary posts are opened directly.
    const rows = [
      "/jisa",
      "/en/time-difference",
      "/tsukaikata",
      "/en/use-cases",
      "/ko/use-cases",
      "/blog/2026-11-09-sofort",
      "/en/blog/2026-11-09-friendsgiving-math",
    ].map((path, index) => ({
      type: "page_view",
      createdAt: "2026-11-09T02:15:00.000Z",
      visitorId: `direct-index-${index}`,
      path,
      referrerHost: null,
      uaClass: "desktop",
      language: "ja",
      country: "JP",
      internal: 0,
    }));

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 7);
    assert.equal(summary.totals.pageViews, 7);
    assert.equal(summary.totals.suspectedCrawler, 0);
  });

  it("drops one-hit landings on every deep SEO page set, in either language", () => {
    // Arrange — Japanese visitors, so this is not a zh/CN filter.
    const paths = [
      "/jisa/tokyo-london",
      "/jisa/tokyo-auckland/",
      "/en/time-difference/tokyo-new-york",
      "/jisa/keisan",
      "/en/meeting-planner",
      "/tsukaikata/bonenkai",
      "/en/use-cases/friendsgiving",
      "/ko/use-cases/songnyeonhoe",
      "/hikaku",
      "/hikaku/doodle",
      "/en/alternatives",
      "/en/alternatives/doodle",
      "/ko/alternatives",
      "/ko/alternatives/when2meet",
    ];
    const rows = paths.map((path, index) => ({
      type: "page_view",
      createdAt: "2026-11-09T02:15:00.000Z",
      visitorId: `seo-landing-${index}`,
      path,
      referrerHost: null,
      uaClass: "desktop",
      language: "ja",
      country: "JP",
      internal: 0,
    }));

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 0);
    assert.equal(summary.totals.pageViews, 0);
    assert.equal(summary.totals.suspectedCrawler, 14);
    assert.equal(summary.daily[0]?.suspectedCrawler, 14);
    assert.deepEqual(summary.paths, []);
    assert.deepEqual(summary.languages, []);
  });

  it("puts suspected landings back into unique visitors when includeSuspected is set", () => {
    // Arrange
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-11-09T02:15:00.000Z",
        visitorId: "crawler-zh-jisa-0001",
        path: "/jisa/tokyo-auckland",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-09T03:00:00.000Z",
        visitorId: "human-home-00000001",
        path: "/",
        referrerHost: null,
        uaClass: "mobile",
        language: "ja",
        country: "JP",
        internal: 0,
      },
    ];

    // Act
    const filtered = aggregateAnalytics(rows, "Asia/Tokyo");
    const unfiltered = aggregateAnalytics(rows, "Asia/Tokyo", { includeSuspected: true });

    // Assert — the count of who was classified stays, the headline count returns.
    assert.equal(filtered.totals.uniqueVisitors, 1);
    assert.equal(filtered.totals.suspectedCrawler, 1);
    assert.equal(unfiltered.totals.uniqueVisitors, 2);
    assert.equal(unfiltered.totals.pageViews, 2);
    assert.equal(unfiltered.totals.suspectedCrawler, 1);
    assert.equal(unfiltered.daily[0]?.uniqueVisitors, 2);
    assert.equal(unfiltered.daily[0]?.suspectedCrawler, 1);
    assert.deepEqual(
      unfiltered.paths.map((entry) => entry.path),
      ["/", "/jisa/tokyo-auckland"],
    );
  });

  it("classifies each side of JST midnight separately", () => {
    // Arrange — 23:30 JST on the 8th and 00:30 JST on the 9th. One UTC day, two JST days.
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-11-08T14:30:00.000Z",
        visitorId: "crawler-across-midnight",
        path: "/jisa/tokyo-auckland",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "SG",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-08T15:30:00.000Z",
        visitorId: "crawler-across-midnight",
        path: "/jisa/tokyo-london",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "SG",
        internal: 0,
      },
    ];

    // Act
    const jst = aggregateAnalytics(rows, "Asia/Tokyo");
    const utc = aggregateAnalytics(rows, "UTC");

    // Assert — two single landings in Tokyo, one visitor who browsed two pages in UTC.
    assert.equal(jst.totals.uniqueVisitors, 0);
    assert.equal(jst.totals.pageViews, 0);
    assert.equal(jst.totals.suspectedCrawler, 1);
    assert.deepEqual(
      jst.daily.map((day) => ({
        date: day.date,
        uniqueVisitors: day.uniqueVisitors,
        suspectedCrawler: day.suspectedCrawler,
      })),
      [
        { date: "2026-11-08", uniqueVisitors: 0, suspectedCrawler: 1 },
        { date: "2026-11-09", uniqueVisitors: 0, suspectedCrawler: 1 },
      ],
    );
    assert.equal(utc.totals.uniqueVisitors, 1);
    assert.equal(utc.totals.pageViews, 2);
    assert.equal(utc.totals.suspectedCrawler, 0);
  });

  it("counts a same-path burst on a deep page only as suspectedAutomated", () => {
    // Arrange — eight bare landings inside one minute. The burst rule already has them.
    const start = Date.parse("2026-11-09T02:00:00.000Z");
    const rows = Array.from({ length: 8 }, (_, index) => ({
      type: "page_view",
      createdAt: new Date(start + index * 1_000).toISOString(),
      visitorId: `burst-jisa-${index}`,
      path: "/jisa/tokyo-auckland",
      referrerHost: null,
      uaClass: "desktop",
      language: "zh",
      country: "CN",
      internal: 0,
    }));

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 0);
    assert.equal(summary.totals.pageViews, 0);
    assert.equal(summary.totals.suspectedAutomated, 8);
    assert.equal(summary.totals.suspectedCrawler, 0);
  });

  it("keeps a deep-page landing whose referrer was stored only in legacy metadata", () => {
    // Arrange
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-11-09T02:15:00.000Z",
        visitorId: "human-legacy-ref-01",
        path: "/jisa/tokyo-auckland",
        referrerHost: null,
        metadata: JSON.stringify({ referrer: "https://www.google.com/search?q=jisa" }),
        uaClass: "desktop",
        language: "en",
        country: "US",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 1);
    assert.equal(summary.totals.suspectedCrawler, 0);
    assert.deepEqual(summary.referrers, [
      { host: "google.com", pageViews: 1, uniqueVisitors: 1 },
    ]);
  });

  it("keeps a visitor whose engagement beacon fired on a different path", () => {
    // Arrange
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-11-09T02:15:00.000Z",
        visitorId: "human-engage-elsewhere",
        path: "/jisa/tokyo-auckland",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        internal: 0,
      },
      {
        type: "page_engage",
        createdAt: "2026-11-09T02:15:08.000Z",
        visitorId: "human-engage-elsewhere",
        path: "/",
        referrerHost: null,
        uaClass: "desktop",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 1);
    assert.equal(summary.totals.engagedVisitors, 1);
    assert.equal(summary.totals.suspectedCrawler, 0);
  });

  it("keeps a later human day after a one-hit crawler landing", () => {
    // Arrange — 11:15 JST on the 9th is the crawler hit. 01:00 JST on the 10th is home.
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-11-09T02:15:00.000Z",
        visitorId: "came-back-next-day1",
        path: "/jisa/tokyo-auckland",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-09T16:00:00.000Z",
        visitorId: "came-back-next-day1",
        path: "/",
        referrerHost: null,
        uaClass: "desktop",
        language: "ja",
        country: "JP",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert — the person still counts once. Only the crawler day is removed.
    assert.equal(summary.totals.uniqueVisitors, 1);
    assert.equal(summary.totals.pageViews, 1);
    assert.equal(summary.totals.suspectedCrawler, 1);
    assert.deepEqual(
      summary.daily.map((day) => ({
        date: day.date,
        uniqueVisitors: day.uniqueVisitors,
        pageViews: day.pageViews,
        suspectedCrawler: day.suspectedCrawler,
      })),
      [
        { date: "2026-11-09", uniqueVisitors: 0, pageViews: 0, suspectedCrawler: 1 },
        { date: "2026-11-10", uniqueVisitors: 1, pageViews: 1, suspectedCrawler: 0 },
      ],
    );
    assert.deepEqual(summary.paths, [
      { path: "/", pageViews: 1, uniqueVisitors: 1, engagedVisitors: 0 },
    ]);
  });

  it("drops a no-referrer create landing that only engages within fifteen seconds", () => {
    // Arrange — the 2026-11-18 fleet shape, in Japanese so language is not the rule.
    assert.equal(SUSPECTED_CRAWLER_MAX_SPAN_MS, 15_000);
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-11-18T02:00:00.000Z",
        visitorId: "fleet-create-ja-0001",
        path: "/create",
        referrerHost: null,
        uaClass: "desktop",
        language: "ja",
        country: "JP",
        utmSource: null,
        utmMedium: null,
        utmCampaign: null,
        ref: null,
        internal: 0,
      },
      {
        type: "page_engage",
        createdAt: "2026-11-18T02:00:06.000Z",
        visitorId: "fleet-create-ja-0001",
        path: "/create?tz=Asia/Tokyo",
        referrerHost: null,
        uaClass: "desktop",
        language: "ja",
        country: "JP",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-18T03:00:00.000Z",
        visitorId: "fleet-create-en-0001",
        path: "/en/create/",
        referrerHost: null,
        uaClass: "desktop",
        language: "en",
        country: "US",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-18T04:00:00.000Z",
        visitorId: "fleet-create-ko-0001",
        path: "/ko/create",
        referrerHost: null,
        uaClass: "desktop",
        language: "ko",
        country: "KR",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert — query, trailing slash, and locale creates are the same quiet landing.
    assert.equal(summary.totals.uniqueVisitors, 0);
    assert.equal(summary.totals.pageViews, 0);
    assert.equal(summary.totals.engagedVisitors, 0);
    assert.equal(summary.totals.suspectedCrawler, 3);
    assert.deepEqual(summary.paths, []);
    assert.deepEqual(summary.languages, []);
    assert.deepEqual(summary.countries, []);
  });

  it("drops two page views of /jisa/keisan when they finish within fifteen seconds", () => {
    // Arrange — a second beacon on the same planner URL is still one landing.
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-11-18T05:00:00.000Z",
        visitorId: "fleet-keisan-0000001",
        path: "/jisa/keisan/",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-18T05:00:05.000Z",
        visitorId: "fleet-keisan-0000001",
        path: "/jisa/keisan?date=2026-11-18&tz=Asia/Tokyo",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "HK",
        internal: 0,
      },
      {
        type: "page_engage",
        createdAt: "2026-11-18T05:00:07.000Z",
        visitorId: "fleet-keisan-0000001",
        path: "/jisa/keisan",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "SG",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 0);
    assert.equal(summary.totals.pageViews, 0);
    assert.equal(summary.totals.engagedVisitors, 0);
    assert.equal(summary.totals.suspectedCrawler, 1);
    assert.deepEqual(summary.paths, []);
  });

  it("puts a quiet create landing back into unique visitors when includeSuspected is set", () => {
    // Arrange
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-11-18T02:00:00.000Z",
        visitorId: "fleet-create-ja-0001",
        path: "/create",
        referrerHost: null,
        uaClass: "desktop",
        language: "ja",
        country: "JP",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-18T03:00:00.000Z",
        visitorId: "human-home-00000002",
        path: "/",
        referrerHost: null,
        uaClass: "mobile",
        language: "ja",
        country: "JP",
        internal: 0,
      },
    ];

    // Act
    const filtered = aggregateAnalytics(rows, "Asia/Tokyo");
    const unfiltered = aggregateAnalytics(rows, "Asia/Tokyo", { includeSuspected: true });

    // Assert — the classification count stays, and the raw headline count returns.
    assert.equal(filtered.totals.uniqueVisitors, 1);
    assert.equal(filtered.totals.suspectedCrawler, 1);
    assert.equal(unfiltered.totals.uniqueVisitors, 2);
    assert.equal(unfiltered.totals.pageViews, 2);
    assert.equal(unfiltered.totals.suspectedCrawler, 1);
    assert.deepEqual(
      unfiltered.paths.map((entry) => entry.path),
      ["/", "/create"],
    );
  });

  it("drops a create landing that lasts exactly fifteen seconds", () => {
    // Arrange
    const start = Date.parse("2026-11-18T06:30:00.000Z");
    const rows = [
      {
        type: "page_view",
        createdAt: new Date(start).toISOString(),
        visitorId: "fleet-create-edge0001",
        path: "/create",
        referrerHost: null,
        uaClass: "desktop",
        language: "ja",
        country: "JP",
        internal: 0,
      },
      {
        type: "page_engage",
        createdAt: new Date(start + 15_000).toISOString(),
        visitorId: "fleet-create-edge0001",
        path: "/create",
        referrerHost: null,
        uaClass: "desktop",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 0);
    assert.equal(summary.totals.suspectedCrawler, 1);
    assert.equal(summary.totals.engagedVisitors, 0);
  });

  it("keeps a create landing that lasts longer than fifteen seconds", () => {
    // Arrange — the beacon fired late, so this is not the 4–7 second fleet.
    const start = Date.parse("2026-11-18T06:00:00.000Z");
    const rows = [
      {
        type: "page_view",
        createdAt: new Date(start).toISOString(),
        visitorId: "human-create-slow001",
        path: "/create",
        referrerHost: null,
        uaClass: "desktop",
        language: "ja",
        country: "JP",
        internal: 0,
      },
      {
        type: "page_engage",
        createdAt: new Date(start + 15_001).toISOString(),
        visitorId: "human-create-slow001",
        path: "/create",
        referrerHost: null,
        uaClass: "desktop",
        language: "ja",
        country: "JP",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 1);
    assert.equal(summary.totals.engagedVisitors, 1);
    assert.equal(summary.totals.pageViews, 1);
    assert.equal(summary.totals.suspectedCrawler, 0);
  });

  it("keeps a second open of the same planner URL later the same day", () => {
    // Arrange
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-11-18T01:00:00.000Z",
        visitorId: "human-keisan-later01",
        path: "/jisa/keisan",
        referrerHost: null,
        uaClass: "desktop",
        language: "ja",
        country: "JP",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-18T01:02:00.000Z",
        visitorId: "human-keisan-later01",
        path: "/jisa/keisan",
        referrerHost: null,
        uaClass: "desktop",
        language: "ja",
        country: "JP",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 1);
    assert.equal(summary.totals.pageViews, 2);
    assert.equal(summary.totals.suspectedCrawler, 0);
  });

  it("keeps an organizer who creates an event after opening /create directly", () => {
    // Arrange — 11/16 shape: direct create, then the form, then a saved event.
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-11-16T02:00:00.000Z",
        visitorId: "organizer-1116-00001",
        path: "/create",
        referrerHost: null,
        uaClass: "desktop",
        language: "ja",
        country: "JP",
        internal: 0,
      },
      {
        type: "page_engage",
        createdAt: "2026-11-16T02:00:05.000Z",
        visitorId: "organizer-1116-00001",
        path: "/create",
        referrerHost: null,
        uaClass: "desktop",
        language: "ja",
        country: "JP",
        internal: 0,
      },
      {
        type: "create_title_input",
        createdAt: "2026-11-16T02:00:20.000Z",
        visitorId: "organizer-1116-00001",
        path: "/create",
        internal: 0,
      },
      {
        type: "create_event",
        createdAt: "2026-11-16T02:01:00.000Z",
        visitorId: "organizer-1116-00001",
        path: "/create",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 1);
    assert.equal(summary.totals.pageViews, 1);
    assert.equal(summary.totals.eventsCreated, 1);
    assert.equal(summary.totals.createTitleInputs, 1);
    assert.equal(summary.totals.suspectedCrawler, 0);
  });

  it("keeps a guest who answers from a shared link with no referrer", () => {
    // Arrange — LINE drops the referrer. The answer page is still a person.
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-11-17T03:00:00.000Z",
        visitorId: "guest-answer-1117-01",
        path: "/e/abc",
        referrerHost: null,
        uaClass: "mobile",
        language: "ja",
        country: "JP",
        utmSource: null,
        ref: null,
        internal: 0,
      },
      {
        type: "page_engage",
        createdAt: "2026-11-17T03:00:05.000Z",
        visitorId: "guest-answer-1117-01",
        path: "/e/abc",
        referrerHost: null,
        uaClass: "mobile",
        language: "ja",
        country: "JP",
        internal: 0,
      },
      {
        type: "availability_submit",
        createdAt: "2026-11-17T03:01:00.000Z",
        visitorId: "guest-answer-1117-01",
        path: "/e/abc",
        referrerHost: null,
        uaClass: "mobile",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 1);
    assert.equal(summary.totals.engagedVisitors, 1);
    assert.equal(summary.totals.pageViews, 1);
    assert.equal(summary.totals.availabilitySubmissions, 1);
    assert.equal(summary.totals.suspectedCrawler, 0);
  });

  it("keeps a create landing that arrived with a ref", () => {
    // Arrange
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-11-18T02:00:00.000Z",
        visitorId: "human-create-ref-001",
        path: "/create",
        referrerHost: null,
        ref: "newsletter",
        uaClass: "desktop",
        language: "ja",
        country: "JP",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 1);
    assert.equal(summary.totals.suspectedCrawler, 0);
    assert.deepEqual(summary.refs, [{ ref: "newsletter", pageViews: 1, uniqueVisitors: 1 }]);
  });

  it("leaves a known bot user agent in bots instead of suspectedCrawler", () => {
    // Arrange
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-11-09T02:15:00.000Z",
        visitorId: "known-bot-jisa-0001",
        path: "/jisa/tokyo-auckland",
        referrerHost: null,
        uaClass: "bot",
        language: "zh",
        country: "CN",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert
    assert.equal(summary.totals.bots, 1);
    assert.equal(summary.totals.suspectedCrawler, 0);
    assert.equal(summary.totals.uniqueVisitors, 0);
  });

  it("drops a dispersed desktop fleet of one-page diary and home bounces from visitors", () => {
    // Arrange — 2026-11-21 JST shape. English, so the zh desktop rule does not mark them first.
    assert.equal(DISTRIBUTED_CRAWLER_MIN_VISITORS, 8);
    assert.equal(DISTRIBUTED_CRAWLER_MIN_PATHS, 3);
    assert.equal(DISTRIBUTED_CRAWLER_MIN_COUNTRIES, 4);
    assert.equal(DISTRIBUTED_CRAWLER_MAX_TOP_COUNTRY_SHARE, 0.7);
    const countries = [
      ...Array.from({ length: 12 }, () => "CN"),
      ...Array.from({ length: 6 }, () => "SG"),
      ...Array.from({ length: 2 }, () => "HK"),
      ...Array.from({ length: 3 }, () => "MX"),
      "US",
      "DK",
      "FR",
    ];
    const paths = [
      "/ko",
      "/blog/2026-11-07-a",
      "/blog/2026-11-08-a",
      "/blog/2026-11-09-a",
      "/blog/2026-11-10-a",
      "/blog/2026-11-11-a",
      "/blog/2026-11-12-a",
      "/blog/2026-11-13-a",
      "/blog/2026-11-14-a",
      "/blog/2026-11-15-a",
      "/blog/2026-11-16-a",
      "/blog/2026-11-17-a",
    ];
    const start = Date.parse("2026-11-20T18:00:00.000Z");
    const fleet = countries.map((country, index) => ({
      type: "page_view",
      createdAt: new Date(start + index * 60_000).toISOString(),
      visitorId: `en-fleet-1121-${index}`,
      path: paths[index % paths.length],
      referrerHost: null,
      uaClass: "desktop",
      language: "en",
      country,
      utmSource: null,
      ref: null,
      internal: 0,
    }));
    const humans = [
      ...Array.from({ length: 4 }, (_, index) => ({
        type: "page_view",
        createdAt: new Date(start + (30 + index) * 60_000).toISOString(),
        visitorId: `ja-mobile-${index}`,
        path: "/",
        referrerHost: null,
        uaClass: "mobile",
        language: "ja",
        country: "JP",
        internal: 0,
      })),
      {
        type: "page_view",
        createdAt: "2026-11-20T20:00:00.000Z",
        visitorId: "zh-human-created",
        path: "/create",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        internal: 0,
      },
      {
        type: "create_event",
        createdAt: "2026-11-20T20:01:00.000Z",
        visitorId: "zh-human-created",
        path: "/create",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics([...fleet, ...humans], "Asia/Tokyo");

    // Assert — the 26 bounces are gone. JP mobile and the zh person who created stay.
    assert.equal(countries.length, 26);
    assert.equal(summary.totals.uniqueVisitors, 5);
    assert.equal(summary.totals.pageViews, 5);
    assert.equal(summary.totals.eventsCreated, 1);
    assert.equal(summary.totals.engagedVisitors, 0);
    assert.equal(summary.totals.suspectedCrawler, 26);
    assert.equal(summary.totals.suspectedAutomated, 0);
    assert.equal(summary.totals.bots, 0);
    assert.equal(summary.daily[0]?.date, "2026-11-21");
    assert.equal(summary.daily[0]?.uniqueVisitors, 5);
    assert.equal(summary.daily[0]?.pageViews, 5);
    assert.equal(summary.daily[0]?.suspectedCrawler, 26);
    assert.deepEqual(summary.languages, [
      { language: "ja", pageViews: 4, uniqueVisitors: 4 },
      { language: "zh", pageViews: 1, uniqueVisitors: 1 },
    ]);
    assert.deepEqual(summary.countries, [
      { country: "JP", pageViews: 4, uniqueVisitors: 4 },
      { country: "CN", pageViews: 1, uniqueVisitors: 1 },
    ]);
    assert.deepEqual(summary.devices, [
      { device: "mobile", pageViews: 4, uniqueVisitors: 4 },
      { device: "desktop", pageViews: 1, uniqueVisitors: 1 },
    ]);
    assert.deepEqual(
      summary.paths.map((entry) => entry.path),
      ["/", "/create"],
    );
  });

  it("drops zh desktop bounces outside Japan even under the fleet size, including the 4 second beacon", () => {
    // Arrange — seven is under the fleet size. A beacon on that same blog page is the same shape.
    const start = Date.parse("2026-11-21T02:00:00.000Z");
    const paths = ["/ko", "/blog/2026-11-07-a", "/blog/2026-11-08-a"];
    const countries = ["CN", "SG", "HK", "US", "MX", "DK", "FR"];
    const fleet = countries.map((country, index) => ({
      type: "page_view",
      createdAt: new Date(start + index * 60_000).toISOString(),
      visitorId: `zh-fleet-short-${index}`,
      path: paths[index % paths.length],
      referrerHost: null,
      uaClass: "desktop",
      language: "zh",
      country,
      internal: 0,
    }));
    const rows = [
      ...fleet,
      {
        type: "page_view",
        createdAt: "2026-11-21T02:30:00.000Z",
        visitorId: "zh-reader-engage",
        path: "/blog/2026-11-07-a",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        internal: 0,
      },
      {
        type: "page_engage",
        createdAt: "2026-11-21T02:30:05.000Z",
        visitorId: "zh-reader-engage",
        path: "/blog/2026-11-07-a",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert — the seven bounces and the beacon-only reader are out.
    assert.equal(summary.totals.uniqueVisitors, 0);
    assert.equal(summary.totals.engagedVisitors, 0);
    assert.equal(summary.totals.pageViews, 0);
    assert.equal(summary.totals.suspectedCrawler, 8);
  });

  it("drops a zh desktop reload and a one-page beacon outside Japan, and keeps real visitors", () => {
    // Arrange — 2026-12-03 JST. Two loads inside 3 seconds, and one page plus the 4 second beacon.
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-12-02T16:00:00.000Z",
        visitorId: "reload-home",
        path: "/",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-12-02T16:00:02.000Z",
        visitorId: "reload-home",
        path: "/",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        internal: 0,
      },
      {
        type: "page_engage",
        createdAt: "2026-12-02T16:00:04.000Z",
        visitorId: "reload-home",
        path: "/",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-12-02T16:01:00.000Z",
        visitorId: "reload-create",
        path: "/en/create",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        utmSource: "planner",
        utmMedium: "planner_cta",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-12-02T16:01:01.000Z",
        visitorId: "reload-create",
        path: "/en/create?utm_source=planner",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        utmSource: "planner",
        utmMedium: "planner_cta",
        internal: 0,
      },
      {
        type: "page_engage",
        createdAt: "2026-12-02T16:01:03.000Z",
        visitorId: "reload-create",
        path: "/en/create",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-12-02T16:02:00.000Z",
        visitorId: "reload-planner",
        path: "/en/meeting-planner",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "HK",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-12-02T16:02:02.000Z",
        visitorId: "reload-planner",
        path: "/en/meeting-planner/",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "HK",
        internal: 0,
      },
      {
        type: "page_engage",
        createdAt: "2026-12-02T16:03:00.000Z",
        visitorId: "blog-bounce",
        path: "/blog/2026-11-22-heijitsu-30pun",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh-CN",
        country: "SG",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-12-02T16:03:04.000Z",
        visitorId: "blog-bounce",
        path: "/blog/2026-11-22-heijitsu-30pun",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh-CN",
        country: "SG",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-12-02T16:04:00.000Z",
        visitorId: "td-bounce",
        path: "/en/time-difference/london-dubai",
        referrerHost: "google.com",
        uaClass: "desktop",
        language: "zh",
        country: "US",
        internal: 0,
      },
      {
        type: "page_engage",
        createdAt: "2026-12-02T16:04:05.000Z",
        visitorId: "td-bounce",
        path: "/en/time-difference/london-dubai",
        referrerHost: "google.com",
        uaClass: "desktop",
        language: "zh",
        country: "US",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-12-02T16:05:00.000Z",
        visitorId: "create-beacon",
        path: "/en/create",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "MX",
        internal: 0,
      },
      {
        type: "page_engage",
        createdAt: "2026-12-02T16:05:04.000Z",
        visitorId: "create-beacon",
        path: "/en/create",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "MX",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-12-02T16:10:00.000Z",
        visitorId: "jp-reload",
        path: "/",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "JP",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-12-02T16:10:01.000Z",
        visitorId: "jp-reload",
        path: "/",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "JP",
        internal: 0,
      },
      {
        type: "page_engage",
        createdAt: "2026-12-02T16:10:04.000Z",
        visitorId: "jp-reload",
        path: "/",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "JP",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-12-02T16:11:00.000Z",
        visitorId: "creator",
        path: "/create",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        internal: 0,
      },
      {
        type: "create_event",
        createdAt: "2026-12-02T16:11:20.000Z",
        visitorId: "creator",
        path: "/create",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-12-02T16:12:00.000Z",
        visitorId: "browser",
        path: "/",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-12-02T16:12:02.000Z",
        visitorId: "browser",
        path: "/blog/2026-11-17-a",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-12-02T16:13:00.000Z",
        visitorId: "mobile",
        path: "/ko",
        referrerHost: null,
        uaClass: "mobile",
        language: "zh",
        country: "CN",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-12-02T16:14:00.000Z",
        visitorId: "shared",
        path: "/en/e/abc",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "US",
        internal: 0,
      },
      {
        type: "page_engage",
        createdAt: "2026-12-02T16:14:04.000Z",
        visitorId: "shared",
        path: "/en/e/abc",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "US",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-12-02T16:15:00.000Z",
        visitorId: "answered",
        path: "/e/answered",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "SG",
        internal: 0,
      },
      {
        type: "availability_submit",
        createdAt: "2026-12-02T16:15:30.000Z",
        visitorId: "answered",
        path: "/e/answered",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "SG",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-12-02T16:16:00.000Z",
        visitorId: "returner",
        path: "/",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "HK",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-12-02T16:17:00.000Z",
        visitorId: "returner",
        path: "/",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "HK",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-12-02T16:18:00.000Z",
        visitorId: "engage-other",
        path: "/ko/create",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        internal: 0,
      },
      {
        type: "page_engage",
        createdAt: "2026-12-02T16:18:04.000Z",
        visitorId: "engage-other",
        path: "/create",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-12-02T16:19:00.000Z",
        visitorId: "ja-us",
        path: "/",
        referrerHost: null,
        uaClass: "desktop",
        language: "ja",
        country: "US",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-12-02T16:20:00.000Z",
        visitorId: "unknown-country",
        path: "/de",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: null,
        internal: 0,
      },
      {
        type: "page_engage",
        createdAt: "2026-12-02T16:21:00.000Z",
        visitorId: "engage-only",
        path: "/blog/only-engage",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert — six short foreign visits are out. Japan, a create, a second page, and a shared link stay.
    assert.equal(summary.totals.uniqueVisitors, 10);
    assert.equal(summary.totals.pageViews, 13);
    assert.equal(summary.totals.engagedVisitors, 4);
    assert.equal(summary.totals.eventsCreated, 1);
    assert.equal(summary.totals.availabilitySubmissions, 1);
    assert.equal(summary.totals.suspectedCrawler, 6);
    assert.equal(summary.totals.suspectedAutomated, 0);
    assert.equal(summary.daily[0]?.date, "2026-12-03");
    assert.equal(summary.daily[0]?.uniqueVisitors, 10);
    assert.equal(summary.daily[0]?.engagedVisitors, 4);
    assert.equal(summary.daily[0]?.suspectedCrawler, 6);
    assert.equal(
      summary.paths.some((entry) =>
        entry.path === "/en/create" ||
        entry.path === "/en/meeting-planner" ||
        entry.path === "/blog/2026-11-22-heijitsu-30pun" ||
        entry.path === "/en/time-difference/london-dubai",
      ),
      false,
    );
    assert.deepEqual(summary.utm, []);
    assert.deepEqual(summary.languages, [
      { language: "zh", pageViews: 12, uniqueVisitors: 9 },
      { language: "ja", pageViews: 1, uniqueVisitors: 1 },
    ]);
  });

  it("drops eight dispersed one-page zh bounces and keeps the reader who engaged", () => {
    // Arrange — zh and zh-CN are the same language. The engaged reader is not an eighth crawler.
    const start = Date.parse("2026-11-21T04:00:00.000Z");
    const paths = ["/ko", "/blog/2026-11-07-a", "/blog/2026-11-17-a"];
    const countries = ["CN", "CN", "CN", "SG", "HK", "US", "MX", "FR"];
    const fleet = countries.map((country, index) => ({
      type: "page_view",
      createdAt: new Date(start + index * 60_000).toISOString(),
      visitorId: `zh-fleet-eight-${index}`,
      path: paths[index % paths.length],
      referrerHost: null,
      uaClass: "desktop",
      language: index % 2 === 0 ? "zh" : "zh-CN",
      country,
      internal: 0,
    }));
    const rows = [
      ...fleet,
      {
        type: "page_view",
        createdAt: "2026-11-21T04:40:00.000Z",
        visitorId: "zh-reader-clicked",
        path: "/blog/2026-11-07-a",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        internal: 0,
      },
      {
        type: "cta_click",
        createdAt: "2026-11-21T04:41:00.000Z",
        visitorId: "zh-reader-clicked",
        path: "/blog/2026-11-07-a",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-21T04:42:00.000Z",
        visitorId: "zh-mobile-real",
        path: "/ko",
        referrerHost: null,
        uaClass: "mobile",
        language: "zh",
        country: "CN",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 2);
    assert.equal(summary.totals.pageViews, 2);
    assert.equal(summary.totals.ctaClicks, 1);
    assert.equal(summary.totals.suspectedCrawler, 8);
    assert.equal(summary.totals.suspectedAutomated, 0);
    assert.deepEqual(summary.languages, [{ language: "zh", pageViews: 2, uniqueVisitors: 2 }]);
    assert.deepEqual(summary.countries, [{ country: "CN", pageViews: 2, uniqueVisitors: 2 }]);
    assert.deepEqual(
      summary.devices.map((entry) => entry.device),
      ["desktop", "mobile"],
    );
  });

  it("keeps a handful of one-page visits when the group is too small to be a fleet", () => {
    // Arrange — three direct diary opens, three countries, English. Not the 11/21 fleet.
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-11-15T02:00:00.000Z",
        visitorId: "zh-real-small-1",
        path: "/ko",
        referrerHost: null,
        uaClass: "desktop",
        language: "en",
        country: "CN",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-15T03:00:00.000Z",
        visitorId: "zh-real-small-2",
        path: "/blog/2026-11-07-a",
        referrerHost: null,
        uaClass: "desktop",
        language: "en",
        country: "SG",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-15T04:00:00.000Z",
        visitorId: "zh-real-small-3",
        path: "/blog/2026-11-08-a",
        referrerHost: null,
        uaClass: "desktop",
        language: "en",
        country: "US",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 3);
    assert.equal(summary.totals.pageViews, 3);
    assert.equal(summary.totals.suspectedCrawler, 0);
    assert.deepEqual(summary.languages, [{ language: "en", pageViews: 3, uniqueVisitors: 3 }]);
  });

  it("keeps Japanese diary readers when every bounce is from Japan", () => {
    // Arrange — many one-page visits, but one country, so this is not a rotating fleet.
    const paths = ["/blog/2026-11-07-a", "/blog/2026-11-08-a", "/blog/2026-11-09-a", "/"];
    const start = Date.parse("2026-11-21T01:00:00.000Z");
    const rows = Array.from({ length: 12 }, (_, index) => ({
      type: "page_view",
      createdAt: new Date(start + index * 60_000).toISOString(),
      visitorId: `ja-reader-${index}`,
      path: paths[index % paths.length],
      referrerHost: null,
      uaClass: "desktop",
      language: "ja",
      country: "JP",
      internal: 0,
    }));

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 12);
    assert.equal(summary.totals.pageViews, 12);
    assert.equal(summary.totals.suspectedCrawler, 0);
    assert.deepEqual(summary.countries, [{ country: "JP", pageViews: 12, uniqueVisitors: 12 }]);
  });

  it("keeps a desktop group that only opened two documents", () => {
    // Arrange — eight English visitors, four countries, but a shared pair of URLs.
    const countries = ["CN", "SG", "HK", "US", "MX", "FR", "DK", "GB"];
    const start = Date.parse("2026-11-21T06:00:00.000Z");
    const rows = countries.map((country, index) => ({
      type: "page_view",
      createdAt: new Date(start + index * 60_000).toISOString(),
      visitorId: `zh-two-paths-${index}`,
      path: index % 2 === 0 ? "/ko" : "/blog/2026-11-07-a",
      referrerHost: null,
      uaClass: "desktop",
      language: "en",
      country,
      internal: 0,
    }));

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 8);
    assert.equal(summary.totals.pageViews, 8);
    assert.equal(summary.totals.suspectedCrawler, 0);
  });

  it("keeps a language group when one country is more than seventy percent", () => {
    // Arrange — 9 of 12 are CN, with three other countries. English, so this is the fleet share rule.
    const countries = [
      ...Array.from({ length: 9 }, () => "CN"),
      "SG",
      "HK",
      "US",
    ];
    const paths = ["/ko", "/blog/2026-11-07-a", "/blog/2026-11-08-a"];
    const start = Date.parse("2026-11-21T07:00:00.000Z");
    const rows = countries.map((country, index) => ({
      type: "page_view",
      createdAt: new Date(start + index * 60_000).toISOString(),
      visitorId: `zh-mostly-cn-${index}`,
      path: paths[index % paths.length],
      referrerHost: null,
      uaClass: "desktop",
      language: "en",
      country,
      internal: 0,
    }));

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 12);
    assert.equal(summary.totals.pageViews, 12);
    assert.equal(summary.totals.suspectedCrawler, 0);
    assert.equal(summary.countries.find((entry) => entry.country === "CN")?.uniqueVisitors, 9);
  });

  it("drops diary bounces that share a day with the same quiet-page fleet", () => {
    // Arrange — six deep-page landings are already suspected. Four home and diary hits join them.
    const quiet = [
      ["/jisa/tokyo-london", "CN"],
      ["/jisa/tokyo-auckland", "SG"],
      ["/jisa/keisan", "HK"],
      ["/tsukaikata/bonenkai", "US"],
      ["/en/time-difference/tokyo-new-york", "MX"],
      ["/hikaku", "FR"],
    ] as const;
    const loose = [
      ["/ko", "CN"],
      ["/blog/2026-11-07-a", "SG"],
      ["/blog/2026-11-17-a", "DK"],
      ["/ko/", "US"],
    ] as const;
    const start = Date.parse("2026-11-21T08:00:00.000Z");
    const rows = [...quiet, ...loose].map(([path, country], index) => ({
      type: "page_view",
      createdAt: new Date(start + index * 60_000).toISOString(),
      visitorId: `zh-mixed-fleet-${index}`,
      path,
      referrerHost: null,
      uaClass: "desktop",
      language: "zh",
      country,
      internal: 0,
    }));

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert — /ko/ is the same document as /ko, and the diary hits are still out.
    assert.equal(summary.totals.uniqueVisitors, 0);
    assert.equal(summary.totals.pageViews, 0);
    assert.equal(summary.totals.suspectedCrawler, 10);
    assert.deepEqual(summary.paths, []);
    assert.deepEqual(summary.languages, []);
    assert.deepEqual(summary.countries, []);
  });

  it("keeps one-page bounces when a referred visit leaves the group under eight", () => {
    // Arrange — seven direct, one from Google, English. The referred visit is not a fleet member.
    const countries = ["CN", "SG", "HK", "US", "MX", "DK", "FR", "GB"];
    const paths = ["/ko", "/blog/2026-11-07-a", "/blog/2026-11-08-a"];
    const start = Date.parse("2026-11-21T09:00:00.000Z");
    const rows = countries.map((country, index) => ({
      type: "page_view",
      createdAt: new Date(start + index * 60_000).toISOString(),
      visitorId: `zh-with-google-${index}`,
      path: paths[index % paths.length],
      referrerHost: index === 7 ? "google.com" : null,
      uaClass: "desktop",
      language: "en",
      country,
      internal: 0,
    }));

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 8);
    assert.equal(summary.totals.pageViews, 8);
    assert.equal(summary.totals.suspectedCrawler, 0);
    assert.deepEqual(summary.referrers.find((entry) => entry.host === "google.com"), {
      host: "google.com",
      pageViews: 1,
      uniqueVisitors: 1,
    });
  });

  it("keeps a zh visitor who opened a second page on the fleet day", () => {
    // Arrange
    const start = Date.parse("2026-11-21T10:00:00.000Z");
    const paths = ["/ko", "/blog/2026-11-07-a", "/blog/2026-11-08-a"];
    const countries = ["CN", "CN", "SG", "HK", "US", "MX", "DK", "FR"];
    const fleet = countries.map((country, index) => ({
      type: "page_view",
      createdAt: new Date(start + index * 60_000).toISOString(),
      visitorId: `zh-fleet-browse-${index}`,
      path: paths[index % paths.length],
      referrerHost: null,
      uaClass: "desktop",
      language: "zh",
      country,
      internal: 0,
    }));
    const rows = [
      ...fleet,
      {
        type: "page_view",
        createdAt: "2026-11-21T10:30:00.000Z",
        visitorId: "zh-browsed-two",
        path: "/ko",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-21T10:31:00.000Z",
        visitorId: "zh-browsed-two",
        path: "/blog/2026-11-17-a",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert
    assert.equal(summary.totals.uniqueVisitors, 1);
    assert.equal(summary.totals.pageViews, 2);
    assert.equal(summary.totals.suspectedCrawler, 8);
    assert.deepEqual(summary.paths.map((entry) => entry.path).sort(), [
      "/blog/2026-11-17-a",
      "/ko",
    ]);
  });

  it("puts the dispersed fleet back into unique visitors when includeSuspected is set", () => {
    // Arrange
    const start = Date.parse("2026-11-21T11:00:00.000Z");
    const paths = ["/ko", "/blog/2026-11-07-a", "/blog/2026-11-08-a"];
    const countries = ["CN", "SG", "HK", "US", "MX", "DK", "FR", "GB"];
    const rows = [
      ...countries.map((country, index) => ({
        type: "page_view",
        createdAt: new Date(start + index * 60_000).toISOString(),
        visitorId: `zh-fleet-include-${index}`,
        path: paths[index % paths.length],
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country,
        internal: 0,
      })),
      {
        type: "page_view",
        createdAt: "2026-11-21T11:30:00.000Z",
        visitorId: "ja-home-include",
        path: "/",
        referrerHost: null,
        uaClass: "mobile",
        language: "ja",
        country: "JP",
        internal: 0,
      },
    ];

    // Act
    const filtered = aggregateAnalytics(rows, "Asia/Tokyo");
    const unfiltered = aggregateAnalytics(rows, "Asia/Tokyo", { includeSuspected: true });

    // Assert
    assert.equal(filtered.totals.uniqueVisitors, 1);
    assert.equal(filtered.totals.suspectedCrawler, 8);
    assert.equal(unfiltered.totals.uniqueVisitors, 9);
    assert.equal(unfiltered.totals.pageViews, 9);
    assert.equal(unfiltered.totals.suspectedCrawler, 8);
    assert.equal(unfiltered.daily[0]?.uniqueVisitors, 9);
    assert.equal(unfiltered.daily[0]?.suspectedCrawler, 8);
    assert.equal(unfiltered.languages.find((entry) => entry.language === "zh")?.uniqueVisitors, 8);
  });

  it("drops planner-tagged zh desktop bounces outside Japan and keeps real visitors", () => {
    // Arrange — 2026-11-30 JST. plannerCreateHref emits this UTM, so the tag is not the filter.
    const start = Date.parse("2026-11-29T16:00:00.000Z");
    const fleetCountries = ["CN", "SG", "HK", "US", "FR"];
    const fleetPaths = ["/create", "/en/create", "/ko/create"];
    const fleet = fleetCountries.map((country, index) => ({
      type: "page_view",
      createdAt: new Date(start + index * 60_000).toISOString(),
      visitorId: `planner-bounce-${index}`,
      path: fleetPaths[index % fleetPaths.length],
      referrerHost: null,
      uaClass: "desktop",
      language: index === 0 ? "zh-CN" : "zh",
      country,
      utmSource: "planner",
      utmMedium: "planner_cta",
      internal: 0,
    }));
    const probes = [
      ["/ko", "CN", "probe-ko"],
      ["/de", "SG", "probe-de"],
      ["/ko/sitemap_index.xml", "HK", "probe-sitemap"],
    ].map(([path, country, visitorId], index) => ({
      type: "page_view",
      createdAt: new Date(start + (10 + index) * 60_000).toISOString(),
      visitorId,
      path,
      referrerHost: null,
      uaClass: "desktop",
      language: "zh",
      country,
      internal: 0,
    }));
    const humans = [
      {
        type: "page_view",
        createdAt: "2026-11-29T18:00:00.000Z",
        visitorId: "ja-planner-click",
        path: "/create",
        referrerHost: null,
        uaClass: "desktop",
        language: "ja",
        country: "JP",
        utmSource: "planner",
        utmMedium: "planner_cta",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-29T18:05:00.000Z",
        visitorId: "zh-in-japan",
        path: "/ko",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "JP",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-29T18:10:00.000Z",
        visitorId: "zh-engaged",
        path: "/create",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        utmSource: "planner",
        utmMedium: "planner_cta",
        internal: 0,
      },
      {
        // 20s is past the 15s span, so this return stays. A beacon at 4s would not.
        type: "page_engage",
        createdAt: "2026-11-29T18:10:20.000Z",
        visitorId: "zh-engaged",
        path: "/create",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-29T18:15:00.000Z",
        visitorId: "zh-mobile",
        path: "/ko",
        referrerHost: null,
        uaClass: "mobile",
        language: "zh",
        country: "CN",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-29T18:20:00.000Z",
        visitorId: "zh-shared",
        path: "/e/abc",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "US",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-29T18:25:00.000Z",
        visitorId: "zh-answered",
        path: "/en/e/abc",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "SG",
        internal: 0,
      },
      {
        type: "availability_submit",
        createdAt: "2026-11-29T18:26:00.000Z",
        visitorId: "zh-answered",
        path: "/en/e/abc",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "SG",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-29T18:30:00.000Z",
        visitorId: "zh-ko-shared",
        path: "/ko/e/abc",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "FR",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-29T18:35:00.000Z",
        visitorId: "zh-browsed",
        path: "/ko",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "HK",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-29T18:36:00.000Z",
        visitorId: "zh-browsed",
        path: "/de",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "HK",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-29T18:40:00.000Z",
        visitorId: "zh-unknown-country",
        path: "/de",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: null,
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-29T18:41:00.000Z",
        visitorId: "zh-xx-country",
        path: "/ko",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "XX",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-29T18:45:00.000Z",
        visitorId: "en-desktop-abroad",
        path: "/de/sitemap_index.xml",
        referrerHost: "google.com",
        uaClass: "desktop",
        language: "en",
        country: "FR",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-29T18:50:00.000Z",
        visitorId: "ja-abroad",
        path: "/",
        referrerHost: null,
        uaClass: "desktop",
        language: "ja",
        country: "US",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-29T18:55:00.000Z",
        visitorId: "zh-no-device",
        path: "/ko",
        referrerHost: null,
        uaClass: null,
        language: "zh",
        country: "CN",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics([...fleet, ...probes, ...humans], "Asia/Tokyo");

    // Assert — five planner hits and three probes are out. The humans stay, including the planner CTA.
    assert.equal(fleet.length, 5);
    assert.equal(summary.totals.uniqueVisitors, 13);
    assert.equal(summary.totals.pageViews, 14);
    assert.equal(summary.totals.engagedVisitors, 1);
    assert.equal(summary.totals.availabilitySubmissions, 1);
    assert.equal(summary.totals.suspectedCrawler, 8);
    assert.equal(summary.totals.suspectedAutomated, 0);
    assert.equal(summary.daily[0]?.date, "2026-11-30");
    assert.equal(summary.daily[0]?.uniqueVisitors, 13);
    assert.equal(summary.daily[0]?.suspectedCrawler, 8);
    assert.equal(
      summary.paths.some((entry) => entry.path === "/en/create" || entry.path === "/ko/create"),
      false,
    );
    assert.deepEqual(summary.utm, [
      {
        source: "planner",
        medium: "planner_cta",
        campaign: "(none)",
        pageViews: 2,
        uniqueVisitors: 2,
      },
    ]);
    assert.deepEqual(summary.languages, [
      { language: "zh", pageViews: 11, uniqueVisitors: 10 },
      { language: "ja", pageViews: 2, uniqueVisitors: 2 },
      { language: "en", pageViews: 1, uniqueVisitors: 1 },
    ]);
    assert.deepEqual(summary.countries, [
      { country: "CN", pageViews: 3, uniqueVisitors: 3 },
      { country: "(unknown)", pageViews: 2, uniqueVisitors: 2 },
      { country: "FR", pageViews: 2, uniqueVisitors: 2 },
      { country: "HK", pageViews: 2, uniqueVisitors: 1 },
      { country: "JP", pageViews: 2, uniqueVisitors: 2 },
      { country: "US", pageViews: 2, uniqueVisitors: 2 },
      { country: "SG", pageViews: 1, uniqueVisitors: 1 },
    ]);
  });

  it("puts zh desktop bounces back into unique visitors when includeSuspected is set", () => {
    // Arrange
    const rows = [
      {
        type: "page_view",
        createdAt: "2026-11-29T16:00:00.000Z",
        visitorId: "planner-include-cn",
        path: "/create",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "CN",
        utmSource: "planner",
        utmMedium: "planner_cta",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-29T16:05:00.000Z",
        visitorId: "planner-include-sg",
        path: "/en/create",
        referrerHost: null,
        uaClass: "desktop",
        language: "zh",
        country: "SG",
        utmSource: "planner",
        utmMedium: "planner_cta",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-29T18:00:00.000Z",
        visitorId: "ja-home-include-zh",
        path: "/",
        referrerHost: null,
        uaClass: "mobile",
        language: "ja",
        country: "JP",
        internal: 0,
      },
    ];

    // Act
    const filtered = aggregateAnalytics(rows, "Asia/Tokyo");
    const unfiltered = aggregateAnalytics(rows, "Asia/Tokyo", { includeSuspected: true });

    // Assert
    assert.equal(filtered.totals.uniqueVisitors, 1);
    assert.equal(filtered.totals.suspectedCrawler, 2);
    assert.deepEqual(filtered.utm, []);
    assert.equal(unfiltered.totals.uniqueVisitors, 3);
    assert.equal(unfiltered.totals.pageViews, 3);
    assert.equal(unfiltered.totals.suspectedCrawler, 2);
    assert.deepEqual(unfiltered.utm, [
      {
        source: "planner",
        medium: "planner_cta",
        campaign: "(none)",
        pageViews: 2,
        uniqueVisitors: 2,
      },
    ]);
  });
});

describe("engagement beacon rules", () => {
  it("sends after a continuous visible stretch or the first interaction, and only once", () => {
    // Arrange
    const gate = createEngagementScheduler();
    const t0 = 1_000_000;

    // Act
    const hidden = gate.onVisibility(false, t0);
    const shown = gate.onVisibility(true, t0);
    const tooSoon = gate.onVisibility(true, t0 + ENGAGE_VISIBLE_MS - 1);
    const stayed = gate.onVisibility(true, t0 + ENGAGE_VISIBLE_MS);
    const again = gate.onInteraction();

    // Assert
    assert.equal(hidden, "wait");
    assert.equal(shown, "wait");
    assert.equal(tooSoon, "wait");
    assert.equal(stayed, "send");
    assert.equal(again, "ignore");
  });

  it("resets the visible clock when the page is hidden, and a gesture sends immediately", () => {
    // Arrange
    const visibleGate = createEngagementScheduler();
    const gestureGate = createEngagementScheduler();
    const t0 = 5_000;

    // Act
    visibleGate.onVisibility(true, t0);
    const hidden = visibleGate.onVisibility(false, t0 + 2_000);
    visibleGate.onVisibility(true, t0 + 2_000);
    const stillShort = visibleGate.onVisibility(true, t0 + 2_000 + ENGAGE_VISIBLE_MS - 1);
    const stayedAgain = visibleGate.onVisibility(true, t0 + 2_000 + ENGAGE_VISIBLE_MS);
    const gesture = gestureGate.onInteraction();
    const secondGesture = gestureGate.onInteraction();

    // Assert
    assert.equal(hidden, "wait");
    assert.equal(stillShort, "wait");
    assert.equal(stayedAgain, "send");
    assert.equal(gesture, "send");
    assert.equal(secondGesture, "ignore");
    assert.equal(gestureGate.onVisibility(true, t0 + 60_000), "ignore");
  });

  it("does not arm engagement for webdriver or a known preview user agent", () => {
    // Arrange
    const chrome =
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36";

    // Act / Assert
    assert.equal(shouldScheduleEngagement({ webdriver: false, userAgent: chrome }), true);
    assert.equal(shouldScheduleEngagement({ webdriver: true, userAgent: chrome }), false);
    assert.equal(
      shouldScheduleEngagement({
        webdriver: false,
        userAgent: "Mozilla/5.0 (compatible; vercel-screenshot/1.0; +https://vercel.com)",
      }),
      false,
    );
    assert.equal(shouldScheduleEngagement({ webdriver: false, userAgent: "" }), true);
  });
});

describe("language and country parsing", () => {
  it("keeps a primary language subtag and a two-letter country code", () => {
    // Arrange / Act / Assert
    assert.equal(primaryLanguageSubtag("ja-JP,ja;q=0.9,en-US;q=0.8"), "ja");
    assert.equal(primaryLanguageSubtag("en"), "en");
    assert.equal(primaryLanguageSubtag("zh-Hans,zh;q=0.9"), "zh");
    assert.equal(primaryLanguageSubtag("*"), null);
    assert.equal(primaryLanguageSubtag(null), null);
    assert.equal(countryFromVercelHeader("jp"), "JP");
    assert.equal(countryFromVercelHeader("US"), "US");
    assert.equal(countryFromVercelHeader("XX"), null);
    assert.equal(countryFromVercelHeader("JPN"), null);
    assert.equal(countryFromVercelHeader(null), null);
  });
});

describe("analytics ingest limits", () => {
  it("keeps flat metadata and drops nested values and over-long strings", () => {
    // Arrange
    const input = {
      placement: "footer",
      eventId: "abc",
      structural: true,
      slotCount: 4,
      nested: { secret: "nope" },
      note: "x".repeat(500),
    };

    // Act
    const stored = sanitizeAnalyticsMetadata(input);

    // Assert
    assert.deepEqual(stored, {
      placement: "footer",
      eventId: "abc",
      structural: true,
      slotCount: 4,
      note: "x".repeat(200),
    });
  });

  it("closes the summary in production when the key is unset", () => {
    // Arrange / Act / Assert
    assert.equal(
      analyticsSummaryAllowed({
        apiKey: undefined,
        authorization: null,
        queryKey: null,
        nodeEnv: "production",
      }),
      false,
    );
    assert.equal(
      analyticsSummaryAllowed({
        apiKey: undefined,
        authorization: null,
        queryKey: null,
        nodeEnv: "development",
      }),
      true,
    );
    assert.equal(
      analyticsSummaryAllowed({
        apiKey: "summary-secret",
        authorization: "Bearer summary-secret",
        queryKey: null,
        nodeEnv: "production",
      }),
      true,
    );
    assert.equal(
      analyticsSummaryAllowed({
        apiKey: "summary-secret",
        authorization: "Bearer wrong-secret",
        queryKey: "also-wrong",
        nodeEnv: "production",
      }),
      false,
    );
  });
});

describe("maybe switch counts", () => {
  it("counts maybe-on and maybe-off creates and toggles, and leaves internal and bot rows out", () => {
    // Arrange
    const rows = [
      {
        type: "create_event",
        createdAt: "2026-11-11T01:00:00.000Z",
        visitorId: "visitor-maybeoff00001",
        path: "/create",
        metadata: '{"eventId":"off","maybe_enabled":false}',
        internal: 0,
      },
      {
        type: "create_event",
        createdAt: "2026-11-11T01:01:00.000Z",
        visitorId: "visitor-maybeon000001",
        path: "/create",
        metadata: '{"eventId":"on","maybe_enabled":true}',
        internal: 0,
      },
      {
        type: "create_event",
        createdAt: "2026-11-11T01:02:00.000Z",
        visitorId: "visitor-internalmayb1",
        path: "/create",
        metadata: '{"maybe_enabled":false}',
        internal: 1,
      },
      {
        type: "settings_maybe_toggled",
        createdAt: "2026-11-11T01:03:00.000Z",
        visitorId: "visitor-maybetoggle01",
        path: "/e/off/edit",
        metadata: '{"from":true,"to":false,"had_existing_maybe":true}',
        internal: 0,
      },
      {
        type: "settings_maybe_toggled",
        createdAt: "2026-11-11T01:04:00.000Z",
        visitorId: "visitor-botmaybe00001",
        path: "/e/off/edit",
        metadata: '{"from":false,"to":true,"had_existing_maybe":false}',
        uaClass: "bot",
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "UTC");

    // Assert
    assert.equal(summary.totals.maybeDisabled, 1);
    assert.equal(summary.totals.maybeEnabled, 1);
    assert.equal(summary.totals.maybeToggles, 1);
    assert.equal(summary.totals.eventsCreated, 2);
    assert.equal(summary.totals.internal, 1);
    assert.equal(summary.totals.bots, 1);
    assert.equal(summary.totals.total, 3);
    assert.equal(summary.daily[0]?.maybeDisabled, 1);
    assert.equal(summary.daily[0]?.maybeToggles, 1);
  });
});

describe("creates by template", () => {
  it("groups human creates by template and leaves internal and bot rows out", () => {
    // Arrange
    const rows = [
      {
        type: "create_event",
        createdAt: "2026-11-20T01:00:00.000Z",
        visitorId: "visitor-bonenkai00001",
        path: "/create",
        metadata: '{"eventId":"a","maybe_enabled":true,"template":"bonenkai"}',
        internal: 0,
      },
      {
        type: "create_event",
        createdAt: "2026-11-20T01:01:00.000Z",
        visitorId: "visitor-bonenkai00002",
        path: "/create",
        metadata: '{"eventId":"b","template":"bonenkai"}',
        internal: 0,
      },
      {
        type: "create_event",
        createdAt: "2026-11-20T01:02:00.000Z",
        visitorId: "visitor-meeting000001",
        path: "/create",
        metadata: '{"eventId":"c","template":"meeting"}',
        internal: 0,
      },
      {
        type: "create_event",
        createdAt: "2026-11-20T01:03:00.000Z",
        visitorId: "visitor-blankcreate001",
        path: "/create",
        metadata: '{"eventId":"d","maybe_enabled":true}',
        internal: 0,
      },
      {
        type: "create_event",
        createdAt: "2026-11-20T01:04:00.000Z",
        visitorId: "visitor-junktemplate01",
        path: "/create",
        metadata: '{"eventId":"e","template":"Holiday party"}',
        internal: 0,
      },
      {
        type: "create_event",
        createdAt: "2026-11-20T01:05:00.000Z",
        visitorId: "visitor-internalbonen1",
        path: "/create",
        metadata: '{"eventId":"f","template":"bonenkai"}',
        internal: 1,
      },
      {
        type: "create_event",
        createdAt: "2026-11-20T01:06:00.000Z",
        visitorId: "visitor-botbonenkai001",
        path: "/create",
        metadata: '{"eventId":"g","template":"bonenkai"}',
        uaClass: "bot",
      },
      {
        type: "page_view",
        createdAt: "2026-11-20T01:07:00.000Z",
        visitorId: "visitor-bonenkai00001",
        path: "/",
        metadata: '{"template":"bonenkai"}',
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo");

    // Assert — page views do not become creates, and the old counters stay
    assert.equal(summary.totals.eventsCreated, 5);
    assert.equal(summary.totals.pageViews, 1);
    assert.equal(summary.totals.internal, 1);
    assert.equal(summary.totals.bots, 1);
    assert.equal(summary.totals.maybeEnabled, 2);
    assert.deepEqual(summary.createsByTemplate, [
      { template: "bonenkai", eventsCreated: 2 },
      { template: CREATE_TEMPLATE_NONE, eventsCreated: 2 },
      { template: "meeting", eventsCreated: 1 },
    ]);
  });
});

describe("review fixtures", () => {
  it("treats a trimmed [test] title as internal and leaves an ordinary title alone", () => {
    // Arrange / Act / Assert
    assert.equal(isTestEventTitle("  [TEST] 週次レビュー 11/22 "), true);
    assert.equal(isTestEventTitle("[test] 出欠 週次レビュー 11/22"), true);
    assert.equal(isTestEventTitle("週次レビュー確認"), false);
    assert.equal(isTestEventTitle("定例 [test] メモ"), false);
    assert.equal(isTestEventTitle(""), false);
    assert.equal(resolveStoredInternalFlag(null, "1"), "1");
    assert.equal(resolveStoredInternalFlag("1", null), "1");
    assert.equal(resolveStoredInternalFlag("1", "0"), null);
    assert.equal(resolveStoredInternalFlag(null, null), null);
  });

  it("marks a production request internal from the page header when the cookie is missing", () => {
    // Arrange — the API request itself is not loopback and has no ?internal=1
    const flagged = new NextRequest("https://autoki.app/api/events", {
      headers: {
        referer: "https://autoki.app/create",
        "x-autoki-internal": "1",
      },
    });
    const plain = new NextRequest("https://autoki.app/api/events", {
      headers: { referer: "https://autoki.app/create" },
    });

    // Act
    const flaggedContext = analyticsContextFromRequest(flagged);
    const plainContext = analyticsContextFromRequest(plain);

    // Assert
    assert.equal(flaggedContext.internal, 1);
    assert.equal(plainContext.internal, 0);
  });

  it("leaves a [test] create, answer, and confirm out of the human totals and keeps the ordinary event", () => {
    // Arrange — stored the way the 11/22 review rows were: internal 0, no visitor
    const when = "2026-11-22T03:00:00.000Z";
    const rows = [
      {
        type: "page_view",
        createdAt: when,
        visitorId: "visitor-real-0001",
        path: "/",
        internal: 0,
        uaClass: "desktop",
      },
      {
        type: "create_event",
        createdAt: when,
        visitorId: null,
        path: "/create",
        metadata: '{"eventId":"realEvt22","maybe_enabled":false,"template":"meeting"}',
        internal: 0,
        uaClass: "desktop",
      },
      {
        type: "availability_submit",
        createdAt: when,
        visitorId: "visitor-real-0001",
        path: "/e/realEvt22",
        metadata: '{"eventId":"realEvt22","slotCount":1}',
        internal: 0,
        uaClass: "desktop",
      },
      {
        type: "slot_confirm",
        createdAt: when,
        visitorId: null,
        path: "/e/realEvt22/results",
        metadata: '{"eventId":"realEvt22","slotKey":"2026-11-22T18:00"}',
        internal: 0,
        uaClass: "desktop",
      },
      {
        type: "create_event",
        createdAt: when,
        visitorId: null,
        path: "/create",
        metadata: '{"eventId":"testEvt22","maybe_enabled":true,"template":"bonenkai"}',
        internal: 0,
        uaClass: "desktop",
      },
      {
        type: "availability_submit",
        createdAt: when,
        visitorId: null,
        path: "/e/testEvt22",
        metadata: '{"eventId":"testEvt22","slotCount":1}',
        internal: 0,
        uaClass: "desktop",
      },
      {
        type: "slot_confirm",
        createdAt: when,
        visitorId: null,
        path: "/e/testEvt22/results",
        metadata: '{"eventId":"testEvt22","slotKey":"2026-11-22T19:00"}',
        internal: 0,
        uaClass: "desktop",
      },
      {
        type: "event_edit",
        createdAt: when,
        visitorId: null,
        path: "/e/testEvt22/edit",
        metadata: '{"eventId":"testEvt22","structural":false,"answerCount":1}',
        internal: 0,
        uaClass: "desktop",
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "Asia/Tokyo", {
      testEventIds: new Set(["testEvt22"]),
    });

    // Assert — the review fixtures move to internal; the ordinary event stays
    assert.equal(summary.totals.eventsCreated, 1);
    assert.equal(summary.totals.availabilitySubmissions, 1);
    assert.equal(summary.totals.slotConfirms, 1);
    assert.equal(summary.totals.eventEdits, 0);
    assert.equal(summary.totals.pageViews, 1);
    assert.equal(summary.totals.uniqueVisitors, 1);
    assert.equal(summary.totals.internal, 4);
    assert.equal(summary.totals.maybeEnabled, 0);
    assert.equal(summary.totals.maybeDisabled, 1);
    assert.deepEqual(summary.createsByTemplate, [{ template: "meeting", eventsCreated: 1 }]);
    assert.equal(summary.daily[0]?.date, "2026-11-22");
    assert.equal(summary.daily[0]?.eventsCreated, 1);
    assert.equal(summary.daily[0]?.availabilitySubmissions, 1);
    assert.equal(summary.daily[0]?.slotConfirms, 1);
  });
});

describe("legacy metadata paths and refs", () => {
  it("reads a legacy metadata path and ref", () => {
    // Act / Assert
    assert.equal(pathFromRow({ type: "page_view", createdAt: "", path: "/create" }), "/create");
    assert.equal(pathFromRow({ type: "page_view", createdAt: "", metadata: "1" }), "(unknown)");
    assert.equal(pathFromRow({ type: "page_view", createdAt: "", metadata: "null" }), "(unknown)");
    assert.equal(pathFromRow({ type: "page_view", createdAt: "", metadata: "{" }), "(unknown)");
    assert.equal(
      pathFromRow({ type: "page_view", createdAt: "", metadata: '{"path":"/create"}' }),
      "/create",
    );
    assert.equal(
      pathFromRow({ type: "page_view", createdAt: "", metadata: '{"path":"https://evil"}' }),
      "(unknown)",
    );
    assert.equal(refFromRow({ type: "page_view", createdAt: "", ref: "newsletter" }), "newsletter");
    assert.equal(
      refFromRow({ type: "page_view", createdAt: "", metadata: '{"ref":"newsletter"}' }),
      "newsletter",
    );
    assert.equal(
      refFromRow({ type: "page_view", createdAt: "", referrerHost: "producthunt.com" }),
      "producthunt",
    );
    assert.equal(refFromRow({ type: "page_view", createdAt: "", referrerHost: "example.com" }), null);
    assert.equal(refFromRow({ type: "page_view", createdAt: "" }), null);
  });

  it("falls back to UTC for a blank or unknown time zone", () => {
    // Act / Assert
    assert.equal(resolveTimeZone(null), "UTC");
    assert.equal(resolveTimeZone(""), "UTC");
    assert.equal(resolveTimeZone("UTC"), "UTC");
    assert.equal(resolveTimeZone("Not/AZone"), "UTC");
  });
});

describe("tied breakdowns", () => {
  it("ties template counts and utm page views", () => {
    // Arrange
    const when = "2026-11-20T01:00:00.000Z";
    const rows = [
      {
        type: "create_event",
        createdAt: when,
        visitorId: "template-tie-meeting01",
        path: "/create",
        metadata: '{"template":"meeting"}',
        internal: 0,
      },
      {
        type: "create_event",
        createdAt: when,
        visitorId: "template-tie-bonenkai1",
        path: "/create",
        metadata: '{"template":"bonenkai"}',
        internal: 0,
      },
      {
        type: "create_event",
        createdAt: when,
        visitorId: "template-tie-none00001",
        path: "/create",
        metadata: "{}",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: when,
        visitorId: "utm-tie-source-000001",
        path: "/",
        utmSource: "zeta",
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: when,
        visitorId: "utm-tie-medium-00001",
        path: "/",
        utmMedium: "email",
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "UTC");

    // Assert
    assert.deepEqual(summary.createsByTemplate, [
      { template: "bonenkai", eventsCreated: 1 },
      { template: "meeting", eventsCreated: 1 },
      { template: "(none)", eventsCreated: 1 },
    ]);
    assert.deepEqual(summary.utm, [
      { source: "(none)", medium: "email", campaign: "(none)", pageViews: 1, uniqueVisitors: 1 },
      { source: "zeta", medium: "(none)", campaign: "(none)", pageViews: 1, uniqueVisitors: 1 },
    ]);
  });

  it("ranks a busier campaign first and a named template ahead of a blank form", () => {
    // Arrange
    const when = "2026-11-20T01:00:00.000Z";
    const templates = aggregateAnalytics(
      [
        {
          type: "create_event",
          createdAt: when,
          visitorId: "template-blank-000001",
          path: "/create",
          metadata: "{}",
          internal: 0,
        },
        {
          type: "create_event",
          createdAt: when,
          visitorId: "template-named-000001",
          path: "/create",
          metadata: '{"template":"meeting"}',
          internal: 0,
        },
      ],
      "UTC",
    );
    const campaigns = aggregateAnalytics(
      [
        {
          type: "page_view",
          createdAt: when,
          visitorId: "utm-zeta-a-00000001",
          path: "/",
          utmSource: "zeta",
          internal: 0,
        },
        {
          type: "page_view",
          createdAt: when,
          visitorId: "utm-zeta-b-00000001",
          path: "/",
          utmSource: "zeta",
          internal: 0,
        },
        {
          type: "page_view",
          createdAt: when,
          visitorId: "utm-email-000000001",
          path: "/",
          utmMedium: "email",
          internal: 0,
        },
      ],
      "UTC",
    );

    // Assert
    assert.deepEqual(templates.createsByTemplate, [
      { template: "meeting", eventsCreated: 1 },
      { template: "(none)", eventsCreated: 1 },
    ]);
    assert.deepEqual(campaigns.utm, [
      { source: "zeta", medium: "(none)", campaign: "(none)", pageViews: 2, uniqueVisitors: 2 },
      { source: "(none)", medium: "email", campaign: "(none)", pageViews: 1, uniqueVisitors: 1 },
    ]);
  });

  it("slides a burst window when a later landing is outside 60 seconds", () => {
    // Arrange
    const start = Date.parse("2026-11-04T01:00:00.000Z");
    const hits = [
      { visitorId: "burst-window-v0-0000", at: 0 },
      { visitorId: "burst-window-v0-0000", at: 1000 },
      { visitorId: "burst-window-v1-0000", at: 1500 },
      { visitorId: "burst-window-v2-0000", at: 2000 },
      { visitorId: "burst-window-v3-0000", at: 3000 },
      { visitorId: "burst-window-v4-0000", at: 4000 },
      { visitorId: "burst-window-v5-0000", at: 5000 },
      { visitorId: "burst-window-v6-0000", at: 6000 },
      { visitorId: "burst-window-v7-0000", at: 7000 },
      { visitorId: "burst-window-late-a00", at: 61000 },
      { visitorId: "burst-window-late-b00", at: 63000 },
    ];
    const rows = hits.map((hit) => ({
      type: "page_view",
      createdAt: new Date(start + hit.at).toISOString(),
      visitorId: hit.visitorId,
      path: "/en/create",
      referrerHost: null,
      uaClass: "desktop",
      internal: 0,
    }));

    // Act
    const summary = aggregateAnalytics(rows, "UTC");

    // Assert — the duplicate landing counts twice; the last arrival is a lone crawler
    assert.equal(summary.totals.suspectedAutomated, 10);
    assert.equal(summary.totals.suspectedCrawler, 1);
  });

  it("treats a query-hash landing with an earlier engage as one crawler", () => {
    // Arrange
    const path = "/jisa/tokyo-auckland/?date=1#top";
    const rows = [
      {
        type: "page_view",
        createdAt: "not-a-time",
        visitorId: "visitor-nan-time-0001",
        path,
        internal: 0,
      },
      {
        type: "page_engage",
        createdAt: "2026-11-09T04:00:00.000Z",
        visitorId: "visitor-crawler-00001",
        path,
        internal: 0,
      },
      {
        type: "page_view",
        createdAt: "2026-11-09T04:00:10.000Z",
        visitorId: "visitor-crawler-00001",
        path,
        internal: 0,
      },
    ];

    // Act
    const summary = aggregateAnalytics(rows, "UTC");

    // Assert
    assert.equal(summary.totals.suspectedCrawler, 1);
  });
});

describe("request context and server dedupe", () => {
  it("reads utm and the ref cookie from the request", () => {
    // Arrange
    const withReferer = new NextRequest("https://autoki.app/create", {
      headers: {
        referer:
          "https://news.example/story?utm_source=newsletter&utm_medium=email&utm_campaign=oct&ref=from-page",
        cookie: "autoki_ref=from-cookie",
      },
    });
    const cookieOnly = new NextRequest("https://autoki.app/create", {
      headers: { cookie: "autoki_ref=from-cookie" },
    });
    const broken = new NextRequest("https://autoki.app/create", {
      headers: { referer: "http://[" },
    });

    // Act
    const referred = analyticsContextFromRequest(withReferer);
    const stored = analyticsContextFromRequest(cookieOnly);
    const invalid = analyticsContextFromRequest(broken);

    // Assert
    assert.equal(referred.utmSource, "newsletter");
    assert.equal(referred.utmMedium, "email");
    assert.equal(referred.utmCampaign, "oct");
    assert.equal(referred.ref, "from-page");
    assert.equal(stored.utmSource, null);
    assert.equal(stored.utmMedium, null);
    assert.equal(stored.utmCampaign, null);
    assert.equal(stored.ref, "from-cookie");
    assert.equal(invalid.utmSource, null);
    assert.equal(invalid.utmMedium, null);
    assert.equal(invalid.utmCampaign, null);
  });

  it("accepts the summary key from the query when the bearer is absent", () => {
    // Act / Assert
    assert.equal(
      analyticsSummaryAllowed({
        apiKey: "summary-secret",
        authorization: null,
        queryKey: "summary-secret",
        nodeEnv: "production",
      }),
      true,
    );
    assert.equal(
      analyticsSummaryAllowed({
        apiKey: "summary-secret",
        authorization: "Bearer wrong",
        queryKey: null,
        nodeEnv: "production",
      }),
      false,
    );
  });

  it("drops a non-string path, a blank metadata value, and a loopback host with a port", () => {
    // Arrange
    const many: Record<string, string> = {};
    for (let index = 0; index < 17; index += 1) many[`k${index}`] = "yes";

    // Act
    const kept = sanitizeAnalyticsMetadata({
      ...many,
      "": "drop",
      ["k".repeat(41)]: "no",
      note: "   ",
    });

    // Assert
    assert.equal(sanitizePath(12), null);
    assert.equal(sanitizePath("/a\nb"), null);
    assert.equal(primaryLanguageSubtag("123"), null);
    assert.equal(isTestEventTitle(42), false);
    assert.equal(isLoopbackReferrerHost("127.0.0.1:43123"), true);
    assert.equal(
      isInternalTraffic({
        cookie: null,
        referrerHostName: null,
        requestUrl: "https://autoki.app/create?internal=1",
      }),
      true,
    );
    assert.equal(sanitizeAnalyticsMetadata(null), undefined);
    assert.equal(sanitizeAnalyticsMetadata(["placement"]), undefined);
    assert.equal(sanitizeAnalyticsMetadata({ note: "   ", extra: { nested: true } }), undefined);
    assert.equal(kept?.k16, undefined);
    assert.equal(Object.keys(kept ?? {}).length, 16);
    assert.equal(kept?.k0, "yes");
  });
});

describe("server page-view dedupe", () => {
  afterEach(() => {
    resetDbForTests();
  });

  it("drops a second page view for the same visitor and path", async () => {
    // Arrange
    const client = createClient({ url: ":memory:" });
    setDbClientForTests(client);
    const db = await ensureDb();

    // Act
    const first = await trackAnalytics({
      type: "page_view",
      path: "/create",
      visitorId: "visitor-dedupe-0001",
      internal: 0,
    });
    const second = await trackAnalytics({
      type: "page_view",
      path: "/create",
      visitorId: "visitor-dedupe-0001",
    });
    const engaged = await trackAnalytics({
      type: "page_engage",
      path: "/create",
      visitorId: "visitor-dedupe-0001",
    });
    const created = await trackAnalytics({
      type: "create_event",
      path: "/create",
      visitorId: "visitor-dedupe-0001",
      metadata: { template: "meeting" },
      internal: 1,
      referrerHost: "example.com",
      uaClass: "desktop",
      utmSource: "newsletter",
      utmMedium: "email",
      utmCampaign: "oct",
      ref: "from-page",
      language: "ja",
      country: "JP",
    });
    await db.insert(events).values([
      {
        id: "evtTestTitle1",
        title: "[test] 定例",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "range",
        timeStart: 9,
        timeEnd: 10,
        organizerKey: "key",
        createdAt: "2026-11-02T00:00:00.000Z",
      },
      {
        id: "evtMidTitle01",
        title: "定例 [test]",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "range",
        timeStart: 9,
        timeEnd: 10,
        organizerKey: "key",
        createdAt: "2026-11-02T00:00:00.000Z",
      },
    ]);
    const testIds = await listTestEventIds();
    const safe = await trackAnalyticsSafe({ type: "share_open", path: "/create" });
    client.close();
    const errors: unknown[][] = [];
    const previousError = console.error;
    console.error = (...args: unknown[]) => {
      errors.push(args);
    };
    let failed: unknown;
    try {
      failed = await trackAnalyticsSafe({ type: "share_open", path: "/create" });
    } finally {
      console.error = previousError;
    }

    // Assert
    assert.deepEqual(first, { recorded: true });
    assert.deepEqual(second, { recorded: false });
    assert.deepEqual(engaged, { recorded: true });
    assert.deepEqual(created, { recorded: true });
    assert.equal(testIds.has("evtTestTitle1"), true);
    assert.equal(testIds.has("evtMidTitle01"), false);
    assert.equal(safe, undefined);
    assert.equal(failed, undefined);
    assert.equal(errors.length, 1);
  });
});

describe("server analytics helpers", () => {
  it("reads the visitor cookie, then the header, and merges campaign tags", () => {
    // Arrange
    const cookie = new NextRequest("https://autoki.app/create", {
      headers: {
        cookie: "autoki_vid=visitor-cookie-00001",
        "x-autoki-visitor": "visitor-header-00001",
      },
    });
    const header = new NextRequest("https://autoki.app/create", {
      headers: { "x-autoki-visitor": "visitor-header-00001" },
    });
    const neither = new NextRequest("https://autoki.app/create");

    // Act
    const fromCookie = serverAnalyticsFromRequest(cookie, {
      type: "create_event",
      path: "/create",
      metadata: { template: "meeting" },
      title: "[test] 定例",
    });
    const fromHeader = serverAnalyticsFromRequest(header, { type: "share_open", title: "定例" });
    const missing = readVisitorIdFromRequest(neither);

    // Assert
    assert.equal(fromCookie.visitorId, "visitor-cookie-00001");
    assert.equal(fromCookie.internal, 1);
    assert.equal(fromCookie.path, "/create");
    assert.equal(fromHeader.visitorId, "visitor-header-00001");
    assert.equal(fromHeader.internal, 0);
    assert.equal(missing, null);
    assert.deepEqual(mergeUtm({ source: "newsletter" }, { source: "fallback", medium: "email", campaign: "oct" }), {
      source: "newsletter",
      medium: "email",
      campaign: "oct",
    });
    assert.deepEqual(mergeUtm(null, null), { source: null, medium: null, campaign: null });
    assert.deepEqual(mergeUtm({ medium: "email" }, { source: "newsletter", medium: null, campaign: null }), {
      source: "newsletter",
      medium: "email",
      campaign: null,
    });
    assert.equal(
      analyticsContextFromRequest(
        new NextRequest("https://autoki.app/create", { headers: { cookie: "autoki_internal=1" } }),
      ).internal,
      1,
    );
    assert.equal(internalCookieAction(new URLSearchParams("internal=1")), "set");
    assert.equal(internalCookieAction(new URLSearchParams("internal=0")), "clear");
    assert.equal(internalCookieAction(new URLSearchParams("")), null);
    assert.equal(pageUrlMarksInternal("/create?internal=1"), true);
    assert.equal(referrerHost("file:///tmp/note", "https://autoki.app"), null);
    assert.equal(sanitizeAnalyticsMetadata({ "": "drop", ["k".repeat(41)]: "no" }), undefined);
  });

  it("bounds a Tokyo day and names the remaining summary counters", () => {
    // Act / Assert
    assert.deepEqual(analyticsRangeBounds("2026-09-10", "2026-09-10", "Asia/Tokyo"), {
      start: "2026-09-09T15:00:00.000Z",
      end: "2026-09-10T14:59:59.999Z",
    });
    assert.deepEqual(analyticsRangeBounds("nope", null, "UTC"), { start: undefined, end: undefined });
    assert.equal(typeToSummaryKey("share_open"), "shareOpens");
    assert.equal(typeToSummaryKey("best_slot_view"), "bestSlotViews");
  });

  it("reports how long the engagement beacon still has to wait and clears the page-view window", () => {
    // Arrange
    const gate = createEngagementScheduler(1000);
    const deduper = createPageViewDeduper(1000);

    // Act / Assert
    assert.equal(gate.msUntilVisibleSend(0), null);
    assert.equal(gate.onVisibility(true, 100), "wait");
    assert.equal(gate.msUntilVisibleSend(100), 1000);
    assert.equal(gate.msUntilVisibleSend(1200), 0);
    gate.onInteraction();
    assert.equal(gate.msUntilVisibleSend(1200), null);
    assert.equal(deduper.shouldRecord("/create", 0), true);
    deduper.reset();
    assert.equal(deduper.shouldRecord("/create", 0), true);
  });
});
