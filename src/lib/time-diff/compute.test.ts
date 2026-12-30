import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { parseCreatePrefill } from "@/lib/create-prefill";
import { dayOffsetLabel, indexCopy, pairCopy, TITLE_GAP_WINDOW_MS } from "@/lib/time-diff/copy";
import { scrubTimeDiffGap } from "@/lib/time-diff/snapshot-gap";
import {
  computePairFacts,
  upcomingDiffChanges,
  formatCityWall,
  formatClock,
  formatDuration,
  formatEnDate,
  formatJaDate,
  formatUtcOffset,
  offsetMinutes,
  timeDiffInstant,
  type PairFacts,
} from "@/lib/time-diff/compute";
import { cityById, cityNameJa } from "@/lib/time-diff/cities";
import { PAIRS, getPair, relatedPairs } from "@/lib/time-diff/pairs";

const WINTER = new Date("2026-01-15T03:00:00Z");
const SUMMER = new Date("2026-07-15T03:00:00Z");

describe("city pair catalog", () => {
  it("publishes 30–60 unique slugs centered on Tokyo", () => {
    // Arrange
    const slugs = PAIRS.map((pair) => pair.slug);
    const tokyo = PAIRS.filter((pair) => pair.a.id === "tokyo");

    // Act / Assert
    assert.equal(new Set(slugs).size, slugs.length);
    assert.ok(slugs.length >= 30 && slugs.length <= 60);
    assert.ok(tokyo.length >= 15);
    assert.ok(slugs.includes("tokyo-new-york"));
    assert.ok(slugs.includes("tokyo-singapore"));
    assert.ok(slugs.includes("london-new-york"));
    assert.equal(getPair("tokyo-new-york")?.b.timeZone, "America/New_York");
    assert.equal(getPair("missing"), undefined);
  });

  it("links a pair to other pages that share a city", () => {
    // Arrange
    const pair = getPair("tokyo-new-york");
    assert.ok(pair);

    // Act
    const related = relatedPairs(pair, 6);

    // Assert
    assert.equal(related.length, 6);
    assert.ok(related.every((item) => item.slug !== "tokyo-new-york"));
    assert.ok(
      related.every(
        (item) =>
          item.a.id === "tokyo" ||
          item.b.id === "tokyo" ||
          item.a.id === "new-york" ||
          item.b.id === "new-york",
      ),
    );
  });
});

describe("DST-aware time difference", () => {
  it("keeps Tokyo 14 hours ahead of New York in January and 13 hours in July", () => {
    // Arrange
    const pair = getPair("tokyo-new-york");
    assert.ok(pair);

    // Act
    const winter = computePairFacts(pair, WINTER);
    const summer = computePairFacts(pair, SUMMER);

    // Assert — NY is behind Tokyo, so the B−A difference is negative
    assert.equal(winter.offsetA, 540);
    assert.equal(winter.offsetB, -300);
    assert.equal(winter.diffMinutes, -840);
    assert.equal(summer.offsetB, -240);
    assert.equal(summer.diffMinutes, -780);
    assert.equal(winter.aObservesDst, false);
    assert.equal(winter.bObservesDst, true);
    assert.equal(winter.core.length, 0);
    assert.ok(winter.practical.length > 0);
  });

  it("names the March New York clock change that shrinks the Tokyo gap from 14 hours to 13", () => {
    // Arrange
    const pair = getPair("tokyo-new-york");
    assert.ok(pair);

    // Act
    const winter = computePairFacts(pair, WINTER);
    const first = winter.changes[0];

    // Assert — 2026-03-08 07:00 UTC is 02:00 EST springing forward
    assert.ok(first);
    assert.equal(first.city, "b");
    assert.equal(first.at.toISOString(), "2026-03-08T07:00:00.000Z");
    assert.equal(first.previousDiffMinutes, -840);
    assert.equal(first.nextDiffMinutes, -780);
    assert.equal(first.previousOffsetMinutes, -300);
    assert.equal(first.nextOffsetMinutes, -240);
  });

  it("shows Seoul level with Tokyo all year and Singapore one hour behind with an 8-hour workday overlap", () => {
    // Arrange
    const seoul = getPair("tokyo-seoul");
    const singapore = getPair("tokyo-singapore");
    assert.ok(seoul && singapore);

    // Act
    const seoulFacts = computePairFacts(seoul, WINTER);
    const singaporeFacts = computePairFacts(singapore, SUMMER);

    // Assert
    assert.equal(seoulFacts.diffMinutes, 0);
    assert.equal(seoulFacts.changes.length, 0);
    assert.equal(seoulFacts.core.length, 1);
    assert.equal(seoulFacts.core[0]?.aStartMinutes, 9 * 60);
    assert.equal(seoulFacts.core[0]?.aEndMinutes, 18 * 60);
    assert.equal(offsetMinutes("Asia/Kolkata", WINTER), 330);
    assert.equal(singaporeFacts.diffMinutes, -60);
    assert.equal(singaporeFacts.changes.length, 0);
    assert.equal(singaporeFacts.core[0]?.aStartMinutes, 10 * 60);
    assert.equal(singaporeFacts.core[0]?.aEndMinutes, 18 * 60);
    assert.equal(singaporeFacts.core[0]?.bStartMinutes, 9 * 60);
    assert.equal(singaporeFacts.core[0]?.bEndMinutes, 17 * 60);
  });

  it("puts Bangalore 3 hours 30 minutes behind Tokyo", () => {
    // Arrange
    const pair = getPair("tokyo-bangalore");
    assert.ok(pair);

    // Act
    const facts = computePairFacts(pair, WINTER);

    // Assert
    assert.equal(facts.diffMinutes, -210);
    assert.equal(formatDuration(210, "ja"), "3時間30分");
    assert.equal(formatUtcOffset(330), "UTC+5:30");
    assert.equal(formatUtcOffset(-300), "UTC−5");
  });

  it("widens Tokyo–Sydney in January (2 hours) and narrows it in July (1 hour)", () => {
    // Arrange
    const pair = getPair("tokyo-sydney");
    assert.ok(pair);

    // Act
    const winter = computePairFacts(pair, WINTER);
    const summer = computePairFacts(pair, SUMMER);

    // Assert — Sydney is ahead of Tokyo
    assert.equal(winter.diffMinutes, 120);
    assert.equal(summer.diffMinutes, 60);
    assert.equal(winter.bObservesDst, true);
  });
});

describe("pair page copy", () => {
  it("writes a different Japanese explanation for New York than for Singapore", () => {
    // Arrange
    const newYork = getPair("tokyo-new-york");
    const singapore = getPair("tokyo-singapore");
    assert.ok(newYork && singapore);

    // Act
    const ny = pairCopy(computePairFacts(newYork, WINTER), "ja");
    const sg = pairCopy(computePairFacts(singapore, WINTER), "ja");

    // Assert
    assert.match(ny.h1, /日本（東京）とアメリカ（ニューヨーク）の時差/);
    assert.match(ny.answer, /14時間/);
    assert.match(ny.answer, /アメリカ（ニューヨーク）/);
    assert.match(ny.lead, /金融/);
    assert.match(ny.dstBody, /2026年3月8日/);
    assert.match(ny.meetingBody, /同時に開いていません/);
    assert.match(ny.meetingBody, /東京 07:00–12:00/);
    assert.match(ny.meetingBody, /前日 17:00–22:00/);
    assert.equal(ny.faqs.length, 6);
    assert.equal(ny.faqs[5]?.question, "ニューヨーク（NY）は今何時？");
    assert.match(ny.faqs[5]?.answer ?? "", /東京の時刻から14時間引きます/);
    assert.equal(/\d{1,2}:\d{2}/.test(ny.faqs[5]?.answer ?? ""), false);
    assert.match(ny.description, /ニューヨーク（NY）の現在時刻/);
    assert.equal(ny.localNowTitle, "ニューヨーク（NY）と東京の現在時刻");
    assert.match(sg.answer, /シンガポールの時差は今1時間/);
    assert.equal(sg.htmlTitle.includes("シンガポール（シンガポール）"), false);
    assert.match(sg.lead, /東南アジア/);
    assert.equal(ny.lead === sg.lead, false);
    assert.equal(ny.faqs[0]?.answer === sg.faqs[0]?.answer, false);
    assert.match(ny.description, /Tokyo to New York time difference/);
  });

  it("writes an English title for Tokyo–New York and a meeting line for London–Singapore", () => {
    // Arrange
    const newYork = getPair("tokyo-new-york");
    const londonSingapore = getPair("london-singapore");
    assert.ok(newYork && londonSingapore);

    // Act
    const ny = pairCopy(computePairFacts(newYork, WINTER), "en");
    const meeting = pairCopy(computePairFacts(londonSingapore, WINTER), "en");

    // Assert
    assert.equal(ny.htmlTitle, "Tokyo to New York time difference: 14h behind | Japan vs US time");
    assert.match(ny.description, /Tokyo to New York time difference/);
    assert.match(ny.h1, /Tokyo \(Japan\) to New York \(US\) time difference/);
    assert.match(ny.answer, /the US \(New York\)/);
    assert.match(meeting.description, /best time for a meeting between London and Singapore/);
    assert.match(
      meeting.faqs.map((faq) => faq.question).join(" "),
      /best time for a meeting between London and Singapore/,
    );
  });

  it("keeps San Francisco distinct from Los Angeles even on the same Pacific clock", () => {
    // Arrange
    const la = getPair("tokyo-los-angeles");
    const sf = getPair("tokyo-san-francisco");
    assert.ok(la && sf);

    // Act
    const laCopy = pairCopy(computePairFacts(la, WINTER), "ja");
    const sfCopy = pairCopy(computePairFacts(sf, WINTER), "ja");

    // Assert — same arithmetic, different city context
    assert.equal(
      computePairFacts(la, WINTER).diffMinutes,
      computePairFacts(sf, WINTER).diffMinutes,
    );
    assert.match(laCopy.lead, /映画/);
    assert.match(laCopy.lead, /ロサンゼルスはLA・ロスとも呼びます/);
    assert.match(sfCopy.lead, /シリコンバレー/);
    assert.match(sfCopy.lead, /サンフランシスコはSFとも呼びます/);
    assert.equal(laCopy.lead === sfCopy.lead, false);
    assert.equal(laCopy.localNowTitle, "ロサンゼルス（LA・ロス）と東京の現在時刻");
    assert.equal(sfCopy.localNowTitle, "サンフランシスコ（SF）と東京の現在時刻");
    assert.equal(laCopy.faqs[5]?.question, "ロサンゼルス（LA・ロス）は今何時？");
    assert.match(laCopy.faqs[5]?.answer ?? "", /東京の時刻から17時間引きます/);
    assert.match(laCopy.faqs[5]?.answer ?? "", /16時間/);
    assert.equal(/\d{1,2}:\d{2}/.test(laCopy.faqs[5]?.answer ?? ""), false);
  });
});

describe("pair copy branches", () => {
  it("labels a day shift in Japanese and English", () => {
    // Act / Assert
    assert.equal(dayOffsetLabel(0, "ja"), "");
    assert.equal(dayOffsetLabel(-1, "ja"), "前日 ");
    assert.equal(dayOffsetLabel(1, "ja"), "翌日 ");
    assert.equal(dayOffsetLabel(-2, "ja"), "前々日 ");
    assert.equal(dayOffsetLabel(2, "ja"), "翌々日 ");
    assert.equal(dayOffsetLabel(3, "ja"), "3日後 ");
    assert.equal(dayOffsetLabel(-3, "ja"), "3日前 ");
    assert.equal(dayOffsetLabel(0, "en"), "");
    assert.equal(dayOffsetLabel(-1, "en"), "previous day ");
    assert.equal(dayOffsetLabel(1, "en"), "next day ");
    assert.equal(dayOffsetLabel(-2, "en"), "two days earlier ");
    assert.equal(dayOffsetLabel(2, "en"), "two days later ");
    assert.equal(dayOffsetLabel(3, "en"), "+3 days ");
    assert.equal(dayOffsetLabel(-3, "en"), "-3 days ");
  });

  it("writes the index page in Japanese and English", () => {
    // Act / Assert
    assert.deepEqual(indexCopy("ja"), {
      title: "都市別の時差一覧",
      description:
        "東京とニューヨーク、ロンドン、シンガポール、シドニーなど主要都市の時差。サマータイム、24時間の対照、会議が重なる時間。City time differences with daylight saving.",
      h1: "都市別の時差",
      lead: "日本と海外、および主要都市どうしの時差です。サマータイムは日付で計算しています。2都市を開いて、そのタイムゾーンのまま日程調整を始められます。",
      tokyoHeading: "東京からの時差",
      globalHeading: "世界の主要都市",
      cta: "この2都市で日程調整を始める",
    });
    assert.deepEqual(indexCopy("en"), {
      title: "Time differences between cities",
      description:
        "Tokyo New York time difference, London and Singapore, and the other city pairs people meet across. Current offset, daylight saving, and the best time for a meeting.",
      h1: "Time differences between cities",
      lead: "Each page is calculated from IANA time zones, so daylight saving is already included. Open a pair for the gap right now and the best time for a meeting, then start a poll with those zones filled in.",
      tokyoHeading: "From Tokyo",
      globalHeading: "Other major pairs",
      cta: "Start scheduling",
    });
  });

  it("says Tokyo and Seoul share a clock", () => {
    // Arrange
    const pair = getPair("tokyo-seoul");
    assert.ok(pair);

    // Act
    const ja = pairCopy(computePairFacts(pair, WINTER), "ja");
    const en = pairCopy(computePairFacts(pair, WINTER), "en");

    // Assert
    assert.equal(ja.htmlTitle, "日本（東京）と韓国（ソウル）の時差は今なし・時差早見表");
    assert.equal(ja.h1, "日本（東京）と韓国（ソウル）の時差");
    assert.equal(
      ja.answer,
      "日本（東京）と韓国（ソウル）の時差は今ありません。東京とソウルは同じ時刻です。",
    );
    assert.equal(ja.tableTitle, "時差早見表");
    assert.equal(
      ja.description,
      "日本（東京）と韓国（ソウル）の時差は今なし（同じ時刻）。ソウルの現在時刻。サマータイムの切替と時差早見表。Tokyo to Seoul time difference.",
    );
    assert.equal(
      ja.lead,
      "東京は UTC+9、ソウルは UTC+9 です。日本の事業・開発の基準時刻で、サマータイムはありません。韓国のプロダクト・事業チームとの定例が多く、標準時は日本と同じです。平日の 9:00–18:00 同士で重なるのは 9 時間です。このページの「いま」は 2026年1月15日（日本時間）の標準時データベースに基づきます。ページ上の時計はブラウザで毎秒更新されます。",
    );
    assert.equal(
      ja.dstBody,
      "東京はこれから1年以上、協定世界時との差が UTC+9 のまま、ソウルも UTC+9 のままです。サマータイムがない組み合わせなので、時差は通年で 0分 です。",
    );
    assert.equal(
      ja.meetingBody,
      "東京とソウルの平日 9:00–18:00 が重なるのは 東京 09:00–18:00（ソウル 09:00–18:00） です。この枠なら、どちらの勤務時間も外しません。表の緑の行が同じ時間です。",
    );
    assert.equal(
      ja.offsetBody,
      "東京の現地時間が正午のとき、ソウルは 12:00 です。差は 0分（ソウル − 東京）です。",
    );
    assert.equal(ja.faqs[4]?.answer, "同じ時刻なので、どちらから見ても時差はありません。");
    assert.equal(ja.faqs[5]?.question, "ソウルは今何時？");
    assert.equal(
      ja.faqs[5]?.answer,
      "ソウルと東京は同じ時刻です。東京が何時でも、ソウルも同じ時刻です。",
    );
    assert.equal(ja.localNowTitle, "ソウルと東京の現在時刻");
    assert.equal(
      en.htmlTitle,
      "Tokyo to Seoul time difference: same time | Japan vs South Korea time",
    );
    assert.equal(en.h1, "Tokyo (Japan) to Seoul (South Korea) time difference");
    assert.equal(
      en.answer,
      "Japan (Tokyo) and South Korea (Seoul) are on the same clock right now.",
    );
    assert.equal(
      en.description,
      "Tokyo to Seoul time difference: Tokyo and Seoul are on the same clock. Daylight saving, a 24-hour comparison, and the best time for a meeting between Tokyo and Seoul. Current local time in Seoul. Japan vs South Korea time.",
    );
    assert.equal(
      en.dstBody,
      "Tokyo stays at UTC+9 for at least the next year, and Seoul stays at UTC+9. Neither city changes clocks, so the gap stays 0 minutes all year.",
    );
    assert.equal(
      en.meetingBody,
      "Weekday 09:00–18:00 overlaps at Tokyo 09:00–18:00 (Seoul 09:00–18:00). Both sides stay inside a normal working day. Those hours are the green rows.",
    );
    assert.equal(en.faqs[4]?.answer, "The clocks match, so the reverse difference is also zero.");
    assert.equal(en.faqs[5]?.question, "What time is it in Seoul right now?");
    assert.equal(
      en.faqs[5]?.answer,
      "Seoul and Tokyo share a clock. Whatever time it is in Tokyo, it is the same time in Seoul.",
    );
    assert.equal(en.localNowTitle, "Current local time in Seoul and Tokyo");
    assert.equal(
      en.faqs[1]?.answer,
      "Noon in Tokyo is 12:00 in Seoul.",
    );
    assert.match(en.lead, /January 15, 2026 Japan time/);
    assert.equal(en.lead.includes("年"), false);
    assert.equal(en.faqs[0]?.answer.includes("January 15, 2026"), true);
    assert.equal(en.faqs[0]?.answer.includes("年"), false);
    assert.equal(en.faqs.length, 7);
    assert.equal(en.faqs[6]?.question, "Are Japan and South Korea in the same time zone?");
    assert.equal(
      en.faqs[6]?.answer,
      "Yes. Japan (Tokyo) and South Korea (Seoul) are on the same clock (UTC+9).",
    );
    assert.equal(ja.faqs.length, 6);
    assert.match(ja.lead, /2026年1月15日/);
  });

  it("says there is no overlap even across the wide window", () => {
    // Arrange
    const facts = singaporeFacts({
      diffMinutes: -60,
      hours: [],
      core: [],
      practical: [],
    });

    // Act
    const ja = pairCopy(facts, "ja");
    const en = pairCopy(facts, "en");

    // Assert
    assert.equal(
      ja.meetingBody,
      "東京の 9:00–18:00 と シンガポールの 9:00–18:00 は、この日付では同時に開いていません。7:00–22:00 まで広げても重ならない日です。前日・翌日にずらすか、録画と非同期の更新に分ける方が現実的です。表の黄色い行が妥協枠です。",
    );
    assert.equal(
      ja.offsetBody,
      "東京の現地時間が正午のとき、シンガポールは 12:00 です。差は 1時間（シンガポール − 東京）です。",
    );
    assert.equal(
      ja.lead.includes("勤務時間を 7:00–22:00 まで広げても、この日は重なる時刻がありません。"),
      true,
    );
    assert.equal(
      en.meetingBody,
      "Tokyo 09:00–18:00 and Singapore 09:00–18:00 are not open at the same time on this date. Even 07:00–22:00 does not overlap. Shifting by a day, or splitting the work asynchronously, is more realistic. Amber rows are the compromise.",
    );
    assert.equal(en.lead.includes("Even 07:00–22:00 does not overlap on this date. "), true);
  });

  it("uses the singular hour when the workdays overlap for one hour", () => {
    // Arrange
    const facts = singaporeFacts({
      diffMinutes: 60,
      core: [
        {
          aStartMinutes: 10 * 60,
          aEndMinutes: 11 * 60,
          bStartMinutes: 9 * 60,
          bEndMinutes: 10 * 60,
          bDayOffset: 0,
        },
      ],
      practical: [
        {
          aStartMinutes: 9 * 60,
          aEndMinutes: 12 * 60,
          bStartMinutes: 8 * 60,
          bEndMinutes: 11 * 60,
          bDayOffset: 1,
        },
      ],
    });

    // Act
    const ja = pairCopy(facts, "ja");
    const en = pairCopy(facts, "en");

    // Assert
    assert.equal(
      ja.meetingBody,
      "東京とシンガポールの平日 9:00–18:00 が重なるのは 東京 10:00–11:00（シンガポール 09:00–10:00） です。この枠なら、どちらの勤務時間も外しません。表の緑の行が同じ時間です。",
    );
    assert.equal(ja.lead.includes("平日の 9:00–18:00 同士で重なるのは 1 時間です。"), true);
    assert.equal(en.lead.includes("Weekday 09:00–18:00 overlaps for 1 hour. "), true);
    assert.equal(
      ja.description,
      "日本（東京）とシンガポールの時差は今1時間（シンガポールが東京より1時間進み）。シンガポールの現在時刻。サマータイムの切替と時差早見表。Tokyo to Singapore time difference.",
    );
    assert.equal(ja.description.includes("シンガポール（シンガポール）"), false);
  });

  it("names a two-hour overlap, a 24:00 end, and a shifted noon", () => {
    // Arrange
    const facts = singaporeFacts({
      offsetB: 660,
      diffMinutes: 120,
      hours: [
        { aMinutes: 12 * 60, bMinutes: 60, bDayOffset: 2, core: false, practical: false },
      ],
      core: [
        {
          aStartMinutes: 22 * 60,
          aEndMinutes: 24 * 60,
          bStartMinutes: 20 * 60,
          bEndMinutes: 24 * 60,
          bDayOffset: 2,
        },
        {
          aStartMinutes: 0,
          aEndMinutes: 0,
          bStartMinutes: 0,
          bEndMinutes: 0,
          bDayOffset: -2,
        },
      ],
    });

    // Act
    const ja = pairCopy(facts, "ja");
    const en = pairCopy(facts, "en");

    // Assert
    assert.equal(
      ja.meetingBody,
      "東京とシンガポールの平日 9:00–18:00 が重なるのは 東京 22:00–24:00（シンガポール 翌々日 20:00–24:00）、東京 00:00–00:00（シンガポール 前々日 00:00–00:00） です。この枠なら、どちらの勤務時間も外しません。表の緑の行が同じ時間です。",
    );
    assert.equal(
      ja.offsetBody,
      "東京の現地時間が正午のとき、シンガポールは 翌々日 01:00 です。差は 2時間（シンガポール − 東京）です。",
    );
    assert.equal(
      ja.faqs[4]?.answer,
      "東京はシンガポールより2時間遅れです。日程調整では、参加者それぞれが自分の都市の時刻で空き時間を入れられます。",
    );
    assert.equal(en.lead.includes("Weekday 09:00–18:00 overlaps for 2 hours. "), true);
    assert.equal(
      en.meetingBody,
      "Weekday 09:00–18:00 overlaps at Tokyo 22:00–24:00 (Singapore two days later 20:00–24:00); Tokyo 00:00–00:00 (Singapore two days earlier 00:00–00:00). Both sides stay inside a normal working day. Those hours are the green rows.",
    );
    assert.equal(
      en.offsetBody,
      "When it is noon in Tokyo, it is two days later 01:00 in Singapore. The gap is 2 hours (Singapore minus Tokyo).",
    );
    assert.equal(
      en.faqs[4]?.answer,
      "Tokyo is 2 hours behind Singapore. On Autoki, each person marks availability in their own city.",
    );
  });

  it("describes clock changes in both cities, including a zero gap", () => {
    // Arrange — both cities observe daylight saving, so there is no fixed-offset preface
    const at = new Date("2026-03-08T07:00:00.000Z");
    const facts = singaporeFacts({
      diffMinutes: 60,
      aObservesDst: true,
      bObservesDst: true,
      changes: [
        {
          at,
          city: "a",
          previousDiffMinutes: 0,
          nextDiffMinutes: 60,
          previousOffsetMinutes: 540,
          nextOffsetMinutes: 480,
        },
        {
          at,
          city: "b",
          previousDiffMinutes: -60,
          nextDiffMinutes: 0,
          previousOffsetMinutes: 480,
          nextOffsetMinutes: 540,
        },
      ],
    });

    // Act
    const ja = pairCopy(facts, "ja");
    const en = pairCopy(facts, "en");

    // Assert
    assert.equal(
      ja.dstBody,
      "2026年3月8日 15時59分の直後、東京の時計は 2026年3月8日 16時 になり、UTC+9 から UTC+8 へ移ります。東京とシンガポールの時差は 時差なし から シンガポールが1時間進み になります。2026年3月8日 14時59分の直後、シンガポールの時計は 2026年3月8日 15時 になり、UTC+8 から UTC+9 へ移ります。東京とシンガポールの時差は シンガポールが1時間遅れ から 時差なし になります。",
    );
    assert.equal(
      en.dstBody,
      "Just after Mar 8, 2026 15:59 Tokyo time, the clock reads Mar 8, 2026 16:00 and the offset moves from UTC+9 to UTC+8. The Tokyo–Singapore gap goes from no difference to Singapore 1 hour ahead. Just after Mar 8, 2026 14:59 Singapore time, the clock reads Mar 8, 2026 15:00 and the offset moves from UTC+8 to UTC+9. The Tokyo–Singapore gap goes from Singapore 1 hour behind to no difference.",
    );
    assert.equal(
      en.description,
      "Tokyo to Singapore time difference: Singapore is 1 hour ahead of Tokyo. Daylight saving, a 24-hour comparison, and the best time for a meeting between Tokyo and Singapore. Current local time in Singapore. Japan vs Singapore time.",
    );
  });

  it("keeps Tokyo's fixed offset in front of Singapore's clock change", () => {
    // Arrange
    const facts = singaporeFacts({
      aObservesDst: false,
      bObservesDst: true,
      changes: [
        {
          at: new Date("2026-03-08T07:00:00.000Z"),
          city: "b",
          previousDiffMinutes: -60,
          nextDiffMinutes: 60,
          previousOffsetMinutes: 480,
          nextOffsetMinutes: 540,
        },
      ],
    });

    // Act
    const ja = pairCopy(facts, "ja");
    const en = pairCopy(facts, "en");

    // Assert
    assert.equal(
      ja.dstBody,
      "東京はこれから1年以上、協定世界時との差が UTC+9 のままです。2026年3月8日 14時59分の直後、シンガポールの時計は 2026年3月8日 15時 になり、UTC+8 から UTC+9 へ移ります。東京とシンガポールの時差は シンガポールが1時間遅れ から シンガポールが1時間進み になります。",
    );
    assert.equal(
      en.dstBody,
      "Tokyo stays at UTC+9 for at least the next year. Just after Mar 8, 2026 14:59 Singapore time, the clock reads Mar 8, 2026 15:00 and the offset moves from UTC+8 to UTC+9. The Tokyo–Singapore gap goes from Singapore 1 hour behind to Singapore 1 hour ahead.",
    );
  });
});

describe("pair titles name countries", () => {
  it("puts the country before the city and keeps the current gap", () => {
    // Arrange
    const londonNewYork = getPair("london-new-york");
    const bangalore = getPair("london-bangalore");
    const auckland = getPair("tokyo-auckland");
    const toronto = getPair("tokyo-toronto");
    const losAngeles = getPair("tokyo-los-angeles");
    assert.ok(londonNewYork && bangalore && auckland && toronto && losAngeles);

    // Act
    const winter = pairCopy(computePairFacts(londonNewYork, WINTER), "ja");
    const mismatch = pairCopy(
      computePairFacts(londonNewYork, new Date("2026-03-15T12:00:00.000Z")),
      "ja",
    );
    const india = pairCopy(computePairFacts(bangalore, WINTER), "en");
    const indiaSummer = pairCopy(computePairFacts(bangalore, SUMMER), "en");
    const indiaJa = pairCopy(computePairFacts(bangalore, WINTER), "ja");

    // Assert — winter UK/US is 5 hours; mid-March is 4 until the UK clock changes
    assert.equal(
      winter.htmlTitle,
      "イギリス（ロンドン）とアメリカ（ニューヨーク）の時差は今5時間・時差早見表",
    );
    assert.equal(winter.h1, "イギリス（ロンドン）とアメリカ（ニューヨーク）の時差");
    assert.equal(
      winter.answer,
      "イギリス（ロンドン）とアメリカ（ニューヨーク）の時差は今5時間。ニューヨークがロンドンより5時間遅れています。",
    );
    assert.equal(
      winter.description,
      "イギリス（ロンドン）とアメリカ（ニューヨーク）の時差は今5時間（ニューヨークがロンドンより5時間遅れ）。ニューヨーク（NY）の現在時刻。サマータイムの切替と時差早見表。London to New York time difference.",
    );
    assert.equal(
      mismatch.htmlTitle,
      "イギリス（ロンドン）とアメリカ（ニューヨーク）の時差は今4時間・時差早見表",
    );
    assert.equal(
      india.htmlTitle,
      "London to Bangalore time difference: 5h 30m ahead | UK vs India time",
    );
    assert.equal(
      india.h1,
      "London (UK) to Bangalore (India) time difference",
    );
    assert.equal(
      india.answer,
      "The time difference between the UK (London) and India (Bangalore) is 5 hours 30 minutes right now. Bangalore is 5 hours 30 minutes ahead of London.",
    );
    assert.equal(
      indiaSummer.htmlTitle,
      "London to Bangalore time difference: 4h 30m ahead | UK vs India time",
    );
    assert.equal(
      indiaJa.htmlTitle,
      "イギリス（ロンドン）とインド（バンガロール）の時差は今5時間30分・時差早見表",
    );
    assert.match(
      pairCopy(computePairFacts(auckland, WINTER), "ja").h1,
      /日本（東京）とニュージーランド（オークランド）の時差/,
    );
    assert.match(
      pairCopy(computePairFacts(toronto, WINTER), "ja").htmlTitle,
      /カナダ（トロント）/,
    );
    assert.equal(
      pairCopy(computePairFacts(losAngeles, WINTER), "ja").h1,
      "日本（東京）とアメリカ（ロサンゼルス）の時差",
    );
  });

  it("does not repeat a country that is already the city name", () => {
    // Arrange
    const hongKong = getPair("tokyo-hong-kong");
    const singapore = getPair("tokyo-singapore");
    const dubai = getPair("tokyo-dubai");
    const coasts = getPair("new-york-los-angeles");
    assert.ok(hongKong && singapore && dubai && coasts);

    // Act
    const hk = pairCopy(computePairFacts(hongKong, WINTER), "ja");
    const sg = pairCopy(computePairFacts(singapore, WINTER), "ja");
    const uae = pairCopy(computePairFacts(dubai, WINTER), "en");
    const us = pairCopy(computePairFacts(coasts, WINTER), "en");
    const usJa = pairCopy(computePairFacts(coasts, WINTER), "ja");

    // Assert
    assert.equal(hk.h1, "日本（東京）と香港の時差");
    assert.equal(hk.htmlTitle.includes("香港（香港）"), false);
    assert.equal(hk.description.includes("香港（香港）"), false);
    assert.equal(sg.h1, "日本（東京）とシンガポールの時差");
    assert.equal(sg.tableTitle, "時差早見表");
    assert.match(uae.answer, /the UAE \(Dubai\)/);
    assert.match(uae.htmlTitle, /Japan vs UAE time/);
    assert.equal(us.htmlTitle, "New York to Los Angeles time difference: 3h behind | US time");
    assert.equal(us.h1, "New York to Los Angeles time difference (US)");
    assert.equal(us.htmlTitle.includes("US vs US"), false);
    assert.equal(usJa.h1, "アメリカ（ニューヨーク）とアメリカ（ロサンゼルス）の時差");
  });

  it("quotes a range when daylight saving falls inside the daily cache", () => {
    // Arrange — US springs forward on 2026-03-08T07:00Z, 19 hours after this instant
    const londonNewYork = getPair("london-new-york");
    assert.ok(londonNewYork);
    const near = new Date("2026-03-07T12:00:00.000Z");
    const earlier = new Date("2026-03-06T00:00:00.000Z");

    // Act
    const jaNear = pairCopy(computePairFacts(londonNewYork, near), "ja");
    const enNear = pairCopy(computePairFacts(londonNewYork, near), "en");
    const jaEarlier = pairCopy(computePairFacts(londonNewYork, earlier), "ja");

    // Assert
    assert.equal(
      jaNear.htmlTitle,
      "イギリス（ロンドン）とアメリカ（ニューヨーク）の時差は今4時間〜5時間・時差早見表",
    );
    assert.equal(
      enNear.htmlTitle,
      "London to New York time difference: 4h–5h behind | UK vs US time",
    );
    assert.equal(
      jaEarlier.htmlTitle,
      "イギリス（ロンドン）とアメリカ（ニューヨーク）の時差は今5時間・時差早見表",
    );
  });

  it("keeps a gap that starts after the cache window out of the title", () => {
    // Arrange
    const at = WINTER;
    const edge = new Date(at.getTime() + TITLE_GAP_WINDOW_MS);
    const past = new Date(at.getTime() + TITLE_GAP_WINDOW_MS + 1);
    const inside = singaporeFacts({
      diffMinutes: -300,
      changes: [
        changeAt(edge, -240),
        changeAt(past, -60),
      ],
    });
    const outside = singaporeFacts({
      diffMinutes: 30,
      changes: [changeAt(past, 90)],
    });
    const flip = singaporeFacts({
      diffMinutes: -60,
      changes: [changeAt(edge, 60)],
    });
    const throughZero = singaporeFacts({
      diffMinutes: 0,
      changes: [changeAt(edge, 60)],
    });

    // Act
    const ranged = pairCopy(inside, "ja");
    const minutesOnly = pairCopy(outside, "en");
    const flipped = pairCopy(flip, "en");
    const zeroSpan = pairCopy(throughZero, "en");
    const zeroSpanJa = pairCopy(throughZero, "ja");

    // Assert — the change 1ms past the window does not widen 5 hours down to 1
    assert.equal(ranged.htmlTitle, "日本（東京）とシンガポールの時差は今4時間〜5時間・時差早見表");
    assert.equal(minutesOnly.htmlTitle, "Tokyo to Singapore time difference: 30m ahead | Japan vs Singapore time");
    assert.equal(flipped.htmlTitle, "Tokyo to Singapore time difference: 1h | Japan vs Singapore time");
    assert.equal(zeroSpan.htmlTitle, "Tokyo to Singapore time difference: 0m–1h | Japan vs Singapore time");
    assert.equal(zeroSpanJa.htmlTitle, "日本（東京）とシンガポールの時差は今0分〜1時間・時差早見表");
  });

  it("scrubs the hour gap so a daylight-saving change does not rewrite the snapshot", () => {
    // Arrange
    const londonNewYork = getPair("london-new-york");
    const bangalore = getPair("london-bangalore");
    assert.ok(londonNewYork && bangalore);
    const ja = pairCopy(computePairFacts(londonNewYork, WINTER), "ja");
    const en = pairCopy(computePairFacts(bangalore, WINTER), "en");
    const ranged = pairCopy(
      computePairFacts(londonNewYork, new Date("2026-03-07T12:00:00.000Z")),
      "ja",
    );

    // Act / Assert
    assert.equal(
      scrubTimeDiffGap(`${ja.htmlTitle} | あうとき`),
      "イギリス（ロンドン）とアメリカ（ニューヨーク）の時差は今GAP・時差早見表 | あうとき",
    );
    assert.equal(
      scrubTimeDiffGap(ja.description),
      "イギリス（ロンドン）とアメリカ（ニューヨーク）の時差は今GAP。ニューヨーク（NY）の現在時刻。サマータイムの切替と時差早見表。London to New York time difference.",
    );
    assert.equal(
      scrubTimeDiffGap(`${ranged.htmlTitle} | あうとき`),
      scrubTimeDiffGap(`${ja.htmlTitle} | あうとき`),
    );
    assert.equal(
      scrubTimeDiffGap(`${en.htmlTitle} | Autoki`),
      "London to Bangalore time difference: GAP | UK vs India time | Autoki",
    );
    assert.equal(
      scrubTimeDiffGap(en.description),
      "London to Bangalore time difference: GAP. Daylight saving, a 24-hour comparison, and the best time for a meeting between London and Bangalore. Current local time in Bangalore. UK vs India time.",
    );
    assert.equal(scrubTimeDiffGap("都市別の時差一覧"), "都市別の時差一覧");
  });

  it("names the country on every catalog pair without repeating the city", () => {
    // Arrange / Act / Assert
    for (const pair of PAIRS) {
      const ja = pairCopy(computePairFacts(pair, WINTER), "ja");
      const en = pairCopy(computePairFacts(pair, WINTER), "en");
      assert.equal(ja.htmlTitle.endsWith("・時差早見表"), true);
      assert.equal(ja.tableTitle, "時差早見表");
      assert.match(ja.answer, /の時差は今/);
      assert.equal(ja.htmlTitle.includes(`${pair.a.nameJa}（${pair.a.nameJa}）`), false);
      assert.equal(ja.htmlTitle.includes(`${pair.b.nameJa}（${pair.b.nameJa}）`), false);
      assert.equal(ja.h1.includes(pair.a.countryJa), true);
      assert.equal(ja.h1.includes(pair.b.countryJa), true);
      assert.match(en.htmlTitle, / time difference: /);
      assert.equal(en.htmlTitle.includes(" vs ") || en.htmlTitle.endsWith(" time"), true);
      assert.equal(en.htmlTitle.includes("US vs US"), false);
      assert.match(en.answer, /right now/);
      assert.equal(en.lead.includes("年"), false);
      assert.equal(en.faqs.some((faq) => faq.answer.includes("年")), false);
      assert.equal(en.faqs.length, 7);
    }
  });

  it("answers country yes/no questions from the pair clocks", () => {
    // Arrange
    const malaysia = getPair("tokyo-kuala-lumpur");
    const philippines = getPair("tokyo-manila");
    const sydney = getPair("tokyo-sydney");
    const londonNewYork = getPair("london-new-york");
    const londonParis = getPair("london-paris");
    const dubai = getPair("tokyo-dubai");
    const coasts = getPair("new-york-los-angeles");
    const india = getPair("tokyo-bangalore");
    assert.ok(
      malaysia && philippines && sydney && londonNewYork && londonParis && dubai && coasts && india,
    );

    // Act
    const kl = pairCopy(computePairFacts(malaysia, WINTER), "en");
    const manila = pairCopy(computePairFacts(philippines, WINTER), "en");
    const sydneyEn = pairCopy(computePairFacts(sydney, WINTER), "en");
    const londonNy = pairCopy(computePairFacts(londonNewYork, WINTER), "en");
    const londonParisEn = pairCopy(computePairFacts(londonParis, WINTER), "en");
    const uae = pairCopy(computePairFacts(dubai, WINTER), "en");
    const usCoasts = pairCopy(computePairFacts(coasts, WINTER), "en");
    const bangalore = pairCopy(computePairFacts(india, WINTER), "en");
    const matched = pairCopy(
      singaporeFacts({
        diffMinutes: 0,
        offsetB: 540,
        changes: [changeAt(new Date("2026-03-08T07:00:00.000Z"), -60)],
      }),
      "en",
    );
    const sameCountryZero = pairCopy(
      {
        ...computePairFacts(coasts, WINTER),
        diffMinutes: 0,
        offsetA: -300,
        offsetB: -300,
        changes: [],
      },
      "en",
    );

    // Assert
    assert.equal(kl.faqs[6]?.question, "Is Japan ahead of Malaysia?");
    assert.equal(
      kl.faqs[6]?.answer,
      "Yes. Japan (Tokyo) is 1 hour ahead of Malaysia (Kuala Lumpur).",
    );
    assert.equal(manila.faqs[6]?.question, "Is Japan ahead of Philippines?");
    assert.equal(
      manila.faqs[6]?.answer,
      "Yes. Japan (Tokyo) is 1 hour ahead of Philippines (Manila).",
    );
    assert.equal(sydneyEn.faqs[6]?.question, "Is Australia ahead of Japan?");
    assert.equal(
      sydneyEn.faqs[6]?.answer,
      "Yes. Australia (Sydney) is 2 hours ahead of Japan (Tokyo). Daylight saving changes the gap during the year.",
    );
    assert.equal(londonNy.faqs[6]?.question, "Is the UK ahead of the US?");
    assert.equal(
      londonNy.faqs[6]?.answer,
      "Yes. The UK (London) is 5 hours ahead of the US (New York). Daylight saving changes the gap during the year.",
    );
    assert.equal(londonParisEn.faqs[6]?.question, "Is France ahead of the UK?");
    assert.equal(
      londonParisEn.faqs[6]?.answer,
      "Yes. France (Paris) is 1 hour ahead of the UK (London).",
    );
    assert.equal(uae.faqs[6]?.question, "Is Japan ahead of the UAE?");
    assert.equal(
      uae.faqs[6]?.answer,
      "Yes. Japan (Tokyo) is 5 hours ahead of the UAE (Dubai).",
    );
    assert.equal(usCoasts.faqs[6]?.question, "Is New York ahead of Los Angeles?");
    assert.equal(
      usCoasts.faqs[6]?.answer,
      "Yes. New York is 3 hours ahead of Los Angeles. Daylight saving changes the gap during the year.",
    );
    assert.equal(bangalore.faqs[6]?.question, "Is Japan ahead of India?");
    assert.equal(
      bangalore.faqs[6]?.answer,
      "Yes. Japan (Tokyo) is 3 hours 30 minutes ahead of India (Bangalore).",
    );
    assert.equal(matched.faqs[6]?.question, "Are Japan and Singapore in the same time zone?");
    assert.equal(
      matched.faqs[6]?.answer,
      "Yes. Japan (Tokyo) and Singapore are on the same clock (UTC+9). Daylight saving changes the gap during the year.",
    );
    assert.equal(sameCountryZero.faqs[6]?.question, "Are New York and Los Angeles in the same time zone?");
    assert.equal(
      sameCountryZero.faqs[6]?.answer,
      "Yes. New York and Los Angeles are on the same clock (UTC−5).",
    );
  });
});

function changeAt(at: Date, nextDiffMinutes: number): PairFacts["changes"][number] {
  return {
    at,
    city: "b",
    previousDiffMinutes: nextDiffMinutes,
    nextDiffMinutes,
    previousOffsetMinutes: 0,
    nextOffsetMinutes: 0,
  };
}

function singaporeFacts(overrides: Partial<PairFacts>): PairFacts {
  const pair = getPair("tokyo-singapore");
  assert.ok(pair);
  return {
    pair,
    at: WINTER,
    offsetA: 540,
    offsetB: 480,
    diffMinutes: -60,
    changes: [],
    aObservesDst: false,
    bObservesDst: false,
    hours: [
      { aMinutes: 12 * 60, bMinutes: 11 * 60, bDayOffset: 0, core: true, practical: true },
    ],
    core: [
      {
        aStartMinutes: 10 * 60,
        aEndMinutes: 18 * 60,
        bStartMinutes: 9 * 60,
        bEndMinutes: 17 * 60,
        bDayOffset: 0,
      },
    ],
    practical: [],
    ...overrides,
  };
}

describe("upcoming offset changes", () => {
  it("follows London when Singapore does not change clocks", () => {
    // Arrange
    const pair = getPair("london-singapore");
    assert.ok(pair);

    // Act
    const changes = upcomingDiffChanges(
      pair,
      new Date("2026-01-15T00:00:00.000Z"),
      new Date("2026-06-01T00:00:00.000Z"),
      1,
    );

    // Assert
    assert.equal(changes.length, 1);
    assert.equal(changes[0]?.city, "a");
    assert.equal(changes[0]?.at.toISOString(), "2026-03-29T01:00:00.000Z");
    assert.equal(changes[0]?.previousDiffMinutes, 480);
    assert.equal(changes[0]?.nextDiffMinutes, 420);
    assert.equal(changes[0]?.previousOffsetMinutes, 0);
    assert.equal(changes[0]?.nextOffsetMinutes, 60);

    const londonNewYork = getPair("london-new-york");
    assert.ok(londonNewYork);
    const from = new Date("2026-01-15T00:00:00.000Z");
    const until = new Date("2026-04-01T00:00:00.000Z");
    const newYorkFirst = upcomingDiffChanges(londonNewYork, from, until, 1);
    const londonSecond = upcomingDiffChanges(
      { slug: "new-york-london", a: londonNewYork.b, b: londonNewYork.a },
      from,
      until,
      1,
    );
    assert.equal(newYorkFirst[0]?.city, "b");
    assert.equal(newYorkFirst[0]?.at.toISOString(), "2026-03-08T07:00:00.000Z");
    assert.equal(londonSecond[0]?.city, "a");
    assert.equal(londonSecond[0]?.at.toISOString(), "2026-03-08T07:00:00.000Z");
  });
});

describe("create prefill", () => {
  it("accepts the pair-page query and drops a zone Intl cannot format", () => {
    // Arrange
    const search = "?tz=Asia/Tokyo&with=America/New_York&title=東京%20×%20ニューヨーク";

    // Act
    const parsed = parseCreatePrefill(search);

    // Assert
    assert.equal(parsed.timezone, "Asia/Tokyo");
    assert.equal(parsed.withTimezone, "America/New_York");
    assert.equal(parsed.title, "東京 × ニューヨーク");
    assert.equal(parseCreatePrefill("?tz=Not/AZone").timezone, null);
    assert.equal(parseCreatePrefill("?title=line%0Ainjection").title, "line injection");
  });
});

describe("current local time copy", () => {
  it("adds LA, NY, and SF short names only where Japanese readers use them", () => {
    // Arrange
    const losAngeles = cityById("los-angeles");
    const newYork = cityById("new-york");
    const sanFrancisco = cityById("san-francisco");
    const tokyo = cityById("tokyo");
    assert.ok(losAngeles && newYork && sanFrancisco && tokyo);

    // Act / Assert
    assert.equal(cityNameJa(losAngeles), "ロサンゼルス（LA・ロス）");
    assert.equal(cityNameJa(newYork), "ニューヨーク（NY）");
    assert.equal(cityNameJa(sanFrancisco), "サンフランシスコ（SF）");
    assert.equal(cityNameJa(tokyo), "東京");
  });

  it("answers what time it is in Los Angeles without printing a clock", () => {
    // Arrange
    const pair = getPair("tokyo-los-angeles");
    assert.ok(pair);

    // Act
    const winter = pairCopy(computePairFacts(pair, WINTER), "ja");
    const summer = pairCopy(computePairFacts(pair, SUMMER), "ja");
    const english = pairCopy(computePairFacts(pair, WINTER), "en");

    // Assert
    assert.equal(winter.faqs[5]?.question, "ロサンゼルス（LA・ロス）は今何時？");
    assert.equal(
      winter.faqs[5]?.answer,
      "ロサンゼルス（LA・ロス）の現在時刻は、東京の現地時刻との時差で求めます。いまは東京の時刻から17時間引きます。サマータイムで時差が変わるときは、東京の時刻から16時間引きます。",
    );
    assert.match(summer.faqs[5]?.answer ?? "", /いまは東京の時刻から16時間引きます/);
    assert.match(summer.faqs[5]?.answer ?? "", /17時間引きます/);
    assert.equal(/\d{1,2}:\d{2}/.test(winter.faqs[5]?.answer ?? ""), false);
    assert.equal(english.faqs[5]?.question, "What time is it in Los Angeles right now?");
    assert.match(english.faqs[5]?.answer ?? "", /subtract 17 hours from Tokyo time/);
    assert.match(english.faqs[5]?.answer ?? "", /subtract 16 hours from Tokyo time/);
    assert.equal(/\d{1,2}:\d{2}/.test(english.faqs[5]?.answer ?? ""), false);
    assert.match(english.description, /Current local time in Los Angeles/);
  });

  it("adds hours when the destination city is ahead of Tokyo", () => {
    // Arrange — Sydney is ahead of Tokyo. Singapore is behind, so it is the subtract case.
    const sydney = getPair("tokyo-sydney");
    const singapore = getPair("tokyo-singapore");
    assert.ok(sydney && singapore);

    // Act
    const sydneyJa = pairCopy(computePairFacts(sydney, WINTER), "ja");
    const sydneyEn = pairCopy(computePairFacts(sydney, WINTER), "en");
    const singaporeJa = pairCopy(computePairFacts(singapore, WINTER), "ja");
    const singaporeEn = pairCopy(computePairFacts(singapore, WINTER), "en");

    // Assert
    assert.match(sydneyJa.faqs[5]?.answer ?? "", /東京の時刻に2時間足します/);
    assert.match(sydneyEn.faqs[5]?.answer ?? "", /add 2 hours to Tokyo time/);
    assert.equal(singaporeJa.faqs[5]?.answer, "シンガポールの現在時刻は、東京の時刻から1時間引きます。");
    assert.equal(
      singaporeEn.faqs[5]?.answer,
      "To get the current time in Singapore, subtract 1 hour from Tokyo time.",
    );
  });

  it("names both aliases when New York and Los Angeles share a page", () => {
    // Arrange
    const pair = getPair("new-york-los-angeles");
    assert.ok(pair);

    // Act
    const ja = pairCopy(computePairFacts(pair, WINTER), "ja");

    // Assert
    assert.match(ja.lead, /ニューヨークはNYとも呼びます/);
    assert.match(ja.lead, /ロサンゼルスはLA・ロスとも呼びます/);
    assert.equal(ja.localNowTitle, "ロサンゼルス（LA・ロス）とニューヨーク（NY）の現在時刻");
  });

  it("explains a clock that matches now and a later daylight-saving gap", () => {
    // Arrange — same clock today, then city B falls one hour behind.
    const matched = singaporeFacts({
      diffMinutes: 0,
      changes: [changeAt(new Date("2026-03-08T07:00:00.000Z"), -60)],
    });
    const leavesZero = singaporeFacts({
      diffMinutes: -60,
      changes: [changeAt(new Date("2026-03-08T07:00:00.000Z"), 0)],
    });
    const repeats = singaporeFacts({
      diffMinutes: -60,
      changes: [
        changeAt(new Date("2026-03-08T07:00:00.000Z"), -120),
        changeAt(new Date("2026-11-01T06:00:00.000Z"), -60),
      ],
    });

    // Act
    const matchedJa = pairCopy(matched, "ja");
    const matchedEn = pairCopy(matched, "en");
    const leavesJa = pairCopy(leavesZero, "ja");
    const leavesEn = pairCopy(leavesZero, "en");
    const repeatsJa = pairCopy(repeats, "ja");

    // Assert
    assert.match(matchedJa.faqs[5]?.answer ?? "", /いまは東京と同じ時刻です/);
    assert.match(matchedJa.faqs[5]?.answer ?? "", /東京の時刻から1時間引きます/);
    assert.match(matchedEn.faqs[5]?.answer ?? "", /the same clock as Tokyo/);
    assert.match(matchedEn.faqs[5]?.answer ?? "", /subtract 1 hour from Tokyo time/);
    assert.match(leavesJa.faqs[5]?.answer ?? "", /シンガポールと同じ時刻です|東京と同じ時刻です/);
    assert.match(leavesEn.faqs[5]?.answer ?? "", /the same clock as Tokyo/);
    assert.equal(
      repeatsJa.faqs[5]?.answer,
      "シンガポールの現在時刻は、東京の現地時刻との時差で求めます。いまは東京の時刻から1時間引きます。サマータイムで時差が変わるときは、東京の時刻から2時間引きます。",
    );
  });
});

describe("duration and wall-clock phrases", () => {
  it("says minutes without hours and prints 24:00 and a Korean wall time", () => {
    // Act / Assert
    assert.equal(formatDuration(30, "ja"), "30分");
    assert.equal(formatDuration(1, "en"), "1 minute");
    assert.equal(formatDuration(5, "en"), "5 minutes");
    assert.equal(formatDuration(61, "en"), "1 hour 1 minute");
    assert.equal(formatDuration(90, "en"), "1 hour 30 minutes");
    assert.equal(formatDuration(0, "ko"), "0분");
    assert.equal(formatDuration(60, "ko"), "1시간");
    assert.equal(formatDuration(90, "ko"), "1시간 30분");
    assert.equal(formatJaDate(new Date("2026-01-15T03:00:00Z")), "2026年1月15日");
    assert.equal(formatEnDate(new Date("2026-01-15T03:00:00Z")), "January 15, 2026");
    assert.equal(formatEnDate(new Date("2026-01-14T16:00:00Z")), "January 15, 2026");
    assert.equal(formatClock(1440), "24:00");
    assert.equal(formatClock(2880), "24:00");
    assert.equal(formatClock(0), "00:00");
    assert.equal(formatClock(570), "09:30");
    assert.equal(
      formatCityWall(new Date("2026-03-08T07:00:00Z"), "America/New_York", "ko"),
      "2026년 3월 8일 3시",
    );
    assert.equal(
      formatCityWall(new Date("2026-03-08T07:30:00Z"), "America/New_York", "ko"),
      "2026년 3월 8일 3시 30분",
    );
  });
});

describe("time difference clock", () => {
  it("keeps the caller's instant unless the visual build asked for the fixed one", () => {
    // Arrange
    const wall = new Date("2026-12-01T15:00:00.000Z");
    const previous = process.env.E2E_FREEZE_TIME;
    delete process.env.E2E_FREEZE_TIME;

    try {
      // Act
      const production = timeDiffInstant(wall);
      process.env.E2E_FREEZE_TIME = "1";
      const visual = timeDiffInstant(wall);

      // Assert — production quotes the real clock; screenshots stay on 2026-11-29
      assert.equal(production.toISOString(), "2026-12-01T15:00:00.000Z");
      assert.equal(visual.toISOString(), "2026-11-29T00:00:00.000Z");
    } finally {
      if (previous === undefined) delete process.env.E2E_FREEZE_TIME;
      else process.env.E2E_FREEZE_TIME = previous;
    }
  });
});
