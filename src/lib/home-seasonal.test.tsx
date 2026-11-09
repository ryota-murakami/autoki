import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { HomePage } from "@/components/home-page";
import { OccasionIndexView } from "@/components/occasion-index-view";
import { OccasionPageView } from "@/components/occasion-page-view";
import type { EnglishHomeSeason } from "@/lib/home-season";
import { I18nProvider } from "@/lib/i18n/provider";
import { occasionIndexCopy } from "@/lib/occasions/copy";

function renderHome(locale: "ja" | "en", englishSeason?: EnglishHomeSeason): string {
  return renderToStaticMarkup(
    <I18nProvider locale={locale}>
      <HomePage englishSeason={englishSeason} />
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
    const html = renderHome("en", "holiday-party");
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
    assert.match(occasionIndexCopy("ja").htmlTitle, /^場面ごとの使い方 — 忘年会/);
    assert.equal(index.includes("集まり別"), false);
    assert.match(article, /場面ごとの使い方/);
    assert.equal(article.includes(">使い方<"), false);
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
