import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "vitest";
import { createClient } from "@libsql/client";
import { renderToStaticMarkup } from "react-dom/server";
import { HomePage } from "@/components/home-page";
import { latestHomePost } from "@/lib/blog/home-latest";
import { ensureDb, resetDbForTests, setDbClientForTests } from "@/lib/db";
import type { Locale } from "@/lib/i18n/messages";
import { I18nProvider } from "@/lib/i18n/provider";
import JapaneseHome from "@/app/_pages/ja/page";
import EnglishHome from "@/app/_pages/en/page";
import KoreanHome from "@/app/_pages/ko/page";
import LocaleHomePage from "@/app/[locale]/page";

function renderHome(
  locale: Locale,
  latestBlog?: ReturnType<typeof latestHomePost>,
): string {
  return renderToStaticMarkup(
    <I18nProvider locale={locale}>
      <HomePage latestBlog={latestBlog} />
    </I18nProvider>,
  );
}

describe("home latest diary card", () => {
  beforeEach(async () => {
    setDbClientForTests(createClient({ url: ":memory:" }));
    await ensureDb();
  });

  afterEach(() => {
    resetDbForTests();
  });

  it("keeps the create button and hides the diary when the page omits a post", () => {
    // Arrange
    const latest = latestHomePost("ja");
    assert.ok(latest);

    // Act
    const html = renderHome("ja");

    // Assert
    assert.match(html, /無料で始める/);
    assert.equal(html.includes("data-home-blog-teaser"), false);
    assert.equal(html.includes(latest.title), false);
  });

  it("shows the newest Japanese post as a diary card under the hero", () => {
    // Arrange
    const latest = latestHomePost("ja");
    assert.ok(latest);

    // Act
    const html = renderHome("ja", latest);
    const createAt = html.indexOf('data-cta-placement="hero_create"');
    const teaserAt = html.indexOf("data-home-blog-teaser");
    const featuresAt = html.indexOf("できること");

    // Assert
    assert.ok(createAt >= 0 && teaserAt > createAt && featuresAt > teaserAt);
    assert.match(html, new RegExp(`href="${latest.href}"`));
    assert.match(html, /aria-labelledby="home-blog-title"/);
    assert.match(html, /記事を読む/);
    assert.match(html, new RegExp(latest.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.match(html, new RegExp(latest.description.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.match(html, /無料で始める/);
  });

  it("hides the diary card on Korean because that language has no diary", () => {
    // Arrange / Act
    const html = renderHome("ko", latestHomePost("ko"));

    // Assert
    assert.equal(html.includes("data-home-blog-teaser"), false);
    assert.match(html, /무료로 시작/);
  });

  it("renders the English newest post on /en", async () => {
    // Arrange
    const latest = latestHomePost("en");
    assert.ok(latest);

    // Act
    const html = renderToStaticMarkup(
      <I18nProvider locale="en">{await EnglishHome()}</I18nProvider>,
    );

    // Assert
    assert.match(html, /data-home-blog-teaser/);
    assert.match(html, new RegExp(`href="${latest.href}"`));
    assert.match(html, /Read the latest post/);
    assert.match(html, new RegExp(latest.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  });

  it("loads the Japanese newest post from the home route", async () => {
    // Arrange
    const latest = latestHomePost("ja");
    assert.ok(latest);

    // Act
    const html = renderToStaticMarkup(
      <I18nProvider locale="ja">
        {await LocaleHomePage({ params: Promise.resolve({ locale: "ja" }) })}
      </I18nProvider>,
    );

    // Assert
    assert.match(html, /data-home-blog-teaser/);
    assert.match(html, new RegExp(`href="${latest.href}"`));
  });

  it("keeps the Korean home free of a diary card", async () => {
    // Arrange / Act
    const ja = renderToStaticMarkup(
      <I18nProvider locale="ja">{await JapaneseHome()}</I18nProvider>,
    );
    const ko = renderToStaticMarkup(
      <I18nProvider locale="ko">{await KoreanHome()}</I18nProvider>,
    );

    // Assert
    assert.match(ja, /data-home-blog-teaser/);
    assert.equal(ko.includes("data-home-blog-teaser"), false);
  });
});
