import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it } from "vitest";
import { OccasionPageView } from "@/components/occasion-page-view";
import { occasionCopy } from "@/lib/occasions/copy";
import { occasionPageMetadata } from "@/lib/occasions/metadata";
import {
  shinnenkaiCalendar,
  shinnenkaiCreateLabel,
  shinnenkaiSeasonParagraphs,
  shinnenkaiYear,
  withShinnenkaiSeason,
} from "@/lib/occasions/shinnenkai-season";

const DECEMBER = new Date("2026-12-16T03:00:00Z");
const FEBRUARY = new Date("2027-02-01T03:00:00Z");

describe("shinnenkai calendar", () => {
  it("shows 2027-01-01 as a Friday and lists the later Fridays and Saturdays", () => {
    // Arrange / Act
    const calendar = shinnenkaiCalendar(2027);

    // Assert
    assert.equal(new Date(2027, 0, 1).getDay(), 5);
    assert.equal(calendar.sangaStart.iso, "2027-01-01");
    assert.equal(calendar.sangaStart.weekdayLabel, "金");
    assert.equal(calendar.sangaEnd.iso, "2027-01-03");
    assert.equal(calendar.sangaEnd.weekdayLabel, "日");
    assert.equal(calendar.workStart.iso, "2027-01-04");
    assert.equal(calendar.workStart.weekdayLabel, "月");
    assert.equal(calendar.workWeekFriday.iso, "2027-01-08");
    assert.equal(calendar.workWeekFriday.weekdayLabel, "金");
    assert.equal(calendar.comingOfAge.iso, "2027-01-11");
    assert.equal(calendar.comingOfAge.weekdayLabel, "月");
    assert.equal(calendar.longWeekendStart.iso, "2027-01-09");
    assert.equal(calendar.longWeekendStart.weekdayLabel, "土");
    assert.equal(calendar.longWeekendEnd.iso, "2027-01-11");
    assert.deepEqual(
      calendar.fridays.map((day) => day.iso),
      ["2027-01-08", "2027-01-15", "2027-01-22", "2027-01-29"],
    );
    assert.deepEqual(
      calendar.saturdays.map((day) => day.iso),
      ["2027-01-09", "2027-01-16", "2027-01-23", "2027-01-30"],
    );
    assert.deepEqual(
      calendar.fridays.map((day) => day.weekdayLabel),
      ["金", "金", "金", "金"],
    );
    assert.deepEqual(
      calendar.saturdays.map((day) => day.weekdayLabel),
      ["土", "土", "土", "土"],
    );
  });

  it("moves 仕事始め to Monday when January 4 is a weekend, and rolls the year in February", () => {
    // Arrange / Act
    const saturday = shinnenkaiCalendar(2025);
    const sunday = shinnenkaiCalendar(2026);
    const next = shinnenkaiCalendar(2028);

    // Assert — 2025-01-04 is Saturday, 2026-01-04 is Sunday, 2028-01-10 is the second Monday.
    assert.equal(saturday.workStart.iso, "2025-01-06");
    assert.equal(saturday.workStart.weekdayLabel, "月");
    assert.equal(saturday.workWeekFriday.iso, "2025-01-10");
    assert.equal(sunday.workStart.iso, "2026-01-05");
    assert.equal(sunday.workStart.weekdayLabel, "月");
    assert.equal(sunday.workWeekFriday.iso, "2026-01-09");
    assert.equal(next.sangaStart.weekdayLabel, "土");
    assert.equal(next.comingOfAge.iso, "2028-01-10");
    assert.equal(next.comingOfAge.weekdayLabel, "月");
    assert.equal(shinnenkaiYear(new Date(2026, 11, 16)), 2027);
    assert.equal(shinnenkaiYear(new Date(2027, 0, 31)), 2027);
    assert.equal(shinnenkaiYear(new Date(2027, 1, 1)), 2028);
  });
});

describe("新年会 page", () => {
  it("puts 2027, いつ, and 時期 in the title, the lead, and the when-is-it section", () => {
    // Arrange
    const base = occasionCopy("shinnenkai", "ja");
    assert.ok(base);

    // Act
    const applied = withShinnenkaiSeason(base, DECEMBER);
    const html = renderToStaticMarkup(
      createElement(OccasionPageView, { slug: "shinnenkai", locale: "ja", now: DECEMBER }),
    );
    const meta = occasionPageMetadata("shinnenkai", "ja", DECEMBER);
    const paragraphs = shinnenkaiSeasonParagraphs(applied.season);
    const faq = faqQuestions(html);

    // Assert
    assert.equal(applied.season.year, 2027);
    assert.deepEqual(
      applied.season.filledJanuaryDays?.map((day) => day.iso),
      ["2027-01-15", "2027-01-16", "2027-01-22", "2027-01-23"],
    );
    assert.equal(
      applied.copy.htmlTitle,
      "新年会の日程調整 — 2027年はいつ？時期の目安｜登録不要・無料｜あうとき",
    );
    assert.equal(
      applied.copy.description,
      "2027年の新年会はいつ頃か、時期の目安です。1月の金曜と土曜を候補にして、空いている夜を集めます。登録不要・無料。リンクを送るだけです。",
    );
    assert.match(applied.copy.lead, /2027年の新年会はいつ頃/);
    assert.match(applied.copy.lead, /時期の目安/);
    assert.equal(
      meta.title && typeof meta.title === "object" && "absolute" in meta.title
        ? meta.title.absolute
        : "",
      applied.copy.htmlTitle,
    );
    assert.equal(meta.description, applied.copy.description);
    assert.match(html, /<h1[^>]*>新年会の日程調整<\/h1>/);
    assert.match(html, /<h2[^>]*>2027年の新年会はいつ？<\/h2>/);
    assert.match(html, /三が日は1月1日（金）〜1月3日（日）です。/);
    assert.match(html, /仕事始めは1月4日（月）の会社が多いです。/);
    assert.match(html, /成人の日は1月11日（月）です。1月9日（土）から1月11日（月）が3連休です。/);
    assert.match(html, /1月の金曜は8日（金）、15日（金）、22日（金）、29日（金）です。/);
    assert.match(html, /1月の土曜は9日（土）、16日（土）、23日（土）、30日（土）です。/);
    assert.match(paragraphs[5] ?? "", /1月15日（金）、1月16日（土）、1月22日（金）、1月23日（土）が入ります。/);
    assert.match(html, /1月の金曜・土曜で作る/);
    assert.equal(shinnenkaiCreateLabel(applied.season, "この内容で作る"), "1月の金曜・土曜で作る");
    assert.equal(html.split("/create?template=shinnenkai").length - 1, 2);
    assert.deepEqual(faq, [
      "正月休み中でも答えられますか？",
      "昼間の集まりにしたいです。",
      "費用はかかりますか？",
      "新年会はいつやるのが多い？",
      "仕事始めの週は避けたほうがいい？",
    ]);
    assert.match(html, /外す人が多い、という話はよく聞きます。/);
    assert.equal(html.includes("割"), false);
  });

  it("names 2028 from February and does not pretend those January days are prefilled", () => {
    // Arrange
    const base = occasionCopy("shinnenkai", "ja");
    assert.ok(base);

    // Act
    const applied = withShinnenkaiSeason(base, FEBRUARY);
    const html = renderToStaticMarkup(
      createElement(OccasionPageView, { slug: "shinnenkai", locale: "ja", now: FEBRUARY }),
    );
    const meta = occasionPageMetadata("shinnenkai", "ja", FEBRUARY);
    const korean = renderToStaticMarkup(
      createElement(OccasionPageView, { slug: "sinnyeonhoe", locale: "ko", now: FEBRUARY }),
    );
    const meeting = renderToStaticMarkup(
      createElement(OccasionPageView, { slug: "meeting", locale: "ja", now: FEBRUARY }),
    );
    const koreanMeta = occasionPageMetadata("sinnyeonhoe", "ko", FEBRUARY);

    // Assert
    assert.equal(applied.season.year, 2028);
    assert.equal(applied.season.filledJanuaryDays, null);
    assert.equal(applied.season.sangaStart.iso, "2028-01-01");
    assert.equal(applied.season.sangaStart.weekdayLabel, "土");
    assert.match(applied.copy.htmlTitle, /2028年はいつ？時期の目安/);
    assert.match(applied.copy.htmlTitle, /新年会の日程調整/);
    assert.match(applied.copy.htmlTitle, /登録不要・無料/);
    assert.equal(
      meta.title && typeof meta.title === "object" && "absolute" in meta.title
        ? meta.title.absolute
        : "",
      applied.copy.htmlTitle,
    );
    assert.match(html, /<h2[^>]*>2028年の新年会はいつ？<\/h2>/);
    assert.match(html, /今の時期に作ると、次の金曜と土曜の夜が入ります。/);
    assert.equal(html.includes("1月の金曜・土曜で作る"), false);
    assert.equal(shinnenkaiCreateLabel(applied.season, "この内容で作る"), "この内容で作る");
    assert.equal(korean.includes("年の新年会はいつ"), false);
    assert.equal(meeting.includes("年の新年会はいつ"), false);
    assert.equal(
      koreanMeta.title && typeof koreanMeta.title === "object" && "absolute" in koreanMeta.title
        ? koreanMeta.title.absolute
        : "",
      "신년회 날짜 정하기 — 1월 금요일 일정 조율 | Autoki",
    );
  });
});

function faqQuestions(html: string): string[] {
  const raw = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1] ?? "";
  const json = JSON.parse(raw.replaceAll("\\u003c", "<")) as {
    "@graph": Array<{ "@type": string; mainEntity?: Array<{ name: string }> }>;
  };
  const page = json["@graph"].find((item) => item["@type"] === "FAQPage");
  return page?.mainEntity?.map((question) => question.name) ?? [];
}
