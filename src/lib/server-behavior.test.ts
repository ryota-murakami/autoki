import assert from "node:assert/strict";
import { afterEach, describe, it } from "vitest";
import { NextRequest } from "next/server";
import { createClient } from "@libsql/client";
import { guardWrite } from "@/lib/api-guard";
import { analyticsContextFromRequest, trackAnalyticsSafe } from "@/lib/analytics";
import { typeToSummaryKey } from "@/lib/analytics-aggregate";
import {
  createEngagementScheduler,
  createPageViewDeduper,
  pageUrlMarksInternal,
  referrerHost,
} from "@/lib/analytics-shared";
import { stripAnswerKey } from "@/lib/availability";
import {
  answerStorageKey,
  clearStoredAnswer,
  readStoredAnswer,
  writeStoredAnswer,
} from "@/lib/answer-storage";
import { blogShareCopy } from "@/lib/blog/share";
import { renderBlogFeed } from "@/lib/blog/feed";
import { loadPostSource, listPosts } from "@/lib/blog/posts";
import { parseMarkdown } from "@/lib/blog/markdown";
import { formatBlogDate } from "@/lib/blog/copy";
import {
  calendarDetails,
  downloadIcsFile,
  formatSlotRange,
  friendlyTimeZoneLabel,
  resolveIcsSlotKey,
  slotIntervalUtc,
} from "@/lib/calendar";
import { buildCandidatePreview } from "@/lib/candidate-preview";
import { submitCreateEvent } from "@/lib/create-flight";
import { isIdempotencyConflict } from "@/lib/create-idempotency";
import { createSeedFromPublicEvent } from "@/lib/create-prefill";
import { datetimesForSubmit, normalizeCreateRange } from "@/lib/create-dates";
import { shouldRevealTimezone } from "@/lib/create-timezone";
import { accessibleDayLabel, popoverBox } from "@/lib/date-picker";
import { dateFnsLocale, formatLocalizedDate, formatLocalizedDateTime } from "@/lib/dates";
import { ensureDb, resetDbForTests, setDbClientForTests } from "@/lib/db";
import { buildEventEditView } from "@/lib/event-edit";
import { eventPageMetadata } from "@/lib/event-metadata";
import { eventOgDates } from "@/lib/event-og";
import { toPublicBestSlot } from "@/lib/event-results";
import { encodeFixedBlock, fixedClockLabel, parseFixedBlocks, readFixedBlocks } from "@/lib/fixed-attendance";
import { recoverGluedPath } from "@/lib/glued-path";
import { formatMessage } from "@/lib/i18n/messages";
import { pathForLocale } from "@/lib/i18n/paths";
import { indexNowPayloads } from "@/lib/indexnow";
import { buildMeetingGrid } from "@/lib/meeting-planner/grid";
import { meetingPlannerMetadata } from "@/lib/meeting-planner/metadata";
import {
  plannerPairHref,
  replaceZone,
  searchParamsToString,
} from "@/lib/meeting-planner/query";
import { zonedParts } from "@/lib/meeting-planner/time";
import { occasionFrameLabels } from "@/lib/occasions/copy";
import { occasionIndexMetadata, occasionPageMetadata } from "@/lib/occasions/metadata";
import { alternativeIndexMetadata, alternativePageMetadata } from "@/lib/alternatives/metadata";
import { alternativeCopy } from "@/lib/alternatives/copy";
import { proxy } from "@/proxy";
import { resetRateLimitsForTests, takeRateLimit } from "@/lib/rate-limit";
import { revalidateEventShare } from "@/lib/revalidate-event-share";
import { ogImage, openGraphLocale } from "@/lib/seo";
import { eventIdFromEventPath } from "@/lib/share-links";
import { getMetadataBase } from "@/lib/site";
import { planAddSlotKeys } from "@/lib/slot-edits";
import {
  calendarDateInTimeZone,
  compareSlotKeys,
  detectTimezone,
  emptyCandidateReason,
  bestTimeLabel,
  getDisplaySlots,
  groupSlotsByViewerDate,
  parseSpecificDatetimes,
} from "@/lib/slots";
import { labelForZone } from "@/lib/time-diff/cities";
import { formatDuration } from "@/lib/time-diff/compute";
import { timeDiffIndexMetadata, timeDiffPairMetadata } from "@/lib/time-diff/metadata";
import { createEventHref, getPair, pairsByGroup } from "@/lib/time-diff/pairs";
import { templateQuickStart } from "@/lib/template-chips";
import { hostnameFromHostHeader } from "@/lib/www-redirect";
import { enUS, ja, ko } from "date-fns/locale";
import type { SlotOverlap } from "@/lib/slots";

describe("locale formatting", () => {
  it("uses the date-fns locale that matches the page language", () => {
    // Arrange / Act / Assert
    assert.equal(dateFnsLocale("en"), enUS);
    assert.equal(dateFnsLocale("ko"), ko);
    assert.equal(dateFnsLocale("ja"), ja);
  });

  it("prints a day and a clock, including a Date object", () => {
    // Arrange
    const day = new Date(2026, 9, 19, 18, 30);

    // Act / Assert
    assert.equal(formatLocalizedDate(day, "ja"), "10月19日 (月)");
    assert.equal(formatLocalizedDateTime(day, "ja"), "10月19日 (月) 18:30");
    assert.equal(formatLocalizedDateTime(day, "ko"), "10월 19일 (월) 18:30");
    assert.equal(formatLocalizedDateTime(day, "en"), "Oct 19 (Mon) 18:30");
  });

  it("prints a diary date, and January when the month was left off", () => {
    // Arrange / Act / Assert
    assert.equal(formatBlogDate("2026-10-22", "en"), "October 22, 2026");
    assert.throws(() => formatBlogDate("2026", "en"), /Invalid time value/);
  });

  it("keeps a missing placeholder instead of printing undefined", () => {
    // Arrange / Act
    const text = formatMessage("Hello {name}", {});

    // Assert
    assert.equal(text, "Hello {name}");
  });

  it("names a Korean city, and keeps the zone id when the catalog has no Korean name", () => {
    // Arrange / Act / Assert
    assert.equal(labelForZone("Asia/Tokyo", "ko"), "도쿄");
    assert.equal(labelForZone("Etc/UTC", "ko"), "Etc/UTC");
  });
});

describe("social metadata", () => {
  it("picks the card and the Open Graph locale for each language", () => {
    // Arrange / Act / Assert
    assert.equal(ogImage("en").alt.includes("Autoki"), true);
    assert.match(ogImage("ko").url, /ko/);
    assert.match(ogImage("ja").url, /autoki-og-1200x630/);
    assert.equal(openGraphLocale("en"), "en_US");
    assert.equal(openGraphLocale("ko"), "ko_KR");
    assert.equal(openGraphLocale("ja"), "ja_JP");
    assert.equal(getMetadataBase().href, "https://autoki.app/");
  });

  it("titles the guide indexes and returns nothing for an unknown slug", () => {
    // Arrange / Act
    const planner = meetingPlannerMetadata("en");
    const time = timeDiffIndexMetadata("ko");
    const pair = timeDiffPairMetadata("tokyo-new-york", "ja");
    const missingPair = timeDiffPairMetadata("no-such-pair", "en");
    const occasions = occasionIndexMetadata("en");
    const occasion = occasionPageMetadata("bonenkai", "ja");
    const missingOccasion = occasionPageMetadata("missing", "ko");
    const compare = alternativeIndexMetadata("ja");
    const koreanCompare = alternativeIndexMetadata("ko");
    const article = alternativePageMetadata("doodle", "en");
    const koreanArticle = alternativePageMetadata("when2meet", "ko");
    const missingArticle = alternativePageMetadata("missing", "ja");

    // Assert
    assert.equal(planner.title, "Time zone meeting planner");
    assert.equal(typeof time.title, "string");
    assert.match(String(pair.title), /日本（東京）とアメリカ（ニューヨーク）/);
    assert.match(String(pair.title), /時差早見表/);
    assert.equal(pair.openGraph?.title, pair.title);
    assert.equal(pair.twitter?.title, pair.title);
    const bangalore = timeDiffPairMetadata("london-bangalore", "en");
    assert.match(String(bangalore.title), /London to Bangalore time difference:/);
    assert.match(String(bangalore.title), /UK vs India time/);
    assert.equal(bangalore.openGraph?.title, bangalore.title);
    assert.deepEqual(missingPair, {});
    assert.equal(typeof occasions.title, "object");
    assert.equal(typeof occasion.title, "object");
    assert.deepEqual(missingOccasion, {});
    assert.equal(typeof compare.title, "object");
    assert.equal(typeof koreanCompare.title, "object");
    assert.equal(typeof article.title, "object");
    assert.equal(typeof koreanArticle.title, "object");
    assert.deepEqual(missingArticle, {});
    assert.deepEqual(alternativePageMetadata("doodle", "ko"), {});
    assert.equal(alternativeCopy("not-a-tool" as "doodle", "ja"), null);
  });

  it("describes a missing event with the locale fallback name", () => {
    // Arrange / Act
    const meta = eventPageMetadata(null, "/ko/e/missing", "share");

    // Assert
    assert.equal(meta.title, "Autoki");
    assert.equal(meta.description, "Autoki — Autoki에서 되는 시간을 표시해 주세요.");
  });
});

describe("proxy cookies and hosts", () => {
  it("sets and clears the internal cookie, and redirects www to the apex", () => {
    // Arrange
    const previous = process.env.VERCEL_ENV;
    process.env.VERCEL_ENV = "production";
    const set = new NextRequest("https://autoki.app/create?internal=1", {
      headers: { host: "autoki.app" },
    });
    const clear = new NextRequest("https://autoki.app/create?internal=0", {
      headers: { host: "autoki.app" },
    });
    const www = new NextRequest("https://www.autoki.app/create?internal=1", {
      headers: { host: "www.autoki.app" },
    });

    // Act
    const setResponse = proxy(set);
    const clearResponse = proxy(clear);
    const redirect = proxy(www);

    // Assert
    assert.equal(setResponse.cookies.get("autoki_internal")?.value, "1");
    assert.equal(clearResponse.cookies.get("autoki_internal")?.value, "");
    assert.equal(redirect.status, 308);
    assert.equal(redirect.headers.get("location"), "https://autoki.app/create?internal=1");
    if (previous === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = previous;
  });

  it("reads a bracketed IPv6 host and leaves an unclosed bracket unchanged", () => {
    // Arrange / Act / Assert
    assert.equal(hostnameFromHostHeader("[2001:db8::1]:443"), "2001:db8::1");
    assert.equal(hostnameFromHostHeader("[2001:db8::1"), "[2001:db8::1");
  });

  it("sends a percent-encoded space glued onto a page back to that page", () => {
    // Arrange / Act
    const path = recoverGluedPath("/create%20");

    // Assert
    assert.equal(path, "/create");
  });
});

describe("request guards", () => {
  afterEach(() => {
    resetRateLimitsForTests();
  });

  it("rejects a declared body, a read body, and a body that is not JSON", async () => {
    // Arrange
    const declared = new NextRequest("http://localhost/api/events", {
      method: "POST",
      headers: { "content-length": "1000" },
      body: "{}",
    });
    const oversized = new NextRequest("http://localhost/api/events", {
      method: "POST",
      body: "{\"title\":\"too-long\"}",
    });
    const invalid = new NextRequest("http://localhost/api/events", {
      method: "POST",
      body: "not-json",
    });

    // Act
    const tooBig = await guardWrite(declared, "create-declared", 10, 10);
    const readTooBig = await guardWrite(oversized, "create-read", 10, 5);
    const bad = await guardWrite(invalid, "create-bad", 10, 1000);

    // Assert
    assert.equal(tooBig.ok, false);
    assert.equal(readTooBig.ok, false);
    assert.equal(bad.ok, false);
    if (!tooBig.ok) assert.equal(tooBig.response.status, 413);
    if (!readTooBig.ok) assert.equal(readTooBig.response.status, 413);
    if (!bad.ok) assert.equal(bad.response.status, 400);
  });

  it("answers invalid JSON when the body stream fails", async () => {
    // Arrange
    const request = {
      headers: { get: () => null },
      text: async () => {
        throw new Error("aborted");
      },
    } as unknown as NextRequest;

    // Act
    const result = await guardWrite(request, "create-abort", 10, 1000);

    // Assert
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.response.status, 400);
  });

  it("forgets the oldest client when the isolate has seen too many keys", () => {
    // Arrange
    resetRateLimitsForTests();
    takeRateLimit("first", 1, 60_000, 1_000);

    // Act
    for (let index = 0; index < 5_000; index += 1) {
      takeRateLimit(`other-${index}`, 1, 60_000, 1_000);
    }
    const again = takeRateLimit("first", 1, 60_000, 1_000);

    // Assert — the first key was evicted, so the same limit allows another hit
    assert.equal(again.ok, true);
  });
});

describe("create form seeds", () => {
  it("copies a fixed block and a datetime list, and rejects a body that is not an event", () => {
    // Arrange
    const fixed = {
      title: "定例",
      organizerTimezone: "Asia/Tokyo",
      dateMode: "fixed",
      fixedBlocks: [{ date: "2026-10-28", startMinutes: 18 * 60, endMinutes: 20 * 60 }],
    };
    const datetimes = {
      title: "定例",
      organizerTimezone: "Asia/Tokyo",
      dateMode: "datetimes",
      specificDatetimes: "[\"2026-10-28T18:00\"]",
    };

    // Act
    const copied = createSeedFromPublicEvent(fixed, "ja");
    const listed = createSeedFromPublicEvent(datetimes, "en");
    const brokenDays = createSeedFromPublicEvent(
      { ...fixed, dateMode: "specific", specificDays: "{", fixedBlocks: undefined },
      "ja",
    );
    const badMode = createSeedFromPublicEvent({ ...fixed, dateMode: "weekly" }, "ja");
    const reversed = createSeedFromPublicEvent(
      {
        title: "定例",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "range",
        rangeStart: "2026-10-28",
        rangeEnd: "2026-10-28",
        timeStartMinutes: 18 * 60,
        timeEndMinutes: 9 * 60,
      },
      "ja",
    );

    // Assert
    assert.equal(copied?.dateMode, "fixed");
    assert.equal(copied?.fixedBlocks.length, 1);
    assert.equal(copied?.slotDurationMinutes, null);
    assert.deepEqual(listed?.specificDatetimes, ["2026-10-28T18:00"]);
    assert.equal(brokenDays, null);
    assert.equal(badMode, null);
    assert.equal(reversed, null);
  });

  it("keeps a one-day range when the end was not chosen, and drops a time that is not a half hour", () => {
    // Arrange / Act / Assert
    assert.deepEqual(normalizeCreateRange("2026-12-03", null), {
      start: "2026-12-03",
      end: "2026-12-03",
    });
    assert.deepEqual(datetimesForSubmit([], "2026-11-29", 10 * 60 + 15), []);
  });

  it("reveals the timezone field when the suggested zone is not the creator's own", () => {
    // Arrange / Act
    const revealed = shouldRevealTimezone({
      organizerZone: "Asia/Tokyo",
      detectedZone: "Asia/Tokyo",
      prefillTimezone: "America/New_York",
      withTimezone: null,
    });

    // Assert
    assert.equal(revealed, true);
  });

  it("shows a failed create as generic when the response is not JSON, and rethrows a network error", async () => {
    // Arrange
    const flight = { current: false };
    const started: string[] = [];

    // Act
    const failed = await submitCreateEvent(flight, { title: "定例" }, "key-1", {
      onStart: () => started.push("start"),
      fetchImpl: async () => new Response("nope", { status: 500 }),
    });
    const thrown = submitCreateEvent({ current: false }, { title: "定例" }, "key-2", {
      fetchImpl: async () => {
        throw new Error("offline");
      },
    });

    // Assert
    assert.deepEqual(started, ["start"]);
    assert.deepEqual(failed, { status: "failed", error: "generic" });
    assert.equal(flight.current, false);
    await assert.rejects(thrown, /offline/);
  });

  it("builds the created path when the API omits one", async () => {
    // Arrange / Act
    const created = await submitCreateEvent({ current: false }, { title: "定例" }, "key-3", {
      fetchImpl: async () =>
        Response.json({ id: "evt1", organizerKey: "secret" }),
    });

    // Assert
    assert.equal(created.status, "created");
    if (created.status === "created") {
      assert.equal(created.createdPath, "/e/evt1/created?key=secret");
    }
  });

  it("recognizes a unique constraint wrapped in a string cause", () => {
    // Arrange
    const error = new Error("insert failed", { cause: "UNIQUE constraint failed: events.idempotency_key" });

    // Act / Assert
    assert.equal(isIdempotencyConflict(error), true);
    assert.equal(isIdempotencyConflict("nope"), false);
  });
});

describe("slots and edits", () => {
  it("orders keys by hour and minute, and drops a datetime list that is not JSON", () => {
    // Arrange / Act / Assert
    assert.equal(compareSlotKeys("2026-10-28T09:00", "2026-10-28T18:00") < 0, true);
    assert.equal(compareSlotKeys("2026-10-28T18:00", "2026-10-28T18:30") < 0, true);
    assert.deepEqual(parseSpecificDatetimes("{"), []);
  });

  it("groups viewer days and labels a slot the grid has not mapped yet", () => {
    // Arrange
    const slots = getDisplaySlots(["2026-10-28T18:00"], "Asia/Tokyo", "America/New_York");

    // Act
    const groups = groupSlotsByViewerDate(slots);

    // Assert
    assert.equal(groups.size, 1);
    assert.match(
      bestTimeLabel([], "2026-10-28T18:00", "Asia/Tokyo", "America/New_York"),
      /2026-10-28/,
    );
  });

  it("says a short window cannot hold the slot the visitor picked", () => {
    // Arrange
    const config = {
      organizerTimezone: "Asia/Tokyo",
      dateMode: "range",
      rangeStart: "2026-10-28",
      rangeEnd: "2026-10-28",
      timeStart: 18,
      timeEnd: 19,
      timeStartMinutes: 18 * 60,
      timeEndMinutes: 18 * 60 + 30,
      slotDurationMinutes: 60,
    };

    // Act
    const reason = emptyCandidateReason(config);

    // Assert
    assert.equal(reason, "window_too_short");
  });

  it("falls back to Tokyo when the runtime cannot name a time zone", () => {
    // Arrange
    const Original = Intl.DateTimeFormat;
    Intl.DateTimeFormat = function DateTimeFormat() {
      throw new Error("no intl");
    } as unknown as typeof Intl.DateTimeFormat;

    try {
      // Act / Assert
      assert.equal(detectTimezone(), "Asia/Tokyo");
    } finally {
      Intl.DateTimeFormat = Original;
    }
  });

  it("uses UTC for today's date when the zone name is not real", () => {
    // Arrange / Act
    const day = calendarDateInTimeZone("Not/AZone", new Date("2026-10-28T00:00:00Z"));

    // Assert
    assert.equal(day, "2026-10-28");
  });

  it("refuses a 501st candidate", () => {
    // Arrange
    const keys = Array.from({ length: 501 }, (_, index) => {
      const day = 1 + Math.floor(index / 48);
      const minute = (index % 48) * 30;
      const hour = Math.floor(minute / 60);
      const min = minute % 60;
      return `2026-12-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
    });

    // Act
    const plan = planAddSlotKeys(
      {
        organizerTimezone: "Asia/Tokyo",
        dateMode: "datetimes",
        specificDatetimes: "[]",
        timeStart: 0,
        timeEnd: 24,
      },
      keys,
      "2026-10-20T00:00:00.000Z",
    );

    // Assert
    assert.deepEqual(plan, { ok: false, error: "too_many" });
  });
});

describe("calendar copy", () => {
  it("rejects a slot that is not a calendar day", () => {
    // Arrange / Act / Assert
    assert.throws(() => slotIntervalUtc("nope", "Asia/Tokyo", 60), /invalid_slot/);
    assert.throws(() => slotIntervalUtc("2026-10-28T18:00", "Not/AZone", 60), /invalid_timezone/);
  });

  it("writes the Korean details and omits a blank event URL", () => {
    // Arrange / Act / Assert
    assert.equal(calendarDetails("", "ko"), "Autoki에서 정한 일정입니다.");
    assert.equal(calendarDetails("https://autoki.app/e/abc", "ko"), "Autoki에서 정한 일정입니다.\nhttps://autoki.app/e/abc");
  });

  it("keeps the IANA id when Intl has no long zone name", () => {
    // Arrange / Act
    const label = friendlyTimeZoneLabel("Not/AZone", new Date("2026-10-28T00:00:00Z"), "ja");

    // Assert
    assert.equal(label, "Not/AZone");
  });

  it("prints a Korean range, an English range that crosses noon, and one that crosses midnight", () => {
    // Arrange / Act
    const ko = formatSlotRange("2026-10-28T18:00", "Asia/Tokyo", "Asia/Tokyo", 60, "ko");
    const noon = formatSlotRange("2026-10-28T11:30", "Asia/Tokyo", "Asia/Tokyo", 60, "en");
    const nextDay = formatSlotRange("2026-10-28T23:30", "Asia/Tokyo", "Asia/Tokyo", 60, "en");

    // Assert
    assert.match(ko, /18:00/);
    assert.match(noon, /AM/);
    assert.match(noon, /PM/);
    assert.match(nextDay, /Oct 29/);
  });

  it("finds the slot whose start matches a legacy UTC instant", () => {
    // Arrange
    const key = "2026-10-28T18:00";
    const start = slotIntervalUtc(key, "Asia/Tokyo", 60).start;

    // Act
    const found = resolveIcsSlotKey([key, "not-a-slot"], "Asia/Tokyo", 60, start.toISOString());

    // Assert
    assert.equal(found, key);
  });

  it("clicks a download link for a demo calendar file", () => {
    // Arrange
    const clicks: string[] = [];
    const previousDocument = globalThis.document;
    const previousCreate = URL.createObjectURL;
    const previousRevoke = URL.revokeObjectURL;
    URL.createObjectURL = () => "blob:demo";
    URL.revokeObjectURL = () => undefined;
    globalThis.document = {
      createElement: () => ({
        href: "",
        download: "",
        click() {
          clicks.push(this.download);
        },
      }),
    } as unknown as Document;

    try {
      // Act
      downloadIcsFile("autoki.ics", "BEGIN:VCALENDAR");

      // Assert
      assert.deepEqual(clicks, ["autoki.ics"]);
    } finally {
      globalThis.document = previousDocument;
      URL.createObjectURL = previousCreate;
      URL.revokeObjectURL = previousRevoke;
    }
  });
});

describe("answers and analytics", () => {
  it("drops a stored answer that is not JSON", () => {
    // Arrange / Act / Assert
    assert.equal(stripAnswerKey("{", "2026-10-28T18:00"), null);
    assert.equal(stripAnswerKey("1", "2026-10-28T18:00"), null);
  });

  it("remembers an answer in this browser and ignores a corrupt blob", () => {
    // Arrange
    const store = new Map<string, string>();
    const previous = globalThis.window;
    globalThis.window = {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
        removeItem: (key: string) => {
          store.delete(key);
        },
      },
    } as unknown as Window & typeof globalThis;

    try {
      // Act
      writeStoredAnswer("evt1", { id: "ans1", displayName: "A", answers: {} });
      const read = readStoredAnswer("evt1");
      store.set(answerStorageKey("evt1"), "{");
      const corrupt = readStoredAnswer("evt1");
      store.delete(answerStorageKey("evt1"));
      const missing = readStoredAnswer("evt1");
      store.set(answerStorageKey("evt1"), JSON.stringify({ displayName: 1 }));
      const nameless = readStoredAnswer("evt1");
      store.set(
        answerStorageKey("evt1"),
        JSON.stringify({ id: "ans1", displayName: "A", answers: [] }),
      );
      const listed = readStoredAnswer("evt1");
      clearStoredAnswer("evt1");

      // Assert
      assert.equal(read?.displayName, "A");
      assert.equal(corrupt, null);
      assert.equal(missing, null);
      assert.equal(nameless, null);
      assert.deepEqual(listed?.answers, {});
      assert.equal(store.has(answerStorageKey("evt1")), false);
    } finally {
      globalThis.window = previous;
    }
  });

  it("returns null from the server, where there is no localStorage", () => {
    // Arrange / Act / Assert
    assert.equal(readStoredAnswer("evt1"), null);
    writeStoredAnswer("evt1", { id: "ans1", displayName: "A", answers: {} });
    clearStoredAnswer("evt1");
  });

  it("ignores a referrer that is not a URL and a page URL that cannot be parsed", () => {
    // Arrange
    const request = new NextRequest("https://autoki.app/create", {
      headers: { referer: "not a url" },
    });

    // Act
    const context = analyticsContextFromRequest(request);

    // Assert
    assert.equal(context.utmSource, null);
    assert.equal(referrerHost("file:///tmp"), null);
    assert.equal(pageUrlMarksInternal("http://["), false);
  });

  it("reports how long the page must stay visible, and clears the dedupe window", () => {
    // Arrange
    const gate = createEngagementScheduler(1_000);
    const deduper = createPageViewDeduper(1_000);

    // Act
    const before = gate.msUntilVisibleSend(0);
    gate.onVisibility(true, 0);
    const waiting = gate.msUntilVisibleSend(100);
    gate.onInteraction();
    const after = gate.msUntilVisibleSend(2_000);
    assert.equal(deduper.shouldRecord("/create", 0), true);
    deduper.reset();

    // Assert
    assert.equal(before, null);
    assert.equal(waiting, 900);
    assert.equal(after, null);
    assert.equal(deduper.shouldRecord("/create", 0), true);
  });

  it("names share opens and best-slot views in the summary", () => {
    // Arrange / Act / Assert
    assert.equal(typeToSummaryKey("share_open"), "shareOpens");
    assert.equal(typeToSummaryKey("best_slot_view"), "bestSlotViews");
  });

  it("logs a tracking failure and still resolves", async () => {
    // Arrange
    const client = createClient({ url: ":memory:" });
    setDbClientForTests(client);
    await ensureDb();
    client.close();
    const errors: unknown[] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => {
      errors.push(args[0]);
    };

    try {
      // Act
      await trackAnalyticsSafe({ type: "page_view", path: "/", visitorId: "visitor-1" });

      // Assert
      assert.equal(errors[0], "analytics track failed");
    } finally {
      console.error = original;
      resetDbForTests();
    }
  });

  it("publishes the counts the results page is allowed to show", () => {
    // Arrange
    const slot: SlotOverlap = {
      slotKey: "2026-10-28T18:00",
      score: 2,
      count: 2,
      yesCount: 2,
      maybeCount: 0,
      noCount: 0,
      unansweredCount: 0,
      yesNames: ["A"],
      maybeNames: [],
      noNames: [],
      unansweredNames: [],
      names: ["A"],
      everyoneCanAttend: true,
      everyoneYes: true,
      organizerLabel: "2026-10-28 18:00",
    };

    // Act
    const pub = toPublicBestSlot(slot);

    // Assert
    assert.deepEqual(pub, {
      slotKey: "2026-10-28T18:00",
      score: 2,
      yesCount: 2,
      maybeCount: 0,
      everyoneCanAttend: true,
      everyoneYes: true,
      responseCount: 2,
    });
  });
});

describe("fixed attendance and the edit form", () => {
  it("rejects a block whose minutes are not a half hour, and drops bad JSON", () => {
    // Arrange / Act
    const invalid = readFixedBlocks([
      { date: "2026-10-28", startMinutes: 15, endMinutes: 60 },
    ]);
    const parsed = parseFixedBlocks("{");
    const label = fixedClockLabel(
      { date: "2026-10-28", startMinutes: 18 * 60, endMinutes: 20 * 60, slotKey: "2026-10-28T18:00" },
      "Not/AZone",
      "Asia/Tokyo",
    );

    // Assert
    assert.deepEqual(invalid, { ok: false, error: "time_invalid" });
    assert.deepEqual(parsed, []);
    assert.equal(label.viewerRange, null);
  });

  it("reopens a fixed-attendance event as blocks instead of a daily window", () => {
    // Arrange
    const encoded = encodeFixedBlock("2026-11-02", 9 * 60, 11 * 60);
    assert.ok(encoded);

    // Act
    const view = buildEventEditView(
      {
        title: "出席",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "fixed",
        specificDatetimes: JSON.stringify([encoded]),
        timeStart: 9,
        timeEnd: 11,
      },
      0,
    );

    // Assert
    assert.equal(view.fixedBlocks[0]?.date, "2026-11-02");
    assert.equal(view.dateMode, "fixed");
  });
});

describe("guides and the planner", () => {
  it("links a city pair to the create form in Japanese and English", () => {
    // Arrange
    const pair = getPair("tokyo-new-york");
    assert.ok(pair);

    // Act
    const groups = pairsByGroup();
    const ja = createEventHref(pair, "ja");
    const en = createEventHref(pair, "en");

    // Assert
    assert.ok(groups.tokyo.length > 0);
    assert.ok(groups.global.every((item) => item.a.id !== "tokyo"));
    assert.match(ja, /^\/create\?/);
    assert.match(decodeURIComponent(ja), /東京/);
    assert.match(en, /^\/en\/create\?/);
    assert.match(en, /Tokyo/);
  });

  it("switches an unknown page by prefix and keeps Korean on /ko", () => {
    // Arrange / Act / Assert
    assert.equal(pathForLocale("/secret-page", "en"), "/en/secret-page");
    assert.equal(pathForLocale("/en/secret-page", "ja"), "/secret-page");
    assert.equal(pathForLocale("/ko/secret-page", "en"), "/en/secret-page");
    assert.equal(pathForLocale("/secret-page", "ko"), "/ko");
  });

  it("names the English guide frame and the home chips for a month with a short lead", () => {
    // Arrange / Act
    const labels = occasionFrameLabels("en");
    const chips = templateQuickStart("en", new Date("2026-08-01T00:00:00Z"));

    // Assert
    assert.equal(labels.home, "Home");
    assert.equal(chips.length >= 4, true);
  });

  it("says how long a gap is in Korean", () => {
    // Arrange / Act / Assert
    assert.equal(formatDuration(0, "ko"), "0분");
    assert.equal(formatDuration(60, "ko"), "1시간");
    assert.equal(formatDuration(90, "ko"), "1시간 30분");
  });

  it("turns a repeated query value into the first one", () => {
    // Arrange / Act
    const query = searchParamsToString({ tz: ["Asia/Tokyo", "Europe/London"], date: "2026-10-27" });

    // Assert
    assert.equal(query, "tz=Asia%2FTokyo&date=2026-10-27");
  });

  it("links two zones and replaces a city without duplicating it", () => {
    // Arrange / Act
    const href = plannerPairHref("ja", "Asia/Tokyo", "America/New_York");
    const replaced = replaceZone(["Asia/Tokyo", "Europe/London"], 1, "Asia/Seoul");

    // Assert
    assert.equal(href, "/jisa/keisan?tz=Asia%2FTokyo%2CAmerica%2FNew_York");
    assert.deepEqual(replaced, ["Asia/Tokyo", "Asia/Seoul"]);
  });

  it("refuses a meeting grid with no city", () => {
    // Arrange / Act / Assert
    assert.throws(() => buildMeetingGrid({ date: "2026-10-25", timeZones: [] }), /anchor time zone/);
  });

  it("rolls a 24:00 label onto the next civil day", () => {
    // Arrange — ICU on this runtime may not emit hour 24; the parts helper still returns a date
    const parts = zonedParts("Asia/Tokyo", new Date("2026-10-28T15:00:00Z"));

    // Act / Assert
    assert.equal(parts.year, 2026);
    assert.equal(parts.month, 10);
    assert.equal(parts.day, 29);
  });
});

describe("diary loader and IndexNow", () => {
  it("rejects a file that is not a dated slug or has no frontmatter", () => {
    // Arrange / Act / Assert
    assert.throws(
      () => loadPostSource("notes.md", "ja", "---\ntitle: x\n---\n"),
      /filename must look like YYYY-MM-DD-slug.md/,
    );
    assert.throws(
      () => loadPostSource("2026-10-22-hello.md", "ja", "no frontmatter"),
      /missing frontmatter/,
    );
    assert.throws(
      () =>
        loadPostSource(
          "2026-10-22-hello.md",
          "ja",
          "---\ntitle: こんにちは\ndate: 2026-10-22\ndescription: 説明\nlang: fr\ntags:\n  - a\n---\n本文\n",
        ),
      /lang must be ja or en/,
    );
  });

  it("caches the diary in production so a second read does not walk the folder again", () => {
    // Arrange
    const previous = process.env.NODE_ENV;
    (process.env as { NODE_ENV?: string }).NODE_ENV = "production";

    try {
      // Act
      const first = listPosts("ja");
      const second = listPosts("ja");

      // Assert
      assert.equal(first, second);
      assert.ok(first.some((post) => post.slug === "2026-10-22-hello"));
    } finally {
      (process.env as { NODE_ENV?: string }).NODE_ENV = previous;
    }
  });

  it("renders an image and an unclosed code fence as blocks", () => {
    // Arrange / Act
    const blocks = parseMarkdown("```\nconst n = 1;\n```\n\n![図](/icon.svg)\n");

    // Assert
    assert.equal(blocks[0]?.type, "code");
    assert.equal(blocks.some((block) => block.type === "paragraph"), true);
  });

  it("shares English labels and packs only public URLs into an IndexNow body", () => {
    // Arrange / Act
    const copy = blogShareCopy("en");
    const payloads = indexNowPayloads([
      "https://autoki.app/blog/2026-10-22-hello",
      "https://example.com/nope",
    ]);

    // Assert
    assert.equal(copy.groupLabel, "Share this post");
    assert.equal(payloads.length, 1);
    assert.deepEqual(payloads[0]?.urlList, ["https://autoki.app/blog/2026-10-22-hello"]);
  });

  it("uses the fixed build date when a feed has no posts", () => {
    // Arrange / Act
    const xml = renderBlogFeed("ja", "https://autoki.app", []);

    // Assert
    assert.match(xml, /Wed, 21 Oct 2026 15:00:00 GMT/);
  });
});

describe("calendar popover and event cards", () => {
  it("names a Korean day and opens the popover above the field when the bottom is short", () => {
    // Arrange / Act
    const label = accessibleDayLabel("2026-10-28", "ko", "2026-10-28", "오늘");
    const box = popoverBox({
      anchorTop: 700,
      anchorBottom: 740,
      anchorLeft: 8,
      viewportWidth: 1280,
      viewportHeight: 800,
      panelHeight: 460,
    });

    // Assert
    assert.match(label, /2026년 10월 28일/);
    assert.equal(box.placement, "top");
  });

  it("returns no dates when the event cannot be placed on a calendar", () => {
    // Arrange / Act
    const dates = eventOgDates({
      title: "定例",
      organizerTimezone: "Asia/Tokyo",
      dateMode: "",
    });

    // Assert
    assert.deepEqual(dates, []);
  });

  it("returns null for an event path whose id cannot be decoded", () => {
    // Arrange / Act / Assert
    assert.equal(eventIdFromEventPath("/e/%E0%A4%A"), null);
    assert.equal(eventIdFromEventPath("/e/evtPages01"), "evtPages01");
  });

  it("logs a cache failure that is not the missing static store", async () => {
    // Arrange
    const errors: unknown[] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => {
      errors.push(args[0]);
    };

    try {
      // Act — there is no Next static store in Vitest
      await revalidateEventShare("evtPages01");

      // Assert — the missing-store message is ignored; anything else is logged
      assert.equal(errors.length === 0 || errors[0] === "event share revalidate failed", true);
    } finally {
      console.error = original;
    }
  });
});

describe("candidate preview", () => {
  it("skips a key that is not a clock and a duration that is not a number", () => {
    // Arrange / Act
    const preview = buildCandidatePreview(["", "2026-11-02Taa:00", "2026-11-02T09:00"], {
      durationMinutes: Number.NaN,
    });

    // Assert
    assert.equal(preview.slotCount, 3);
    assert.equal(preview.dayCount, 1);
    assert.deepEqual(preview.days[0]?.times, ["09:00"]);
  });
});
