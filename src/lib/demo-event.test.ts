import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseCreatePrefill } from "@/lib/create-prefill";
import { buildDemoFixture, demoCreateHref, demoResults } from "@/lib/demo-event";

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

describe("demoCreateHref", () => {
  it("opens the create form with the 忘年会 template still filled in", () => {
    // Arrange
    const jaHref = demoCreateHref("ja");
    const enHref = demoCreateHref("en");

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
    assert.equal(demoCreateHref("ko"), "/ko/create?template=bonenkai&title=%EC%86%A1%EB%85%84%ED%9A%8C");
  });
});
