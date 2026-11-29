import assert from "node:assert/strict";
import { describe, it, vi } from "vitest";
import {
  absoluteEventUrl,
  buildIcsEvent,
  calendarDetails,
  endQueryMatches,
  formatSlotRange,
  friendlyTimeZoneLabel,
  googleCalendarUrl,
  icsDownloadPath,
  calendarAddMetadata,
  downloadIcsFile,
  resolveIcsSlotKey,
  slotIntervalUtc,
} from "./calendar";

describe("slotIntervalUtc", () => {
  it("converts a Tokyo evening slot to the matching UTC range", () => {
    // Arrange
    const slotKey = "2026-10-28T18:00";

    // Act
    const range = slotIntervalUtc(slotKey, "Asia/Tokyo", 90);

    // Assert — JST is UTC+9 year round; 18:00 lasts 90 minutes
    assert.equal(range.start.toISOString(), "2026-10-28T09:00:00.000Z");
    assert.equal(range.end.toISOString(), "2026-10-28T10:30:00.000Z");
  });

  it("treats a legacy hourly key the same as :00", () => {
    // Arrange
    const legacy = slotIntervalUtc("2026-10-28T18", "Asia/Tokyo", 60);
    const modern = slotIntervalUtc("2026-10-28T18:00", "Asia/Tokyo", 60);

    // Act / Assert
    assert.equal(legacy.start.toISOString(), modern.start.toISOString());
    assert.equal(legacy.end.toISOString(), "2026-10-28T10:00:00.000Z");
  });

  it("keeps a New York slot on UTC while daylight saving is in effect and after it ends", () => {
    // Arrange / Act — 2026-11-01 is the US fall-back; Oct 28 is still EDT (UTC-4)
    const october = slotIntervalUtc("2026-10-28T18:00", "America/New_York", 60);
    const november = slotIntervalUtc("2026-11-02T09:00", "America/New_York", 60);

    // Assert
    assert.equal(october.start.toISOString(), "2026-10-28T22:00:00.000Z");
    assert.equal(october.end.toISOString(), "2026-10-28T23:00:00.000Z");
    assert.equal(november.start.toISOString(), "2026-11-02T14:00:00.000Z");
    assert.equal(november.end.toISOString(), "2026-11-02T15:00:00.000Z");
  });
});

describe("googleCalendarUrl", () => {
  it("builds a UTC template link that includes the event page and the viewer zone", () => {
    // Arrange
    const { start, end } = slotIntervalUtc("2026-10-28T18:00", "Asia/Tokyo", 60);
    const details = calendarDetails("https://autoki.app/e/abc", "ja");

    // Act
    const href = googleCalendarUrl({
      title: "定例 & 第1回",
      details,
      start,
      end,
      timeZone: "Asia/Tokyo",
    });
    const url = new URL(href);

    // Assert
    assert.equal(url.origin + url.pathname, "https://calendar.google.com/calendar/render");
    assert.equal(url.searchParams.get("action"), "TEMPLATE");
    assert.equal(url.searchParams.get("text"), "定例 & 第1回");
    assert.equal(url.searchParams.get("dates"), "20261028T090000Z/20261028T100000Z");
    assert.equal(url.searchParams.get("ctz"), "Asia/Tokyo");
    assert.match(url.searchParams.get("details") ?? "", /あうときで調整した予定です。/);
    assert.match(url.searchParams.get("details") ?? "", /https:\/\/autoki\.app\/e\/abc/);
  });
});

describe("buildIcsEvent", () => {
  it("writes the Tokyo slot in UTC and escapes commas in the title", () => {
    // Arrange
    const { start, end } = slotIntervalUtc("2026-10-28T18:00", "Asia/Tokyo", 60);
    const details = calendarDetails("https://autoki.app/e/abc", "en");

    // Act
    const ics = buildIcsEvent({
      uid: "abc-2026-10-28T18:00@autoki.app",
      title: "定例, 第1回",
      details,
      eventUrl: "https://autoki.app/e/abc",
      start,
      end,
      now: new Date("2026-10-22T00:00:00.000Z"),
    });

    // Assert
    assert.match(ics, /DTSTART:20261028T090000Z\r\n/);
    assert.match(ics, /DTEND:20261028T100000Z\r\n/);
    assert.match(ics, /DTSTAMP:20261022T000000Z\r\n/);
    assert.match(ics, /SUMMARY:定例\\, 第1回\r\n/);
    assert.match(ics, /URL:https:\/\/autoki\.app\/e\/abc\r\n/);
    assert.match(ics, /Scheduled with Autoki\./);
    assert.equal(ics.endsWith("\r\n"), true);
    assert.equal(calendarDetails("", "ko"), "Autoki에서 정한 일정입니다.");
    assert.equal(
      calendarDetails("https://autoki.app/e/abc", "ko"),
      "Autoki에서 정한 일정입니다.\nhttps://autoki.app/e/abc",
    );
    assert.equal(
      friendlyTimeZoneLabel("Not/AZone", new Date("2026-10-28T00:00:00.000Z"), "en"),
      "Not/AZone",
    );
  });

  it("stamps the file with the current instant when now is omitted", () => {
    // Arrange
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-22T00:00:00.000Z"));
    const { start, end } = slotIntervalUtc("2026-10-28T18:00", "Asia/Tokyo", 60);

    try {
      // Act
      const ics = buildIcsEvent({
        uid: "abc@autoki.app",
        title: "定例",
        details: "",
        eventUrl: "",
        start,
        end,
      });

      // Assert
      assert.match(ics, /DTSTAMP:20261022T000000Z\r\n/);
    } finally {
      vi.useRealTimers();
    }
  });

  it("folds a long Japanese title without dropping characters", () => {
    // Arrange
    const { start, end } = slotIntervalUtc("2026-10-28T18:00", "Asia/Tokyo", 60);
    const title = "懇親会".repeat(20);

    // Act
    const ics = buildIcsEvent({
      uid: "abc@autoki.app",
      title,
      details: "https://autoki.app/e/abc",
      eventUrl: "https://autoki.app/e/abc",
      start,
      end,
      now: new Date("2026-10-22T00:00:00.000Z"),
    });

    // Assert — every physical line stays within 75 octets, and unfolding restores the title
    const encoder = new TextEncoder();
    for (const line of ics.split("\r\n")) {
      if (!line) continue;
      assert.equal(encoder.encode(line).length <= 75, true, line);
    }
    const unfolded = ics.replace(/\r\n /g, "");
    assert.match(unfolded, new RegExp(`SUMMARY:${title}`));
  });
});

describe("formatSlotRange", () => {
  it("shows a late Tokyo slot in the locale's calendar style", () => {
    // Arrange / Act
    const tokyo = formatSlotRange("2026-10-28T23:30", "Asia/Tokyo", "Asia/Tokyo", 60, "ja");
    const newYork = formatSlotRange(
      "2026-10-28T23:30",
      "Asia/Tokyo",
      "America/New_York",
      60,
      "en",
    );

    // Assert — 23:30 JST is 10:30 EDT the same calendar day
    assert.equal(tokyo, "10月28日(水) 23:30–10月29日(木) 0:30 (日本標準時)");
    assert.equal(newYork, "Wed, Oct 28, 10:30–11:30 AM (Eastern Time)");
  });

  it("labels an Indianapolis morning in English with one AM", () => {
    // Arrange / Act — 10:00 EDT is 14:00 UTC
    const label = formatSlotRange(
      "2026-10-27T10:00",
      "America/Indianapolis",
      "America/Indianapolis",
      60,
      "en",
    );

    // Assert
    assert.equal(label, "Tue, Oct 27, 10:00–11:00 AM (Eastern Time)");
    assert.equal(
      formatSlotRange("2026-10-28T18:00", "Asia/Tokyo", "Asia/Tokyo", 60, "ja"),
      "10月28日(水) 18:00–19:00 (日本標準時)",
    );
    assert.equal(
      formatSlotRange("2026-10-28T11:00", "Asia/Tokyo", "Asia/Tokyo", 120, "en"),
      "Wed, Oct 28, 11:00 AM–1:00 PM (Japan Standard Time)",
    );
    assert.equal(
      formatSlotRange("2026-10-28T23:30", "Asia/Tokyo", "Asia/Tokyo", 60, "en"),
      "Wed, Oct 28, 11:30 PM–Thu, Oct 29, 12:30 AM (Japan Standard Time)",
    );
  });
});

describe("ics download query", () => {
  it("accepts the computed UTC end and rejects a longer one", () => {
    // Arrange
    const { start, end } = slotIntervalUtc("2026-10-28T18:00", "Asia/Tokyo", 60);

    // Act / Assert
    assert.equal(endQueryMatches(end, end.toISOString()), true);
    assert.equal(endQueryMatches(end, null), true);
    assert.equal(endQueryMatches(end, "2026-10-28T12:00:00.000Z"), false);
    assert.equal(endQueryMatches(end, "not-a-date"), false);
    assert.equal(
      icsDownloadPath("abc", start, end, "en"),
      "/api/events/abc/ics?start=2026-10-28T09%3A00%3A00.000Z&end=2026-10-28T10%3A00%3A00.000Z&locale=en",
    );
  });

  it("matches a UTC start to the organizer slot and still accepts a legacy slot key", () => {
    // Arrange
    const keys = ["2026-10-28T18:00", "2026-10-28T19:00"];
    const { start } = slotIntervalUtc("2026-10-28T18:00", "Asia/Tokyo", 60);

    // Act / Assert
    assert.equal(
      resolveIcsSlotKey(keys, "Asia/Tokyo", 60, start.toISOString()),
      "2026-10-28T18:00",
    );
    assert.equal(resolveIcsSlotKey(keys, "Asia/Tokyo", 60, "2026-10-28T18:00"), "2026-10-28T18:00");
    assert.equal(resolveIcsSlotKey(keys, "Asia/Tokyo", 60, "2026-10-28T12:00:00.000Z"), null);
  });
});

describe("absoluteEventUrl", () => {
  it("uses the browser origin and falls back to autoki.app before hydration", () => {
    // Arrange / Act / Assert
    assert.equal(absoluteEventUrl("https://autoki.app", "/e/abc"), "https://autoki.app/e/abc");
    assert.equal(absoluteEventUrl("", "/en/e/abc"), "https://autoki.app/en/e/abc");
    assert.equal(absoluteEventUrl("https://autoki.app/", "e/abc"), "https://autoki.app/e/abc");
  });
});

describe("slot edges", () => {
  it("uses 60 minutes when the duration is empty and rejects a day that is not real", () => {
    // Act
    const zero = slotIntervalUtc("2026-10-28T18:00", "Asia/Tokyo", 0);
    const google = new URL(
      googleCalendarUrl({
        title: "定例",
        details: "",
        start: zero.start,
        end: zero.end,
        timeZone: "Not/AZone",
      }),
    );

    // Assert
    assert.equal(zero.start.toISOString(), "2026-10-28T09:00:00.000Z");
    assert.equal(zero.end.toISOString(), "2026-10-28T10:00:00.000Z");
    assert.throws(() => slotIntervalUtc("2026-02-31T18:00", "Asia/Tokyo", 60), /invalid_slot/);
    assert.throws(() => slotIntervalUtc("2026-10-28T18:00", "", 60), /invalid_timezone/);
    assert.equal(google.searchParams.get("ctz"), "UTC");
  });

  it("labels a Korean same-day and overnight range and skips a slot key that cannot be placed", () => {
    // Act
    const sameDay = formatSlotRange("2026-10-28T18:00", "Asia/Tokyo", "Asia/Tokyo", 60, "ko");
    const overnight = formatSlotRange("2026-10-28T23:30", "Asia/Tokyo", "Asia/Tokyo", 60, "ko");
    const fallback = formatSlotRange("2026-10-28T23:30", "Asia/Tokyo", "Not/AZone", 60, "ja");
    const matched = resolveIcsSlotKey(
      ["not-a-slot", "2026-10-28T18:00"],
      "Asia/Tokyo",
      60,
      "2026-10-28T09:00:00.000Z",
    );

    // Assert
    assert.equal(sameDay, "10월 28일 (수) 18:00–19:00 (일본 표준시)");
    assert.equal(overnight, "10월 28일 (수) 23:30–10월 29일 (목) 00:30 (일본 표준시)");
    assert.equal(fallback, "10月28日(水) 23:30–10月29日(木) 0:30 (日本標準時)");
    assert.equal(matched, "2026-10-28T18:00");
    assert.equal(resolveIcsSlotKey(["2026-10-28T18:00"], "Asia/Tokyo", 60, "not-a-date"), null);
  });

  it("stores the event id on a calendar click and omits it for the demo", () => {
    // Act / Assert
    assert.deepEqual(calendarAddMetadata({ kind: "google", eventId: "abc", slotKey: "2026-10-28T18:00" }), {
      type: "google",
      slotKey: "2026-10-28T18:00",
      eventId: "abc",
    });
    assert.deepEqual(calendarAddMetadata({ kind: "ics", slotKey: "2026-10-28T18:00" }), {
      type: "ics",
      slotKey: "2026-10-28T18:00",
    });
  });

  it("downloads an ics file through a temporary anchor", () => {
    // Arrange
    const clicks: string[] = [];
    const previousDocument = globalThis.document;
    const hadDocument = Object.prototype.hasOwnProperty.call(globalThis, "document");
    const createObjectURL = URL.createObjectURL;
    const revokeObjectURL = URL.revokeObjectURL;
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: {
        createElement() {
          return {
            href: "",
            download: "",
            click() {
              clicks.push(this.download);
            },
          };
        },
      },
    });
    URL.createObjectURL = () => "blob:autoki";
    URL.revokeObjectURL = () => undefined;

    try {
      // Act
      downloadIcsFile("autoki.ics", "BEGIN:VCALENDAR");

      // Assert
      assert.deepEqual(clicks, ["autoki.ics"]);
    } finally {
      if (hadDocument) {
        Object.defineProperty(globalThis, "document", { configurable: true, value: previousDocument });
      } else {
        delete (globalThis as { document?: unknown }).document;
      }
      URL.createObjectURL = createObjectURL;
      URL.revokeObjectURL = revokeObjectURL;
    }
  });
});
