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
  props: {
    latestBlog?: ReturnType<typeof latestHomePost>;
    blogPattern?: "a" | "b" | "c" | null;
  } = {},
): string {
  return renderToStaticMarkup(
    <I18nProvider locale={locale}>
      <HomePage {...props} />
    </I18nProvider>,
  );
}

describe("home latest diary layouts", () => {
  beforeEach(async () => {
    setDbClientForTests(createClient({ url: ":memory:" }));
    await ensureDb();
  });

  afterEach(() => {
    resetDbForTests();
  });

  it("keeps the create button and hides the diary when no pattern is set", () => {
    // Arrange
    const latest = latestHomePost("ja");
    assert.ok(latest);

    // Act
    const html = renderHome("ja", { latestBlog: latest, blogPattern: null });

    // Assert
    assert.match(html, /無料で始める/);
    assert.equal(html.includes("data-home-blog-pattern"), false);
    assert.equal(html.includes(latest.title), false);
  });

  it("shows pattern A as a quiet dated title link under the chips", () => {
    // Arrange
    const latest = latestHomePost("ja");
    assert.ok(latest);

    // Act
    const html = renderHome("ja", { latestBlog: latest, blogPattern: "a" });
    const createAt = html.indexOf('data-cta-placement="hero_create"');
    const teaserAt = html.indexOf('data-home-blog-pattern="a"');

    // Assert
    assert.ok(createAt >= 0 && teaserAt > createAt);
    assert.match(html, new RegExp(`href="${latest.href}"`));
    assert.match(html, new RegExp(latest.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.equal(html.includes(latest.description), false);
    assert.match(html, /無料で始める/);
  });

  it("shows pattern B as a diary card with the excerpt and a read link", () => {
    // Arrange
    const latest = latestHomePost("ja");
    assert.ok(latest);

    // Act
    const html = renderHome("ja", { latestBlog: latest, blogPattern: "b" });
    const heroEnd = html.indexOf("できること");
    const teaserAt = html.indexOf('data-home-blog-pattern="b"');

    // Assert
    assert.ok(teaserAt >= 0 && heroEnd > teaserAt);
    assert.match(html, new RegExp(`href="${latest.href}"`));
    assert.match(html, /記事を読む/);
    assert.match(html, new RegExp(latest.description.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.match(html, /無料で始める/);
  });

  it("shows pattern C as a dated band after the three-step story", () => {
    // Arrange
    const latest = latestHomePost("ja");
    assert.ok(latest);

    // Act
    const html = renderHome("ja", { latestBlog: latest, blogPattern: "c" });
    const stepsAt = html.indexOf("3ステップで完了");
    const teaserAt = html.indexOf('data-home-blog-pattern="c"');

    // Assert
    assert.ok(stepsAt >= 0 && teaserAt > stepsAt);
    assert.match(html, new RegExp(`href="${latest.href}"`));
    assert.match(html, /今日の日記/);
    assert.match(html, /無料で始める/);
  });

  it("hides every layout on Korean even when a pattern is requested", () => {
    // Arrange / Act
    const html = renderHome("ko", { latestBlog: latestHomePost("ko"), blogPattern: "b" });

    // Assert
    assert.equal(html.includes("data-home-blog-pattern"), false);
    assert.match(html, /무료로 시작/);
  });

  it("renders the English newest post on /en when pattern B is requested", async () => {
    // Arrange
    const latest = latestHomePost("en");
    assert.ok(latest);

    // Act
    const html = renderToStaticMarkup(
      <I18nProvider locale="en">
        {await EnglishHome({ searchParams: Promise.resolve({ blogPattern: "b" }) })}
      </I18nProvider>,
    );

    // Assert
    assert.match(html, /data-home-blog-pattern="b"/);
    assert.match(html, new RegExp(`href="${latest.href}"`));
    assert.match(html, /Read today(&#x27;|')s post/);
    assert.match(html, new RegExp(latest.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  });

  it("loads the Japanese newest post from the home route query", async () => {
    // Arrange
    const latest = latestHomePost("ja");
    assert.ok(latest);

    // Act
    const html = renderToStaticMarkup(
      <I18nProvider locale="ja">
        {await LocaleHomePage({
          params: Promise.resolve({ locale: "ja" }),
          searchParams: Promise.resolve({ blogPattern: "a" }),
        })}
      </I18nProvider>,
    );

    // Assert
    assert.match(html, /data-home-blog-pattern="a"/);
    assert.match(html, new RegExp(`href="${latest.href}"`));
  });

  it("leaves Japanese and Korean home unchanged without the comparison query", async () => {
    // Arrange / Act
    const ja = renderToStaticMarkup(
      <I18nProvider locale="ja">{await JapaneseHome()}</I18nProvider>,
    );
    const ko = renderToStaticMarkup(
      <I18nProvider locale="ko">
        {await KoreanHome({ searchParams: Promise.resolve({ blogPattern: "c" }) })}
      </I18nProvider>,
    );

    // Assert
    assert.equal(ja.includes("data-home-blog-pattern"), false);
    assert.equal(ko.includes("data-home-blog-pattern"), false);
  });
});
