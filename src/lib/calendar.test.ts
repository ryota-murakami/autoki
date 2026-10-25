import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  absoluteEventUrl,
  buildIcsEvent,
  calendarDetails,
  endQueryMatches,
  formatSlotRange,
  googleCalendarUrl,
  icsDownloadPath,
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
  });
});
