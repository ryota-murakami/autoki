import assert from "node:assert/strict";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { describe, it } from "vitest";
import { CreateEventForm } from "@/app/[locale]/create/page";
import { OccasionPageView } from "@/components/occasion-page-view";
import { parseCreatePrefill } from "@/lib/create-prefill";
import { I18nProvider } from "@/lib/i18n/provider";
import { occasionCopy } from "@/lib/occasions/copy";
import {
  dosokaiCalendar,
  dosokaiJanuaryYear,
  dosokaiPresetIsos,
  dosokaiSeasonOn,
} from "@/lib/occasions/dosokai-dates";
import {
  dosokaiCreateLabel,
  dosokaiSeasonParagraphs,
  withDosokaiSeason,
} from "@/lib/occasions/dosokai-season";
import { resolveOccasionTemplate } from "@/lib/occasions/dates";
import { occasionPageMetadata } from "@/lib/occasions/metadata";
import { templateQuickStart } from "@/lib/template-chips";

const DECEMBER = new Date("2026-12-16T03:00:00Z");
const FEBRUARY = new Date("2027-02-01T03:00:00Z");
const JUNE_FAR = new Date("2027-06-15T03:00:00Z");
const JUNE_NEAR = new Date("2027-06-16T03:00:00Z");

const router = {
  back: () => undefined,
  forward: () => undefined,
  refresh: () => undefined,
  hmrRefresh: () => undefined,
  push: () => undefined,
  replace: () => undefined,
  prefetch: () => undefined,
};

describe("dosokai calendar", () => {
  it("shows 2027-01-01 as a Friday and the 帰省 and 成人の日 days around it", () => {
    // Arrange / Act
    const calendar = dosokaiCalendar(2027);

    // Assert — weekdays come from Date, and 2027-01-01 is Friday.
    assert.equal(new Date(2027, 0, 1).getDay(), 5);
    assert.equal(calendar.newYearsDay.iso, "2027-01-01");
    assert.equal(calendar.newYearsDay.weekdayLabel, "金");
    assert.equal(new Date(2026, 11, 29).getDay(), 2);
    assert.equal(calendar.homecomingStart.iso, "2026-12-29");
    assert.equal(calendar.homecomingStart.weekdayLabel, "火");
    assert.equal(new Date(2027, 0, 2).getDay(), 6);
    assert.equal(calendar.januarySecond.iso, "2027-01-02");
    assert.equal(calendar.januarySecond.weekdayLabel, "土");
    assert.equal(new Date(2027, 0, 3).getDay(), 0);
    assert.equal(calendar.januaryThird.iso, "2027-01-03");
    assert.equal(calendar.januaryThird.weekdayLabel, "日");
    assert.equal(new Date(2027, 0, 11).getDay(), 1);
    assert.equal(calendar.comingOfAge.iso, "2027-01-11");
    assert.equal(calendar.comingOfAge.weekdayLabel, "月");
    assert.equal(new Date(2027, 0, 9).getDay(), 6);
    assert.equal(calendar.longWeekendStart.iso, "2027-01-09");
    assert.equal(calendar.longWeekendStart.weekdayLabel, "土");
    assert.equal(new Date(2027, 0, 10).getDay(), 0);
    assert.equal(calendar.longWeekendSunday.iso, "2027-01-10");
    assert.equal(calendar.longWeekendSunday.weekdayLabel, "日");
  });

  it("recomputes weekdays for other Januaries instead of keeping 2027", () => {
    // Arrange / Act
    const previous = dosokaiCalendar(2026);
    const next = dosokaiCalendar(2028);
    const later = dosokaiCalendar(2029);

    // Assert — 2026-01-01 is Thursday, 2028-01-01 is Saturday, 2029-01-01 is Monday.
    assert.equal(new Date(2026, 0, 1).getDay(), 4);
    assert.equal(previous.newYearsDay.weekdayLabel, "木");
    assert.equal(previous.januarySecond.weekdayLabel, "金");
    assert.equal(previous.januaryThird.weekdayLabel, "土");
    assert.equal(previous.comingOfAge.iso, "2026-01-12");
    assert.equal(previous.comingOfAge.weekdayLabel, "月");
    assert.equal(previous.longWeekendStart.iso, "2026-01-10");
    assert.equal(previous.longWeekendStart.weekdayLabel, "土");
    assert.equal(previous.longWeekendSunday.iso, "2026-01-11");
    assert.equal(new Date(2028, 0, 1).getDay(), 6);
    assert.equal(next.newYearsDay.weekdayLabel, "土");
    assert.equal(next.homecomingStart.iso, "2027-12-29");
    assert.equal(next.homecomingStart.weekdayLabel, "水");
    assert.equal(next.januarySecond.weekdayLabel, "日");
    assert.equal(next.januaryThird.weekdayLabel, "月");
    assert.equal(next.comingOfAge.iso, "2028-01-10");
    assert.equal(next.comingOfAge.weekdayLabel, "月");
    assert.equal(next.longWeekendStart.iso, "2028-01-08");
    assert.equal(next.longWeekendStart.weekdayLabel, "土");
    assert.equal(next.longWeekendSunday.iso, "2028-01-09");
    assert.equal(later.newYearsDay.weekdayLabel, "月");
    assert.equal(later.januarySecond.weekdayLabel, "火");
    assert.equal(later.comingOfAge.iso, "2029-01-08");
    assert.equal(dosokaiJanuaryYear(new Date(2026, 11, 16)), 2027);
    assert.equal(dosokaiJanuaryYear(new Date(2027, 0, 11)), 2027);
    assert.equal(dosokaiJanuaryYear(new Date(2027, 0, 12)), 2028);
    assert.equal(dosokaiJanuaryYear(new Date(2029, 0, 8)), 2029);
    assert.equal(dosokaiJanuaryYear(new Date(2029, 0, 9)), 2030);
  });

  it("prefills 1/2, 1/3, 1/9, and 1/10 while that 正月 is close, and drops days that have passed", () => {
    // Arrange / Act
    const december = dosokaiSeasonOn(new Date(2026, 11, 16));
    const newYear = dosokaiSeasonOn(new Date(2027, 0, 2));
    const afterHomecoming = dosokaiSeasonOn(new Date(2027, 0, 5));
    const comingOfAge = dosokaiSeasonOn(new Date(2027, 0, 11));
    const juneFar = dosokaiPresetIsos(new Date(2027, 5, 15));
    const juneNear = dosokaiPresetIsos(new Date(2027, 5, 16));

    // Assert
    assert.deepEqual(
      december.filledDays?.map((day) => day.iso),
      ["2027-01-02", "2027-01-03", "2027-01-09", "2027-01-10"],
    );
    assert.deepEqual(dosokaiPresetIsos(new Date(2026, 11, 16)), [
      "2027-01-02",
      "2027-01-03",
      "2027-01-09",
      "2027-01-10",
    ]);
    assert.deepEqual(
      newYear.filledDays?.map((day) => day.iso),
      ["2027-01-02", "2027-01-03", "2027-01-09", "2027-01-10"],
    );
    assert.deepEqual(
      afterHomecoming.filledDays?.map((day) => day.iso),
      ["2027-01-09", "2027-01-10"],
    );
    assert.equal(comingOfAge.year, 2027);
    assert.equal(comingOfAge.filledDays, null);
    assert.equal(juneFar, null);
    assert.deepEqual(juneNear, ["2028-01-02", "2028-01-03", "2028-01-08", "2028-01-09"]);
  });
});

describe("同窓会 page", () => {
  it("puts 年末年始, 正月, 成人式, and いつ in the title, the lead, and the FAQ", () => {
    // Arrange
    const base = occasionCopy("reunion", "ja");
    assert.ok(base);

    // Act
    const applied = withDosokaiSeason(base, DECEMBER);
    const html = renderToStaticMarkup(
      createElement(OccasionPageView, { slug: "dosokai", locale: "ja", now: DECEMBER }),
    );
    const meta = occasionPageMetadata("dosokai", "ja", DECEMBER);
    const paragraphs = dosokaiSeasonParagraphs(applied.season);
    const faq = faqQuestions(html);

    // Assert
    assert.equal(applied.season.year, 2027);
    assert.equal(
      applied.copy.htmlTitle,
      "同窓会・クラス会の日程調整 — 2027年の年末年始・正月・成人式はいつ？｜登録不要・無料｜あうとき",
    );
    assert.match(applied.copy.htmlTitle, /同窓会・クラス会の日程調整/);
    assert.match(applied.copy.htmlTitle, /年末年始/);
    assert.match(applied.copy.htmlTitle, /正月/);
    assert.match(applied.copy.htmlTitle, /成人式/);
    assert.match(applied.copy.htmlTitle, /いつ/);
    assert.equal(
      applied.copy.description,
      "2027年の年末年始や正月、成人式の同窓会はいつがよいかの目安です。帰省で地元にいる日と、成人の日の前の土日を候補にして、参加できる午後を集めます。登録不要、無料。",
    );
    assert.match(applied.copy.lead, /2027年の年末年始や正月、成人式の同窓会はいつにするか/);
    assert.equal(
      meta.title && typeof meta.title === "object" && "absolute" in meta.title
        ? meta.title.absolute
        : "",
      applied.copy.htmlTitle,
    );
    assert.equal(meta.description, applied.copy.description);
    assert.match(html, /<h1[^>]*>同窓会・クラス会の日程調整<\/h1>/);
    assert.match(html, /<h2[^>]*>年末年始・成人の日の同窓会はいつ？<\/h2>/);
    assert.match(html, /帰省で地元に人が揃うのは、12月29日（火）から1月3日（日）ごろです。元日は1月1日（金）です。/);
    assert.match(html, /1月2日（土）と1月3日（日）は、帰省の終わりにあたります。/);
    assert.match(html, /成人の日は1月11日（月）です。1月9日（土）から1月11日（月）が三連休です。/);
    assert.match(html, /二十歳のつどいは、成人の日の前後に開く市区町村が多いです。/);
    assert.match(html, /遠方の人が多いときは、帰省で地元にいる日と、三連休で動ける日の両方から、3〜4日に絞ってください。/);
    assert.match(paragraphs[5] ?? "", /1月2日（土）、1月3日（日）、1月9日（土）、1月10日（日）が入ります。/);
    assert.match(html, /正月と成人の日の候補で作る/);
    assert.equal(dosokaiCreateLabel(applied.season, "この内容で作る"), "正月と成人の日の候補で作る");
    assert.match(applied.copy.pick, /1月2日（土）、1月3日（日）、1月9日（土）、1月10日（日）が14:00–18:00で入ります。/);
    assert.equal(html.split("/create?template=dosokai").length - 1, 2);
    assert.equal(html.includes("/create?template=reunion"), false);
    assert.deepEqual(faq, [
      "出欠だけ分かれば十分です。",
      "クラスのグループLINEに流してよいですか？",
      "料金はかかりますか？",
      "正月の同窓会はいつがいい？",
      "成人式の同窓会の日程はどう決める？",
    ]);
    assert.match(html, /2027年は1月2日（土）と1月3日（日）が、その終わりの日です。/);
    assert.match(html, /その前の1月9日（土）と1月10日（日）を候補にして聞いてください。/);
    assert.equal(html.includes("割"), false);
  });

  it("names 2028 from February and does not pretend those January days are prefilled", () => {
    // Arrange
    const base = occasionCopy("reunion", "ja");
    assert.ok(base);

    // Act
    const applied = withDosokaiSeason(base, FEBRUARY);
    const html = renderToStaticMarkup(
      createElement(OccasionPageView, { slug: "dosokai", locale: "ja", now: FEBRUARY }),
    );
    const meta = occasionPageMetadata("dosokai", "ja", FEBRUARY);
    const near = withDosokaiSeason(base, JUNE_NEAR);
    const far = withDosokaiSeason(base, JUNE_FAR);

    // Assert
    assert.equal(applied.season.year, 2028);
    assert.equal(applied.season.filledDays, null);
    assert.equal(applied.season.newYearsDay.iso, "2028-01-01");
    assert.equal(applied.season.newYearsDay.weekdayLabel, "土");
    assert.match(applied.copy.htmlTitle, /2028年の年末年始・正月・成人式はいつ？/);
    assert.match(applied.copy.htmlTitle, /同窓会・クラス会の日程調整/);
    assert.equal(applied.copy.pick, base.pick);
    assert.equal(
      meta.title && typeof meta.title === "object" && "absolute" in meta.title
        ? meta.title.absolute
        : "",
      applied.copy.htmlTitle,
    );
    assert.match(html, /<h2[^>]*>年末年始・成人の日の同窓会はいつ？<\/h2>/);
    assert.match(html, /元日は1月1日（土）です。/);
    assert.match(html, /今の時期に作ると、次の土曜の午後が入ります。/);
    assert.equal(html.includes("正月と成人の日の候補で作る"), false);
    assert.equal(dosokaiCreateLabel(applied.season, "この内容で作る"), "この内容で作る");
    assert.equal(html.split("/create?template=dosokai").length - 1, 2);
    assert.deepEqual(
      near.season.filledDays?.map((day) => day.iso),
      ["2028-01-02", "2028-01-03", "2028-01-08", "2028-01-09"],
    );
    assert.equal(far.season.filledDays, null);
    assert.equal(far.copy.pick, base.pick);
  });

  it("leaves 新年会, the home chips, and the English and Korean reunion pages alone", () => {
    // Arrange / Act
    const shinnenkai = renderToStaticMarkup(
      createElement(OccasionPageView, { slug: "shinnenkai", locale: "ja", now: DECEMBER }),
    );
    const english = renderToStaticMarkup(
      createElement(OccasionPageView, { slug: "friends-reunion", locale: "en", now: DECEMBER }),
    );
    const korean = renderToStaticMarkup(
      createElement(OccasionPageView, { slug: "dongchanghoe", locale: "ko", now: DECEMBER }),
    );
    const meeting = renderToStaticMarkup(
      createElement(OccasionPageView, { slug: "meeting", locale: "ja", now: DECEMBER }),
    );
    const englishMeta = occasionPageMetadata("friends-reunion", "en", DECEMBER);
    const koreanMeta = occasionPageMetadata("dongchanghoe", "ko", DECEMBER);
    const chips = templateQuickStart("ja", DECEMBER);
    const reunion = resolveOccasionTemplate("reunion", "ja", DECEMBER, "Asia/Tokyo");
    const dosokai = resolveOccasionTemplate("dosokai", "ja", DECEMBER, "Asia/Tokyo");
    const later = resolveOccasionTemplate("dosokai", "ja", FEBRUARY, "Asia/Tokyo");
    const tokyoEvening = resolveOccasionTemplate(
      "dosokai",
      "ja",
      new Date("2027-01-02T20:00:00Z"),
      "Asia/Tokyo",
    );
    const newYorkAfternoon = resolveOccasionTemplate(
      "dosokai",
      "ja",
      new Date("2027-01-02T20:00:00Z"),
      "America/New_York",
    );

    // Assert
    assert.match(shinnenkai, /<h2[^>]*>2027年の新年会はいつ？<\/h2>/);
    assert.equal(shinnenkai.includes("年末年始・成人の日の同窓会はいつ"), false);
    assert.equal(shinnenkai.split("/create?template=shinnenkai").length - 1, 2);
    assert.equal(shinnenkai.includes("template=dosokai"), false);
    assert.equal(english.includes("年末年始"), false);
    assert.match(english, /href="\/en\/create\?template=reunion"/);
    assert.equal(english.includes("template=dosokai"), false);
    assert.equal(korean.includes("年末年始"), false);
    assert.match(korean, /href="\/ko\/create\?template=reunion"/);
    assert.equal(meeting.includes("年末年始・成人の日の同窓会はいつ"), false);
    assert.equal(
      englishMeta.title && typeof englishMeta.title === "object" && "absolute" in englishMeta.title
        ? englishMeta.title.absolute
        : "",
      "Reunion scheduling — find a time friends can meet | Autoki",
    );
    assert.equal(
      koreanMeta.title && typeof koreanMeta.title === "object" && "absolute" in koreanMeta.title
        ? koreanMeta.title.absolute
        : "",
      "동창회 날짜 정하기 — 주말 일정 조율, 가입 없이 | Autoki",
    );
    assert.equal(
      chips.some((chip) => chip.id === "dosokai"),
      false,
    );
    assert.equal(
      chips.some((chip) => chip.id === "reunion"),
      true,
    );
    assert.ok(reunion);
    assert.deepEqual(reunion.specificDays, ["2026-12-19", "2026-12-26", "2027-01-02", "2027-01-09"]);
    assert.equal(reunion.formTitle, "同窓会");
    assert.equal(reunion.timeStartMinutes, 14 * 60);
    assert.equal(reunion.timeEndMinutes, 18 * 60);
    assert.ok(dosokai);
    assert.equal(dosokai.id, "reunion");
    assert.equal(dosokai.formTitle, "同窓会");
    assert.deepEqual(dosokai.specificDays, ["2027-01-02", "2027-01-03", "2027-01-09", "2027-01-10"]);
    assert.equal(dosokai.timeStartMinutes, 14 * 60);
    assert.ok(later);
    assert.deepEqual(later.specificDays, ["2027-02-06", "2027-02-13", "2027-02-20", "2027-02-27"]);
    assert.deepEqual(tokyoEvening?.specificDays, ["2027-01-03", "2027-01-09", "2027-01-10"]);
    assert.deepEqual(newYorkAfternoon?.specificDays, [
      "2027-01-02",
      "2027-01-03",
      "2027-01-09",
      "2027-01-10",
    ]);
    assert.equal(parseCreatePrefill("template=dosokai").template, "dosokai");
    assert.equal(parseCreatePrefill("template=reunion").template, "reunion");
    assert.equal(parseCreatePrefill("template=not-a-real-plan").template, null);
  });

  it("opens /create?template=dosokai with those days and leaves template=reunion on Saturdays", () => {
    // Arrange
    const dosokai = resolveOccasionTemplate("dosokai", "ja", new Date(), "Asia/Tokyo");
    const reunion = resolveOccasionTemplate("reunion", "ja", new Date(), "Asia/Tokyo");
    assert.ok(dosokai);
    assert.ok(reunion);

    // Act
    const dosokaiHtml = renderForm(<CreateEventForm search="template=dosokai" />);
    const reunionHtml = renderForm(<CreateEventForm search="template=reunion" />);
    const blankHtml = renderForm(<CreateEventForm search="" />);

    // Assert
    assert.deepEqual(dayChips(dosokaiHtml), dosokai.specificDays);
    assert.match(dosokaiHtml, /value="同窓会"/);
    assert.equal(dosokaiHtml.includes("template_chip_create"), false);
    assert.deepEqual(dayChips(reunionHtml), reunion.specificDays);
    assert.match(reunionHtml, /value="同窓会"/);
    assert.equal(blankHtml.includes('value="同窓会"'), false);
  });
});

function renderForm(node: ReactNode): string {
  return renderToStaticMarkup(
    <AppRouterContext.Provider value={router as never}>
      <I18nProvider locale="ja">{node}</I18nProvider>
    </AppRouterContext.Provider>,
  );
}

function dayChips(html: string): string[] {
  const days: string[] = [];
  for (const match of html.matchAll(/data-day="(\d{4}-\d{2}-\d{2})"/g)) {
    days.push(match[1] as string);
  }
  return days;
}

function faqQuestions(html: string): string[] {
  const raw = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1] ?? "";
  const json = JSON.parse(raw.replaceAll("\\u003c", "<")) as {
    "@graph": Array<{ "@type": string; mainEntity?: Array<{ name: string }> }>;
  };
  const page = json["@graph"].find((item) => item["@type"] === "FAQPage");
  return page?.mainEntity?.map((question) => question.name) ?? [];
}
