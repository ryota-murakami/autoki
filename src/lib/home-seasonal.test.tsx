import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { HomePage } from "@/components/home-page";
import { OccasionIndexView } from "@/components/occasion-index-view";
import { OccasionPageView } from "@/components/occasion-page-view";
import type { EnglishHomeSeason } from "@/lib/home-season";
import type { Locale } from "@/lib/i18n/messages";
import { I18nProvider } from "@/lib/i18n/provider";
import { occasionIndexCopy } from "@/lib/occasions/copy";
import { occasionPageMetadata } from "@/lib/occasions/metadata";
import { KO_OG_IMAGE_PATH } from "@/lib/site";

function renderHome(locale: Locale, season?: EnglishHomeSeason, now?: Date): string {
  return renderToStaticMarkup(
    <I18nProvider locale={locale}>
      <HomePage season={season} englishSeason={season} now={now} />
    </I18nProvider>,
  );
}

function linkOpeningTag(html: string, placement: string): string {
  const marker = `data-cta-placement="${placement}"`;
  const at = html.indexOf(marker);
  assert.ok(at >= 0, placement);
  return html.slice(html.lastIndexOf("<a ", at), html.indexOf(">", at) + 1);
}

describe("homepage seasonal entry", () => {
  it("shows the 忘年会 card above the generic create button and links the Friday-night guide", () => {
    // Arrange / Act
    const html = renderHome("ja");
    const seasonalAt = html.indexOf('data-cta-placement="seasonal_bonenkai"');
    const createAt = html.indexOf('data-cta-placement="hero_create"');
    const demoAt = html.indexOf('data-cta-placement="hero_demo"');

    // Assert
    assert.match(html, /12月の金曜夜は、もう入っています/);
    assert.match(html, /タップひとつで、誰が空いているか集め始められます。/);
    assert.match(html, /忘年会ではじめる/);
    assert.match(linkOpeningTag(html, "seasonal_bonenkai"), /href="\/tsukaikata\/bonenkai"/);
    assert.match(linkOpeningTag(html, "hero_create"), /href="\/create"/);
    assert.match(html, /無料で始める/);
    assert.match(linkOpeningTag(html, "hero_demo"), /href="\/demo"/);
    assert.match(html, /回答画面を試してみる/);
    assert.ok(seasonalAt >= 0 && createAt > seasonalAt && demoAt > createAt);
  });

  it("shows the Friendsgiving card through Thanksgiving without removing Start for free", () => {
    // Arrange / Act
    const html = renderHome("en", "friendsgiving");
    const seasonalAt = html.indexOf('data-cta-placement="seasonal_friendsgiving"');
    const createAt = html.indexOf('data-cta-placement="hero_create"');

    // Assert
    assert.match(html, /Friendsgiving/);
    assert.match(html, /Find a time for Friendsgiving/);
    assert.match(html, /Share a few dates and see when everyone&#x27;s free\. No sign-up\./);
    assert.match(html, /Plan Friendsgiving/);
    assert.match(
      linkOpeningTag(html, "seasonal_friendsgiving"),
      /href="\/en\/use-cases\/friendsgiving"/,
    );
    assert.match(linkOpeningTag(html, "hero_create"), /href="\/en\/create"/);
    assert.match(html, /Start for free/);
    assert.equal(html.includes("seasonal_holiday_party"), false);
    assert.equal(html.includes("seasonal_bonenkai"), false);
    assert.equal(html.includes("two weeks"), false);
    assert.ok(seasonalAt >= 0 && createAt > seasonalAt);
  });

  it("shows the holiday-party card after Thanksgiving without removing Start for free", () => {
    // Arrange / Act
    const html = renderHome("en", "year-end");
    const seasonalAt = html.indexOf('data-cta-placement="seasonal_holiday_party"');
    const createAt = html.indexOf('data-cta-placement="hero_create"');

    // Assert
    assert.match(html, /Holiday or office party/);
    assert.match(html, /December Friday evenings are already filled in/);
    assert.match(html, /One tap and you start collecting who&#x27;s free\./);
    assert.match(html, /Start with these evenings/);
    assert.match(
      linkOpeningTag(html, "seasonal_holiday_party"),
      /href="\/en\/use-cases\/holiday-party"/,
    );
    assert.match(linkOpeningTag(html, "hero_create"), /href="\/en\/create"/);
    assert.match(html, /Start for free/);
    assert.match(linkOpeningTag(html, "hero_demo"), /href="\/en\/demo"/);
    assert.match(html, /Try the answer screen/);
    assert.equal(html.includes("seasonal_bonenkai"), false);
    assert.equal(html.includes("seasonal_friendsgiving"), false);
    assert.equal(html.includes("/tsukaikata/bonenkai"), false);
    assert.ok(seasonalAt >= 0 && createAt > seasonalAt);
  });

  it("keeps the 忘年会 card when an English season is passed in", () => {
    // Arrange / Act
    const html = renderHome("ja", "friendsgiving");

    // Assert
    assert.match(linkOpeningTag(html, "seasonal_bonenkai"), /href="\/tsukaikata\/bonenkai"/);
    assert.equal(html.includes("seasonal_friendsgiving"), false);
    assert.equal(html.includes("/en/use-cases/friendsgiving"), false);
  });

  it("opens the New Year guides from December 21 in Japanese, English, and Korean", () => {
    // Arrange / Act
    const lateDecember = new Date("2026-12-27T03:00:00.000Z");
    const ja = renderHome("ja", "new-year", lateDecember);
    const en = renderHome("en", "new-year", lateDecember);
    const ko = renderHome("ko", "new-year", lateDecember);

    // Assert — the year-end card is gone, and each language opens its own guide
    assert.match(ja, /1月の金曜夜は、もう入っています/);
    assert.match(ja, /新年会ではじめる/);
    assert.match(linkOpeningTag(ja, "seasonal_shinnenkai"), /href="\/tsukaikata\/shinnenkai"/);
    assert.equal(ja.includes("忘年会"), false);
    assert.match(en, /New Year party/);
    assert.match(en, /January Friday evenings are already filled in/);
    assert.match(
      linkOpeningTag(en, "seasonal_new_year_party"),
      /href="\/en\/use-cases\/new-year-party"/,
    );
    assert.equal(en.includes("Holiday party"), false);
    assert.equal(en.includes("Holiday or office party"), false);
    assert.match(ko, /신년회/);
    assert.match(ko, /1월 금요일 저녁이 이미 들어 있습니다/);
    assert.match(linkOpeningTag(ko, "seasonal_shinnenkai"), /href="\/ko\/use-cases\/sinnyeonhoe"/);
    assert.equal(ko.includes("송년회"), false);
  });
});

describe("Japanese use-case label", () => {
  it("uses 場面ごとの使い方 on the footer, the index, and the breadcrumb", () => {
    // Arrange / Act
    const home = renderHome("ja");
    const index = renderToStaticMarkup(<OccasionIndexView locale="ja" />);
    const article = renderToStaticMarkup(<OccasionPageView slug="bonenkai" locale="ja" />);

    // Assert — one name, and the seasonal card is still the 忘年会 guide
    assert.match(home, /場面ごとの使い方/);
    assert.match(home, /忘年会ではじめる/);
    assert.equal(home.includes("集まり別"), false);
    assert.equal(home.includes("場面ごとの日程調整"), false);
    assert.match(index, /<h1[^>]*>場面ごとの使い方<\/h1>/);
    assert.equal(index.includes("(English)"), false);
    assert.match(occasionIndexCopy("ja").htmlTitle, /^場面ごとの使い方 — 忘年会/);
    assert.equal(index.includes("集まり別"), false);
    assert.match(article, /場面ごとの使い方/);
    assert.equal(article.includes(">使い方<"), false);
    assert.match(article, /近い集まり/);
    assert.equal(article.split("template=bonenkai").length - 1, 1);
  });

  it("links the holiday-party guide to the New Year party and keeps one template button", () => {
    // Arrange / Act
    const html = renderToStaticMarkup(
      <OccasionPageView slug="holiday-party" locale="en" />,
    );

    // Assert — 新年会 now has an English page, so Related is no longer empty
    assert.match(html, />Related</);
    assert.match(html, /href="\/en\/use-cases\/new-year-party"/);
    assert.equal(html.split("Start with this template").length - 1, 1);
    assert.match(html, /href="\/en\/create\?template=bonenkai"/);
  });
});

describe("Korean use-case pages", () => {
  it("opens the 송년회 guide from the homepage and lists the Korean guides in the footer", () => {
    // Arrange / Act — an English season must not send /ko to the English article
    const html = renderHome("ko", "friendsgiving");

    // Assert
    assert.match(html, /송년회나 팀 회식/);
    assert.match(html, /12월 금요일 저녁이 이미 들어 있습니다/);
    assert.match(linkOpeningTag(html, "seasonal_bonenkai"), /href="\/ko\/use-cases\/songnyeonhoe"/);
    assert.match(linkOpeningTag(html, "hero_create"), /href="\/ko\/create"/);
    assert.match(html, /무료로 시작/);
    assert.match(html, /href="\/ko\/use-cases"/);
    assert.match(html, /href="\/ko\/alternatives"/);
    assert.equal(html.includes("/en/alternatives"), false);
    assert.match(html, /모든 안내 보기/);
    assert.match(html, /동아리·스터디/);
    assert.match(html, /한일 모임/);
    assert.equal(html.includes("seasonal_friendsgiving"), false);
    assert.equal(html.includes("/en/use-cases"), false);
    assert.equal(html.includes("/tsukaikata"), false);
  });

  it("links each Korean guide to a prefilled /ko/create form", () => {
    // Arrange
    const index = renderToStaticMarkup(<OccasionIndexView locale="ko" />);
    const article = renderToStaticMarkup(
      <OccasionPageView slug="songnyeonhoe" locale="ko" />,
    );
    const study = renderToStaticMarkup(<OccasionPageView slug="dongari" locale="ko" />);
    const joint = renderToStaticMarkup(<OccasionPageView slug="hanil" locale="ko" />);

    // Assert
    assert.match(index, /<h1[^>]*>모임 날짜 정하기<\/h1>/);
    assert.match(index, /href="\/ko\/use-cases\/yeohaeng"/);
    assert.match(index, /href="\/ko\/create"/);
    assert.match(index, /href="\/ko\/alternatives"/);
    assert.match(index, /다른 도구와 비교/);
    assert.equal(index.includes("(English)"), false);
    assert.equal(index.includes("/en/alternatives"), false);
    assert.match(article, /<h1[^>]*>송년회 날짜 정하기<\/h1>/);
    assert.match(article, /href="\/ko\/create\?template=bonenkai"/);
    assert.match(article, /가능, 미정, 불가/);
    assert.match(article, /href="\/ko\/use-cases"/);
    assert.equal(article.includes("/hikaku/"), false);
    assert.equal(article.includes("/en/alternatives/"), false);
    assert.match(study, /href="\/ko\/create\?template=club"/);
    assert.match(study, /href="\/ko\/alternatives\/when2meet"/);
    assert.match(study, /다른 도구와 비교/);
    assert.match(study, /스터디/);
    assert.match(joint, /href="\/ko\/create\?template=hanil"/);
    assert.match(joint, /저녁 7시는 양쪽 다 저녁 7시/);
    assert.equal(joint.includes("항공권도 잡아 주나요?"), true);
  });

  it("sets Korean canonical, hreflang, and the shared Korean social image", () => {
    // Arrange / Act
    const page = occasionPageMetadata("songnyeonhoe", "ko");
    const onlyKorean = occasionPageMetadata("hanil", "ko");
    const index = occasionIndexCopy("ko");

    // Assert
    assert.equal(index.h1, "모임 날짜 정하기");
    assert.equal(
      page.title && typeof page.title === "object" && "absolute" in page.title
        ? page.title.absolute
        : "",
      "송년회 날짜 정하기 — 되는 저녁을 모아 날짜를 정합니다 | Autoki",
    );
    assert.match(page.description ?? "", /일정 조율/);
    assert.equal(page.alternates?.canonical, "/ko/use-cases/songnyeonhoe");
    assert.equal(page.alternates?.languages?.ja, "/tsukaikata/bonenkai");
    assert.equal(page.alternates?.languages?.en, "/en/use-cases/holiday-party");
    assert.equal(page.alternates?.languages?.ko, "/ko/use-cases/songnyeonhoe");
    assert.equal(page.alternates?.languages?.["x-default"], "/tsukaikata/bonenkai");
    assert.equal(page.openGraph?.locale, "ko_KR");
    assert.match(JSON.stringify(page.openGraph?.images), new RegExp(KO_OG_IMAGE_PATH));
    assert.equal(onlyKorean.alternates?.canonical, "/ko/use-cases/hanil");
    assert.equal(onlyKorean.alternates?.languages?.ja, undefined);
    assert.equal(onlyKorean.alternates?.languages?.ko, "/ko/use-cases/hanil");
    assert.equal(onlyKorean.alternates?.languages?.["x-default"], "/ko/use-cases/hanil");
  });
});

describe("Japanese hero wrap", () => {
  it("keeps 集めて、 in one phrase so a phone cannot orphan て、", () => {
    // Arrange / Act
    const html = renderHome("ja");

    // Assert
    assert.match(html, /<span class="inline-block">みんなの<\/span>/);
    assert.match(html, /<span class="inline-block">空き時間を<\/span>/);
    assert.match(html, /<span class="inline-block">集めて、<\/span>/);
    assert.equal(html.includes(">て、"), false);
  });
});
