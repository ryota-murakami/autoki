import assert from "node:assert/strict";
import { describe, it } from "vitest";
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
      for (const locale of ["ja", "en", "ko"] as const) {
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
    const lettuce = alternativeCopy("lettucemeet", "en");
    const whenisgood = alternativeCopy("whenisgood", "en");
    const densuke = alternativeCopy("densuke", "ja");
    const tonton = alternativeCopy("tonton", "ja");
    const lineSchedule = alternativeCopy("line-schedule", "ja");
    const timetree = alternativeCopy("timetree", "ja");
    const googleForms = alternativeCopy("google-forms", "ja");

    // Act
    const doodleText = JSON.stringify(doodle);
    const whenHow = when2meet?.rows.find((row) => row.feature === "How people answer")?.other.text ?? "";
    const whenText = JSON.stringify(when2meet);
    const chouseiText = JSON.stringify(chouseisan);
    const ralllyText = JSON.stringify(rallly);
    const crabText = JSON.stringify(crab);
    const lettuceText = JSON.stringify(lettuce);
    const whenisgoodText = JSON.stringify(whenisgood);
    const densukeText = JSON.stringify(densuke);
    const tontonText = JSON.stringify(tonton);
    const lineText = JSON.stringify(lineSchedule);
    const timetreeText = JSON.stringify(timetree);
    const googleFormsText = JSON.stringify(googleForms);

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
    assert.match(lettuceText, /Facts as of December 2026/);
    assert.match(lettuceText, /100% free/);
    assert.match(lettuceText, /https:\/\/lettucemeet\.com\/how-it-works/);
    assert.match(lettuceText, /Google Calendar/);
    assert.match(lettuceText, /Sign up/);
    assert.match(lettuceText, /leave individual days out/);
    const lettuceClaims = [
      lettuce?.lead,
      lettuce?.description,
      ...(lettuce?.rows.map((row) => row.other.text) ?? []),
      ...(lettuce?.pickOther ?? []),
      ...(lettuce?.faqs.map((faq) => `${faq.question} ${faq.answer}`) ?? []),
    ].join("\n");
    // Autoki’s own cell says “not a drag-to-paint grid”. LettuceMeet’s sentences must not.
    assert.equal(lettuceClaims.toLowerCase().includes("drag"), false);
    assert.equal(lettuceText.includes("deleted"), false);
    assert.equal(lettuceText.includes("manage your events"), false);
    assert.match(whenisgoodText, /Facts as of December 2026/);
    assert.match(whenisgoodText, /https:\/\/whenisgood\.net\/FAQ/);
    assert.match(whenisgoodText, /15min/);
    assert.match(whenisgoodText, /results code/);
    assert.match(whenisgoodText, /no adverts/);
    assert.match(whenisgoodText, /Use Timezones/);
    assert.match(whenisgoodText, /update link/);
    assert.match(whenisgoodText, /temporarily exclude/);
    const whenisgoodClaims = [
      whenisgood?.lead,
      whenisgood?.description,
      ...(whenisgood?.rows.map((row) => row.other.text) ?? []),
      ...(whenisgood?.pickOther ?? []),
      ...(whenisgood?.faqs.map((faq) => `${faq.question} ${faq.answer}`) ?? []),
    ].join("\n");
    // Autoki’s own cell says “not a drag-to-paint grid”. WhenIsGood’s sentences must not.
    assert.equal(whenisgoodClaims.toLowerCase().includes("drag"), false);
    assert.equal(alternativeCopy("whenisgood", "ja"), null);
    assert.match(densukeText, /有料プラン/);
    assert.match(tontonText, /再開せず終了/);
    assert.match(tontonText, /セキュリティ対策が困難/);
    assert.match(tontonText, /Nextonton/);
    assert.match(tontonText, /https:\/\/nextonton\.inotai\.net\//);
    assert.match(tontonText, /第三者が独立して運営/);
    assert.match(tontonText, /運営・管理には関与していない/);
    assert.match(tontonText, /2026年12月/);
    assert.match(tontonText, /30分/);
    assert.match(tontonText, /120分/);
    assert.equal(tontonText.includes("2025年"), false);
    assert.equal(tontonText.includes("★"), false);
    assert.match(lineText, /LINE内で友だちと日程を調整/);
    assert.match(lineText, /iPad・PC版LINE/);
    assert.match(lineText, /サブ端末/);
    assert.match(lineText, /日程（日付）/);
    assert.match(lineText, /1カ月間更新がない/);
    assert.match(lineText, /招待された人なら誰でも/);
    assert.match(lineText, /削除できるのは、自分が作成したイベントだけ/);
    assert.match(lineText, /help\.line\.me/);
    assert.match(lineText, /2026年12月/);
    assert.match(lineText, /LINEのトークに貼って/);
    assert.equal(lineText.includes("30件"), false);
    assert.equal(lineText.includes("最大30"), false);
    assert.equal(alternativeCopy("rallly", "ja"), null);
    assert.equal(alternativeCopy("chouseisan", "en"), null);
    assert.equal(alternativeCopy("lettucemeet", "ja"), null);
    assert.match(timetreeText, /共有カレンダー/);
    assert.match(timetreeText, /空き日程共有機能/);
    assert.match(timetreeText, /月額300円/);
    assert.match(timetreeText, /年額3,000円/);
    assert.match(timetreeText, /90日間/);
    assert.match(timetreeText, /500名/);
    assert.match(timetreeText, /インポート/);
    assert.match(timetreeText, /2026年12月/);
    assert.match(timetreeText, /timetreeapp\.com/);
    assert.match(timetreeText, /support\.timetreeapp\.com/);
    assert.equal(alternativeCopy("tonton", "en"), null);
    assert.equal(alternativeCopy("line-schedule", "en"), null);
    assert.equal(alternativeCopy("timetree", "en"), null);
    assert.match(googleFormsText, /チェックボックス/);
    assert.match(googleFormsText, /スプレッドシート/);
    assert.match(googleFormsText, /申し込み/);
    assert.match(googleFormsText, /アンケート/);
    assert.match(googleFormsText, /回答を 1 回に制限する/);
    assert.match(googleFormsText, /Google アカウントにログイン/);
    assert.match(googleFormsText, /2026年12月/);
    assert.match(googleFormsText, /support\.google\.com\/docs/);
    assert.match(googleFormsText, /google\.com\/forms\/about/);
    assert.match(googleFormsText, /確認した公式ページには、料金は書かれていません/);
    assert.equal(googleFormsText.includes("無料です。Google"), false);
    assert.equal(alternativeCopy("google-forms", "en"), null);
    assert.equal(alternativeCopy("google-forms", "ko"), null);
  });

  it("links meeting guides to the comparison that exists in that language", () => {
    // Arrange / Act
    const ja = comparisonsForOccasion("meeting", "ja").map((item) => item.slug);
    const en = comparisonsForOccasion("meeting", "en").map((item) => item.slug);
    const party = comparisonsForOccasion("bonenkai", "en").map((item) => item.slug);
    const reunion = comparisonsForOccasion("reunion", "ja").map((item) => item.slug);
    const korean = comparisonsForOccasion("bonenkai", "ko");
    const club = comparisonsForOccasion("club", "ko").map((item) => item.slug);
    const indexes = (["ja", "en", "ko"] as Locale[]).map((locale) => alternativeIndexCopy(locale));

    // Assert
    assert.deepEqual(ja, ["chouseisan", "densuke", "doodle", "when2meet"]);
    assert.deepEqual(en, ["doodle", "when2meet", "rallly", "crab-fit", "lettucemeet", "whenisgood"]);
    assert.deepEqual(party, ["doodle"]);
    assert.deepEqual(reunion, ["chouseisan"]);
    assert.deepEqual(korean, []);
    assert.deepEqual(club, ["when2meet"]);
    assert.equal(alternativeCopy("when2meet", "ko")?.h1, "When2meet(웬투밋)과 Autoki");
    assert.equal(alternativeCopy("doodle", "ko"), null);
    assert.match(JSON.stringify(alternativeCopy("when2meet", "ko")), /Asia\/Seoul/);
    assert.match(JSON.stringify(alternativeCopy("when2meet", "ko")), /2026년 12월/);
    assert.equal(indexes[2]?.rows.some((row) => row.id === "when2meet"), true);
    assert.equal(indexes[2]?.rows.some((row) => row.id === "doodle"), false);
    assert.match(indexes[2]?.htmlTitle ?? "", /웬투밋/);
    assert.equal(indexes[0]?.rows.some((row) => row.id === "chouseisan"), true);
    assert.equal(indexes[0]?.rows.some((row) => row.id === "tonton"), true);
    assert.equal(indexes[0]?.rows.some((row) => row.id === "line-schedule"), true);
    assert.equal(indexes[0]?.rows.some((row) => row.id === "timetree"), true);
    assert.equal(indexes[0]?.rows.some((row) => row.id === "google-forms"), true);
    assert.match(indexes[0]?.htmlTitle ?? "", /トントン/);
    assert.match(indexes[0]?.htmlTitle ?? "", /LINEスケジュール/);
    assert.match(indexes[0]?.htmlTitle ?? "", /TimeTree/);
    assert.match(indexes[0]?.htmlTitle ?? "", /Google フォーム/);
    assert.match(indexes[0]?.description ?? "", /トントン/);
    assert.match(indexes[0]?.description ?? "", /LINEスケジュール/);
    assert.match(indexes[0]?.description ?? "", /TimeTree/);
    assert.match(indexes[0]?.description ?? "", /Google フォーム/);
    assert.match(indexes[0]?.description ?? "", /2026年12月/);
    assert.equal(indexes[1]?.rows.some((row) => row.id === "rallly"), true);
    assert.equal(indexes[1]?.rows.some((row) => row.id === "lettucemeet"), true);
    assert.equal(indexes[1]?.rows.some((row) => row.id === "whenisgood"), true);
    assert.equal(indexes[0]?.rows.some((row) => row.id === "lettucemeet"), false);
    assert.equal(indexes[0]?.rows.some((row) => row.id === "whenisgood"), false);
    assert.match(indexes[0]?.faqs[0]?.answer ?? "", /WhenIsGood/);
    assert.match(indexes[1]?.htmlTitle ?? "", /LettuceMeet/);
    assert.match(indexes[1]?.htmlTitle ?? "", /WhenIsGood/);
    assert.match(indexes[1]?.description ?? "", /December 2026/);
    assert.match(indexes[1]?.description ?? "", /WhenIsGood/);
    assert.equal(indexes[1]?.rows.some((row) => row.id === "chouseisan"), false);
    assert.equal(indexes[1]?.rows.some((row) => row.id === "tonton"), false);
    assert.equal(indexes[1]?.rows.some((row) => row.id === "line-schedule"), false);
    assert.equal(indexes[1]?.rows.some((row) => row.id === "timetree"), false);
    assert.equal(indexes[1]?.rows.some((row) => row.id === "google-forms"), false);
  });
});
