import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { alternativeCopy, alternativeIndexCopy } from "@/lib/alternatives/copy";
import { ALTERNATIVES, comparisonsForOccasion } from "@/lib/alternatives/meta";
import type { Locale } from "@/lib/i18n/messages";

function collectStrings(value: unknown, out: string[]): void {
  if (typeof value === "string") {
    out.push(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, out);
    return;
  }
  if (value && typeof value === "object") {
    for (const item of Object.values(value)) collectStrings(item, out);
  }
}

describe("comparison pages", () => {
  it("keeps every article sourced, dated October 2026, and free of unverified digs", () => {
    // Arrange
    const banned = ["未検証", "最悪", "ひどい", "worst", "annoying", "bloated", "spammy"];

    // Act / Assert
    for (const item of ALTERNATIVES) {
      for (const locale of ["ja", "en"] as const) {
        const copy = alternativeCopy(item.id, locale);
        if (!item[locale]) {
          assert.equal(copy, null);
          continue;
        }
        assert.ok(copy);
        assert.equal(copy.faqs.length >= 3, true, item.id);
        assert.equal(copy.sources.length >= 1, true, item.id);
        assert.equal(copy.asOf.includes("2026"), true, item.id);
        assert.equal(copy.rows.length, 6, item.id);
        for (const source of copy.sources) {
          assert.equal(source.href.startsWith("https://"), true, source.href);
        }
        const strings: string[] = [];
        collectStrings(copy, strings);
        const joined = strings.join("\n");
        for (const word of banned) {
          assert.equal(joined.includes(word), false, `${item.id} ${locale} ${word}`);
        }
        // あうとき does not email a calendar invite. Saying so would be a new feature.
        assert.equal(joined.includes("メールで招待します"), false);
        assert.equal(joined.includes("we email a calendar invite"), false);
      }
    }
  });

  it("states only checked Doodle limits and does not invent a When2meet drag grid", () => {
    // Arrange
    const doodle = alternativeCopy("doodle", "en");
    const when2meet = alternativeCopy("when2meet", "en");
    const chouseisan = alternativeCopy("chouseisan", "ja");
    const rallly = alternativeCopy("rallly", "en");
    const crab = alternativeCopy("crab-fit", "en");
    const densuke = alternativeCopy("densuke", "ja");

    // Act
    const doodleText = JSON.stringify(doodle);
    const whenHow = when2meet?.rows.find((row) => row.feature === "How people answer")?.other.text ?? "";
    const whenText = JSON.stringify(when2meet);
    const chouseiText = JSON.stringify(chouseisan);
    const ralllyText = JSON.stringify(rallly);
    const crabText = JSON.stringify(crab);
    const densukeText = JSON.stringify(densuke);

    // Assert
    assert.match(doodleText, /20/);
    assert.match(doodleText, /help\.doodle\.com/);
    assert.equal(whenHow.toLowerCase().includes("drag"), false);
    assert.match(whenText, /when2meet\.com/);
    assert.match(chouseiText, /確認/);
    assert.match(chouseiText, /2023年3月/);
    assert.match(chouseiText, /幹事メニュー/);
    assert.equal(chouseiText.includes("作成後に候補日を足せません"), false);
    assert.match(chouseiText, /結果ページから候補日時を足せます/);
    assert.match(ralllyText, /511,372/);
    assert.match(ralllyText, /93,767/);
    assert.match(ralllyText, /calendar invite/);
    assert.match(crabText, /3 months/);
    assert.match(crabText, /229,907/);
    assert.match(densukeText, /有料プラン/);
    assert.equal(alternativeCopy("rallly", "ja"), null);
    assert.equal(alternativeCopy("chouseisan", "en"), null);
  });

  it("links meeting guides to the comparison that exists in that language", () => {
    // Arrange / Act
    const ja = comparisonsForOccasion("meeting", "ja").map((item) => item.slug);
    const en = comparisonsForOccasion("meeting", "en").map((item) => item.slug);
    const party = comparisonsForOccasion("bonenkai", "en").map((item) => item.slug);
    const reunion = comparisonsForOccasion("reunion", "ja").map((item) => item.slug);
    const korean = comparisonsForOccasion("bonenkai", "ko");
    const indexes = (["ja", "en"] as Locale[]).map((locale) => alternativeIndexCopy(locale));

    // Assert
    assert.deepEqual(ja, ["chouseisan", "densuke", "doodle", "when2meet"]);
    assert.deepEqual(en, ["doodle", "when2meet", "rallly", "crab-fit"]);
    assert.deepEqual(party, ["doodle"]);
    assert.deepEqual(reunion, ["chouseisan"]);
    assert.deepEqual(korean, []);
    assert.equal(indexes[0]?.rows.some((row) => row.id === "chouseisan"), true);
    assert.equal(indexes[1]?.rows.some((row) => row.id === "rallly"), true);
    assert.equal(indexes[1]?.rows.some((row) => row.id === "chouseisan"), false);
  });
});
