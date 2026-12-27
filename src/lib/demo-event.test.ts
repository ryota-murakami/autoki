import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { parseCreatePrefill } from "@/lib/create-prefill";
import {
  buildDemoFixture,
  demoCreateHref,
  demoPreviewNow,
  demoResults,
  landingDemoPreview,
  previewClock,
} from "@/lib/demo-event";

const NOON = new Date("2026-10-20T12:00:00Z");

describe("buildDemoFixture", () => {
  it("shows a 忘年会 with three guests already answered and no saved event", () => {
    // Arrange
    const locale = "ja" as const;

    // Act
    const fixture = buildDemoFixture(locale, NOON);

    // Assert
    assert.equal(fixture.title, "忘年会");
    assert.equal(fixture.templateId, "bonenkai");
    assert.equal(fixture.organizerTimezone, "Asia/Tokyo");
    assert.deepEqual(
      fixture.slotKeys,
      [
        "2026-12-04T19:00",
        "2026-12-04T20:00",
        "2026-12-04T21:00",
        "2026-12-11T19:00",
        "2026-12-11T20:00",
        "2026-12-11T21:00",
        "2026-12-18T19:00",
        "2026-12-18T20:00",
        "2026-12-18T21:00",
      ],
    );
    assert.deepEqual(
      fixture.participants.map((person) => person.displayName),
      ["佐藤", "鈴木", "高橋"],
    );
    assert.equal(fixture.participants[0]?.answers["2026-12-04T20:00"], "yes");
    assert.equal(fixture.participants[1]?.answers["2026-12-04T20:00"], "yes");
    assert.equal(fixture.participants[2]?.answers["2026-12-04T20:00"], "yes");
  });

  it("shows a team dinner in the evening for the English demo", () => {
    // Arrange
    const locale = "en" as const;

    // Act
    const fixture = buildDemoFixture(locale, NOON);

    // Assert
    assert.equal(fixture.title, "Team dinner");
    assert.equal(fixture.organizerTimezone, "America/New_York");
    assert.equal(fixture.slotKeys[0], "2026-12-04T18:00");
    assert.equal(fixture.slotKeys[1], "2026-12-04T19:00");
    assert.deepEqual(
      fixture.participants.map((person) => person.displayName),
      ["Alex", "Jordan", "Sam"],
    );
  });
});

describe("demoResults", () => {
  it("puts the visitor on Best times together with the sample guests", () => {
    // Arrange
    const fixture = buildDemoFixture("ja", NOON);
    const visitor = {
      displayName: "田中",
      answers: { "2026-12-04T20:00": "yes" as const },
    };

    // Act
    const results = demoResults(fixture, visitor);
    const best = results.bestSlots[0];

    // Assert
    assert.equal(results.responses.length, 4);
    assert.equal(results.responses[3]?.displayName, "田中");
    assert.equal(best?.slotKey, "2026-12-04T20:00");
    assert.equal(best?.yesCount, 4);
    assert.equal(best?.everyoneCanAttend, true);
    assert.deepEqual(best?.yesNames, ["佐藤", "鈴木", "高橋", "田中"]);
  });
});

describe("previewClock", () => {
  it("prints a morning hour as a.m. and an evening hour as p.m.", () => {
    // Arrange / Act / Assert
    assert.equal(previewClock(9 * 60, "en"), "9:00 a.m.");
    assert.equal(previewClock(0, "en"), "12:00 a.m.");
    assert.equal(previewClock(12 * 60, "en"), "12:00 p.m.");
    assert.equal(previewClock(19 * 60, "en"), "7:00 p.m.");
    assert.equal(previewClock(20 * 60, "ja"), "20:00");
    assert.equal(previewClock(20 * 60, "ko"), "20:00");
  });
});

describe("demoPreviewNow", () => {
  it("keeps the wall clock unless the visual suite froze the date", () => {
    // Arrange
    const previous = process.env.E2E_FREEZE_TIME;
    const wall = new Date("2026-12-20T03:00:00.000Z");

    try {
      // Act / Assert — production and functional E2E keep the live clock
      delete process.env.E2E_FREEZE_TIME;
      assert.equal(demoPreviewNow(wall).toISOString(), "2026-12-20T03:00:00.000Z");
      assert.equal(Number.isNaN(demoPreviewNow().getTime()), false);

      // Act / Assert — the visual build pins the home figure to 2026-11-15
      process.env.E2E_FREEZE_TIME = "1";
      assert.equal(demoPreviewNow(wall).toISOString(), "2026-11-15T00:00:00.000Z");
      assert.deepEqual(landingDemoPreview("ja", demoPreviewNow(wall)), {
        title: "忘年会",
        when: "12/4–12/18 · 19:00–22:00",
        overlap: "3名が 12/4 20:00 に参加可能",
      });
    } finally {
      if (previous === undefined) delete process.env.E2E_FREEZE_TIME;
      else process.env.E2E_FREEZE_TIME = previous;
    }
  });
});

describe("landingDemoPreview", () => {
  it("uses the same 12/25 evenings as the December demo", () => {
    // Arrange
    const now = new Date("2026-12-20T03:00:00.000Z");

    // Act
    const ja = landingDemoPreview("ja", now);
    const en = landingDemoPreview("en", now);
    const ko = landingDemoPreview("ko", now);

    // Assert — the home figure used to keep September dates
    assert.deepEqual(ja, {
      title: "忘年会",
      when: "12/25–1/8 · 19:00–22:00",
      overlap: "3名が 12/25 20:00 に参加可能",
    });
    assert.deepEqual(en, {
      title: "Team dinner",
      when: "12/25–1/8 · 18:00–21:00",
      overlap: "3 people can make 12/25 at 7:00 p.m.",
    });
    assert.deepEqual(ko, {
      title: "송년회",
      when: "12/25–1/8 · 19:00–22:00",
      overlap: "3명이 12/25 20:00에 됩니다",
    });
  });
});

describe("demoCreateHref", () => {
  it("opens the create form with the 忘年会 template still filled in", () => {
    // Arrange
    const jaHref = demoCreateHref("ja", NOON);
    const enHref = demoCreateHref("en", NOON);

    // Act
    const ja = parseCreatePrefill(jaHref.split("?")[1] ?? "");
    const en = parseCreatePrefill(enHref.split("?")[1] ?? "");

    // Assert
    assert.equal(jaHref, "/create?template=bonenkai");
    assert.equal(ja.template, "bonenkai");
    assert.equal(ja.title, null);
    assert.equal(enHref, "/en/create?template=bonenkai&title=Team%20dinner");
    assert.equal(en.template, "bonenkai");
    assert.equal(en.title, "Team dinner");
    assert.equal(
      demoCreateHref("ko", NOON),
      "/ko/create?template=bonenkai&title=%EC%86%A1%EB%85%84%ED%9A%8C",
    );
  });

  it("names the late-December demo 新年会 and keeps the January evenings", () => {
    // Arrange — 2026-12-27 noon Tokyo
    const now = new Date("2026-12-27T03:00:00.000Z");

    // Act
    const ja = buildDemoFixture("ja", now);
    const ko = buildDemoFixture("ko", now);
    const en = buildDemoFixture("en", now);

    // Assert — the year-end template has already moved to January Fridays
    assert.equal(ja.title, "新年会");
    assert.equal(ko.title, "신년회");
    assert.equal(en.title, "New Year party");
    assert.equal(ja.slotKeys[0]?.startsWith("2027-01-"), true);
    assert.equal(demoCreateHref("ja", now), "/create?template=bonenkai&title=%E6%96%B0%E5%B9%B4%E4%BC%9A");
  });
});
