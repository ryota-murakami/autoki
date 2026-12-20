import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { readCreateTemplate } from "@/lib/create-prefill";
import type { Locale } from "@/lib/i18n/messages";
import { getOccasion } from "@/lib/occasions/meta";
import {
  TEMPLATE_CHIP_LIMIT,
  orderedOccasionIds,
  templateChipHref,
  templateChipMonth,
  templateQuickStart,
} from "@/lib/template-chips";

const NOVEMBER = new Date("2026-11-20T03:00:00.000Z");
const AFTER_THANKSGIVING = new Date("2026-11-29T03:00:00.000Z");
const DECEMBER = new Date("2026-12-15T03:00:00.000Z");
const JANUARY = new Date("2026-01-15T03:00:00.000Z");
const FEBRUARY = new Date("2026-02-10T03:00:00.000Z");
const MARCH = new Date("2026-03-20T03:00:00.000Z");
const APRIL = new Date("2026-04-01T03:00:00.000Z");

function ids(locale: Locale, now: Date, timeZone?: string): string[] {
  return templateQuickStart(locale, now, timeZone).map((chip) => chip.id);
}

describe("seasonal use-case chip order", () => {
  it("puts 忘年会 first in November and December, Tokyo time", () => {
    // Arrange / Act
    const november = templateQuickStart("ja", NOVEMBER);
    const december = templateQuickStart("ja", DECEMBER);

    // Assert
    assert.deepEqual(
      november.map((chip) => chip.id),
      ["bonenkai", "nomikai", "family", "reunion", "meeting", "shinnenkai"],
    );
    assert.deepEqual(
      november.map((chip) => chip.label),
      ["忘年会", "飲み会", "家族・親戚の集まり", "同窓会・クラス会", "打ち合わせ・会議", "新年会"],
    );
    assert.deepEqual(
      december.map((chip) => chip.id),
      ["bonenkai", "nomikai", "family", "reunion", "meeting", "shinnenkai"],
    );
    assert.equal(december[0]?.label, "忘年会");
  });

  it("puts Holiday party first in November and keeps Friendsgiving beside it", () => {
    // Arrange / Act
    const november = templateQuickStart("en", NOVEMBER);
    const december = templateQuickStart("en", DECEMBER);

    // Assert — December has no Friendsgiving chip
    assert.deepEqual(
      november.map((chip) => chip.label),
      [
        "Holiday party",
        "Friendsgiving",
        "Family reunion",
        "Reunion with friends",
        "Team meeting",
        "Trip with friends",
      ],
    );
    assert.deepEqual(
      november.map((chip) => chip.id),
      ["bonenkai", "friendsgiving", "family", "reunion", "meeting", "trip"],
    );
    assert.deepEqual(
      december.map((chip) => chip.id),
      ["bonenkai", "family", "reunion", "meeting", "trip", "club"],
    );
    assert.equal(december.some((chip) => chip.id === "friendsgiving"), false);
    assert.equal(december.some((chip) => chip.id === "shinnenkai"), false);
  });

  it("drops Friendsgiving after Thanksgiving", () => {
    // Arrange / Act
    const chips = templateQuickStart("en", AFTER_THANKSGIVING);

    // Assert — 2026 Thanksgiving was November 26
    assert.equal(chips.some((chip) => chip.id === "friendsgiving"), false);
    assert.equal(chips[0]?.id, "bonenkai");
  });

  it("puts 송년회 first in November and does not offer a Japanese-only occasion", () => {
    // Arrange / Act
    const chips = templateQuickStart("ko", NOVEMBER);

    // Assert
    assert.deepEqual(
      chips.map((chip) => chip.id),
      ["bonenkai", "family", "reunion", "shinnenkai", "club", "trip"],
    );
    assert.equal(chips[0]?.label, "송년회");
    assert.equal(chips.some((chip) => chip.id === "kansogeikai"), false);
    assert.equal(chips.some((chip) => chip.id === "nomikai"), false);
    assert.equal(chips.some((chip) => chip.id === "meeting"), false);
  });

  it("puts 新年会 and 신년회 first in January", () => {
    // Arrange / Act
    const japanese = templateQuickStart("ja", JANUARY);
    const korean = templateQuickStart("ko", JANUARY);
    const english = templateQuickStart("en", JANUARY);

    // Assert — English has no 新年会 page, so the next January occasion leads
    assert.deepEqual(
      japanese.map((chip) => chip.id),
      ["shinnenkai", "family", "reunion", "nomikai", "meeting", "trip"],
    );
    assert.equal(japanese[0]?.label, "新年会");
    assert.deepEqual(
      korean.map((chip) => chip.id),
      ["shinnenkai", "family", "reunion", "trip", "bonenkai", "club"],
    );
    assert.equal(korean[0]?.label, "신년회");
    assert.equal(english[0]?.id, "family");
    assert.equal(english[0]?.label, "Family reunion");
    assert.equal(english.some((chip) => chip.id === "shinnenkai"), false);
    assert.equal(english.some((chip) => chip.id === "kansogeikai"), false);
  });

  it("puts 歓送迎会 first in February and March, only in Japanese", () => {
    // Arrange / Act
    const february = templateQuickStart("ja", FEBRUARY);
    const march = templateQuickStart("ja", MARCH);
    const english = ids("en", FEBRUARY);
    const korean = ids("ko", MARCH);

    // Assert
    assert.deepEqual(february.map((chip) => chip.id), [
      "kansogeikai",
      "meeting",
      "nomikai",
      "reunion",
      "shinnenkai",
      "family",
    ]);
    assert.equal(february[0]?.label, "歓送迎会");
    assert.deepEqual(
      march.map((chip) => chip.id),
      february.map((chip) => chip.id),
    );
    assert.equal(english.includes("kansogeikai"), false);
    assert.equal(english[0], "meeting");
    assert.equal(korean.includes("kansogeikai"), false);
    assert.equal(korean[0], "reunion");
  });

  it("puts travel first in April instead of the farewell party", () => {
    // Arrange / Act
    const chips = templateQuickStart("ja", APRIL);

    // Assert
    assert.equal(chips[0]?.id, "trip");
    assert.equal(chips[0]?.label, "旅行");
    assert.notEqual(chips[0]?.id, "kansogeikai");
  });

  it("flips the lead at Tokyo midnight, not UTC midnight", () => {
    // Arrange — 2026-01-31 15:00 UTC is still January in UTC and already February in Tokyo
    const newYearEve = new Date("2026-12-31T14:59:00.000Z");
    const newYear = new Date("2026-12-31T15:00:00.000Z");
    const januaryEnd = new Date("2026-01-31T14:59:00.000Z");
    const februaryStart = new Date("2026-01-31T15:00:00.000Z");

    // Act / Assert
    assert.equal(templateChipMonth(newYearEve), 12);
    assert.equal(templateChipMonth(newYear), 1);
    assert.equal(templateQuickStart("ja", newYearEve)[0]?.id, "bonenkai");
    assert.equal(templateQuickStart("ja", newYear)[0]?.id, "shinnenkai");
    assert.equal(templateQuickStart("ja", januaryEnd)[0]?.id, "shinnenkai");
    assert.equal(templateQuickStart("ja", februaryStart)[0]?.id, "kansogeikai");
    assert.equal(templateChipMonth(februaryStart, "UTC"), 1);
    assert.equal(templateQuickStart("ja", februaryStart, "UTC")[0]?.id, "shinnenkai");
  });

  it("shows four to six chips, only occasions that exist in that language", () => {
    // Arrange
    const locales = ["ja", "en", "ko"] as const;

    // Act / Assert
    for (let month = 1; month <= 12; month++) {
      const now = new Date(Date.UTC(2026, month - 1, 15, 3, 0, 0));
      for (const locale of locales) {
        const chips = templateQuickStart(locale, now);
        assert.equal(templateChipMonth(now), month);
        assert.ok(chips.length >= 4 && chips.length <= TEMPLATE_CHIP_LIMIT);
        assert.equal(new Set(chips.map((chip) => chip.id)).size, chips.length);
        for (const chip of chips) {
          const side = getOccasion(chip.id)?.[locale];
          assert.ok(side, `${locale} ${month} ${chip.id}`);
          assert.equal(chip.label, side?.label);
        }
      }
    }
  });
});

describe("use-case index order", () => {
  it("keeps Friendsgiving last in December and still lists the page", () => {
    // Arrange / Act
    const december = orderedOccasionIds("en", DECEMBER);
    const november = orderedOccasionIds("en", NOVEMBER);

    // Assert — the page stays; December does not lead with it
    assert.equal(december[0], "bonenkai");
    assert.equal(december.at(-1), "friendsgiving");
    assert.equal(december.includes("friendsgiving"), true);
    assert.equal(november.includes("friendsgiving"), true);
    assert.notEqual(november.at(-1), "friendsgiving");
  });
});

describe("template chip links", () => {
  it("opens the locale create form and keeps internal while dropping a copied event", () => {
    // Arrange / Act / Assert
    assert.equal(templateChipHref("ja", "bonenkai"), "/create?template=bonenkai");
    assert.equal(templateChipHref("en", "bonenkai"), "/en/create?template=bonenkai");
    assert.equal(
      templateChipHref("ko", "shinnenkai", "internal=1"),
      "/ko/create?internal=1&template=shinnenkai",
    );
    assert.equal(
      templateChipHref("ja", "meeting", "?from=HiKaAFLmbW&title=Custom&tz=Asia/Tokyo"),
      "/create?tz=Asia%2FTokyo&template=meeting",
    );
  });
});

describe("create event template id", () => {
  it("keeps a real occasion id and drops a slug or junk", () => {
    // Arrange / Act / Assert
    assert.equal(readCreateTemplate("bonenkai"), "bonenkai");
    assert.equal(readCreateTemplate("  meeting "), "meeting");
    assert.equal(readCreateTemplate("holiday-party"), null);
    assert.equal(readCreateTemplate("songnyeonhoe"), null);
    assert.equal(readCreateTemplate("dosokai"), "reunion");
    assert.equal(readCreateTemplate("not-a-real-plan"), null);
    assert.equal(readCreateTemplate(""), null);
    assert.equal(readCreateTemplate("Bonenkai"), null);
    assert.equal(readCreateTemplate(12), null);
  });
});
