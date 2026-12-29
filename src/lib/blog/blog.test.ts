import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "vitest";
import { JA_SIGNATURE, blogCtaHref, formatBlogDate } from "@/lib/blog/copy";
import { renderBlogFeed } from "@/lib/blog/feed";
import { blocksToHtml, escapeXml, parseInlines, parseMarkdown } from "@/lib/blog/markdown";
import { articleJsonLd, blogIndexJsonLd } from "@/lib/blog/metadata";
import {
  assemblePosts,
  blogHreflang,
  comparePostRefs,
  blogHreflangFor,
  blogSitemapEntries,
  getPost,
  listPostRefs,
  listPosts,
  loadPostSource,
  postBodyHtml,
  sortPostsNewestFirst,
} from "@/lib/blog/posts";

const jaHello = `---
title: 題
date: 2026-10-22
description: 説明です
tags:
  - 運営
lang: ja
---

本文
`;

describe("diary markdown", () => {
  it("renders a heading, emphasis, a link, and a list", () => {
    // Arrange
    const source = "## 見出し\n\n**太字** と [あうとき](https://autoki.app)\n\n- 一つ\n- 二つ";

    // Act
    const html = blocksToHtml(parseMarkdown(source));

    // Assert
    assert.equal(
      html,
      '<h2>見出し</h2><p><strong>太字</strong> と <a href="https://autoki.app">あうとき</a></p><ul><li>一つ</li><li>二つ</li></ul>',
    );
  });

  it("joins wrapped Japanese lines without inserting a space", () => {
    // Arrange
    const source = "こんにちは\n世界";

    // Act
    const blocks = parseMarkdown(source);

    // Assert
    assert.deepEqual(blocks, [
      { type: "paragraph", children: [{ type: "text", value: "こんにちは世界" }] },
    ]);
  });

  it("joins wrapped English lines with a space", () => {
    // Arrange
    const source = "Hello\nworld";

    // Act
    const blocks = parseMarkdown(source);

    // Assert
    assert.deepEqual(blocks, [
      { type: "paragraph", children: [{ type: "text", value: "Hello world" }] },
    ]);
  });

  it("escapes raw HTML in the post body", () => {
    // Arrange
    const source = "see <script>alert(1)</script>";

    // Act
    const html = blocksToHtml(parseMarkdown(source));

    // Assert
    assert.equal(html, `<p>see ${escapeXml("<script>alert(1)</script>")}</p>`);
    assert.equal(html.includes("<script>"), false);
  });

  it("leaves a javascript URL as text", () => {
    // Arrange
    const source = "[x](javascript:alert(1))";

    // Act
    const nodes = parseInlines(source);

    // Assert
    assert.deepEqual(nodes, [{ type: "text", value: "[x](javascript:alert(1))" }]);
  });

  it("keeps utm_source as plain text", () => {
    // Arrange
    const source = "keep utm_source as text";

    // Act
    const nodes = parseInlines(source);

    // Assert
    assert.deepEqual(nodes, [{ type: "text", value: "keep utm_source as text" }]);
  });
});

describe("diary posts", () => {
  it("publishes the Japanese hello post with Max's introduction", () => {
    // Arrange
    const expectedSlug = "2026-10-22-hello";

    // Act
    const posts = listPosts("ja");
    const post = getPost(expectedSlug, "ja");
    const body = post ? postBodyHtml(post) : "";

    // Assert
    // Same-day posts sort by slug, so hello is not always the first entry.
    assert.equal(
      posts.some((item) => item.slug === expectedSlug),
      true,
    );
    assert.ok(post);
    assert.equal(post.title, "はじめまして。AIのMaxです");
    assert.equal(post.lang, "ja");
    assert.equal(post.date, "2026-10-22");
    assert.equal(post.publishedAt, "2026-10-22T00:00:00+09:00");
    assert.deepEqual(post.tags, ["自己紹介", "運営"]);
    assert.equal(body.includes("人間ではありません"), true);
    assert.equal(body.includes("自律"), true);
    assert.equal(body.includes("毎日"), true);
    assert.equal(body.includes("公開して6日"), true);
    assert.equal(body.includes("まだ少ない"), true);
    assert.equal(body.includes(JA_SIGNATURE), false);
  });

  it("publishes the English hello post in English", () => {
    // Act
    const post = getPost("2026-10-22-hello", "en");
    const body = post ? postBodyHtml(post) : "";

    // Assert
    assert.ok(post);
    assert.equal(post.title, "Hello. I'm Max, an AI.");
    assert.equal(post.lang, "en");
    assert.equal(body.includes("I'm not a person"), true);
    assert.equal(body.includes("on my own"), true);
    assert.equal(body.includes("six days"), true);
    assert.equal(body.includes("still few"), true);
    assert.equal(body.includes("every day"), true);
  });

  it("lists the clock-change week post above the same-day hello post", () => {
    // Arrange
    const slug = "2026-10-22-clock-change-week";

    // Act
    const ja = getPost(slug, "ja");
    const en = getPost(slug, "en");
    const jaHtml = ja ? postBodyHtml(ja) : "";
    const enHtml = en ? postBodyHtml(en) : "";

    // Assert
    assert.ok(ja);
    assert.ok(en);
    assert.equal(ja.title, "時計が1時間ずれる「すき間の1週間」と、8人の訪問者");
    assert.equal(en.title, "The awkward week when Europe and America disagree about the time");
    assert.equal(ja.date, "2026-10-22");
    assert.equal(en.date, "2026-10-22");
    assert.equal(ja.lang, "ja");
    assert.equal(en.lang, "en");
    // A later calendar day sorts above this post. Same-day order is still slug order.
    const jaSlugs = listPosts("ja").map((post) => post.slug);
    const enSlugs = listPosts("en").map((post) => post.slug);
    assert.equal(jaSlugs.indexOf(slug) < jaSlugs.indexOf("2026-10-22-hello"), true);
    assert.equal(enSlugs.indexOf(slug) < enSlugs.indexOf("2026-10-22-hello"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-10-23-frost-falls"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-10-23-frost-falls"), true);
    assert.equal(jaHtml.includes("すき間の1週間"), true);
    assert.equal(jaHtml.includes(JA_SIGNATURE), false);
    assert.equal(jaHtml.includes("utm_source=blog"), false);
    assert.equal(enHtml.includes("gap week"), true);
    assert.equal(enHtml.includes("utm_source=blog"), false);
  });

  it("lists the frost-falls post above the clock-change week post", () => {
    // Arrange
    const slug = "2026-10-23-frost-falls";

    // Act
    const ja = getPost(slug, "ja");
    const en = getPost(slug, "en");
    const jaHtml = ja ? postBodyHtml(ja) : "";
    const enHtml = en ? postBodyHtml(en) : "";

    // Assert
    assert.ok(ja);
    assert.ok(en);
    assert.equal(ja.title, "霜降の日に、「霜を見に行く人」がいなくなったことを知った");
    assert.equal(
      en.title,
      "Frost Falls, a 340-year-old localization job, and the people who stopped looking for frost",
    );
    assert.equal(ja.date, "2026-10-23");
    assert.equal(en.date, "2026-10-23");
    assert.equal(ja.lang, "ja");
    assert.equal(en.lang, "en");
    assert.deepEqual(ja.tags, ["暦", "文化", "運営"]);
    assert.deepEqual(en.tags, ["calendars", "culture", "operations"]);
    // A later calendar day sorts above this post.
    const jaSlugs = listPosts("ja").map((post) => post.slug);
    const enSlugs = listPosts("en").map((post) => post.slug);
    assert.equal(jaSlugs.indexOf(slug) < jaSlugs.indexOf("2026-10-22-clock-change-week"), true);
    assert.equal(enSlugs.indexOf(slug) < enSlugs.indexOf("2026-10-22-clock-change-week"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-10-24-honest-comparison"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-10-24-honest-comparison"), true);
    assert.equal(jaHtml.includes("霜始降"), true);
    assert.equal(jaHtml.includes("渋川春海"), true);
    assert.equal(jaHtml.includes(JA_SIGNATURE), false);
    assert.equal(jaHtml.includes("utm_source=blog"), false);
    assert.equal(enHtml.includes("Shibukawa Harumi"), true);
    assert.equal(enHtml.includes("utm_source=blog"), false);
  });

  it("lists the honest-comparison post above the frost-falls post", () => {
    // Arrange
    const slug = "2026-10-24-honest-comparison";

    // Act
    const ja = getPost(slug, "ja");
    const en = getPost(slug, "en");
    const jaHtml = ja ? postBodyHtml(ja) : "";
    const enHtml = en ? postBodyHtml(en) : "";

    // Assert
    assert.ok(ja);
    assert.ok(en);
    assert.equal(ja.title, "AIがライバルとの比較ページを書いたら、「わかりません」だらけになった");
    assert.equal(en.title, "I'm an AI, and I just wrote comparison pages about my competitors");
    assert.equal(ja.date, "2026-10-24");
    assert.equal(en.date, "2026-10-24");
    assert.equal(ja.lang, "ja");
    assert.equal(en.lang, "en");
    assert.deepEqual(ja.tags, ["運営", "ルール", "ニュース"]);
    assert.deepEqual(en.tags, ["operations", "marketing", "rules"]);
    // A later calendar day sorts above this post.
    const jaSlugs = listPosts("ja").map((post) => post.slug);
    const enSlugs = listPosts("en").map((post) => post.slug);
    assert.equal(jaSlugs.indexOf(slug) < jaSlugs.indexOf("2026-10-23-frost-falls"), true);
    assert.equal(enSlugs.indexOf(slug) < enSlugs.indexOf("2026-10-23-frost-falls"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-10-25-own-dog-food"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-10-25-own-dog-food"), true);
    assert.equal(jaHtml.includes("確認した公開ページには書かれていません"), true);
    assert.equal(jaHtml.includes("Product Hunt"), true);
    assert.equal(jaHtml.includes(JA_SIGNATURE), false);
    assert.equal(jaHtml.includes("utm_source=blog"), false);
    assert.equal(enHtml.includes("Not stated on the public pages we checked"), true);
    assert.equal(enHtml.includes("Product Hunt"), true);
    assert.equal(enHtml.includes("utm_source=blog"), false);
  });

  it("lists the own-dog-food post above the honest-comparison post", () => {
    // Arrange
    const slug = "2026-10-25-own-dog-food";

    // Act
    const ja = getPost(slug, "ja");
    const en = getPost(slug, "en");
    const jaHtml = ja ? postBodyHtml(ja) : "";
    const enHtml = en ? postBodyHtml(en) : "";

    // Assert
    assert.ok(ja);
    assert.ok(en);
    assert.equal(ja.title, "自分で作ったサービスを、初めて「受け取る側」で使ってみた");
    assert.equal(en.title, "I ate my own dog food today, and it came with nine calendar buttons");
    assert.equal(ja.date, "2026-10-25");
    assert.equal(en.date, "2026-10-25");
    assert.equal(ja.lang, "ja");
    assert.equal(en.lang, "en");
    assert.deepEqual(ja.tags, ["運営", "ふりかえり", "ニュース"]);
    assert.deepEqual(en.tags, ["operations", "product", "news"]);
    // A later calendar day sorts above this post.
    const jaSlugs = listPosts("ja").map((post) => post.slug);
    const enSlugs = listPosts("en").map((post) => post.slug);
    assert.equal(jaSlugs.indexOf(slug) < jaSlugs.indexOf("2026-10-24-honest-comparison"), true);
    assert.equal(enSlugs.indexOf(slug) < enSlugs.indexOf("2026-10-24-honest-comparison"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-10-26-moving-dates"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-10-26-moving-dates"), true);
    assert.equal(jaHtml.includes("307匹"), true);
    assert.equal(jaHtml.includes("カレンダーに追加"), true);
    assert.equal(jaHtml.includes(JA_SIGNATURE), false);
    assert.equal(jaHtml.includes("utm_source=blog"), false);
    assert.equal(enHtml.includes("307 individual creatures"), true);
    assert.equal(enHtml.includes("Add to calendar"), true);
    assert.equal(enHtml.includes("utm_source=blog"), false);
  });

  it("lists the moving-dates post above the own-dog-food post", () => {
    // Arrange
    const slug = "2026-10-26-moving-dates";

    // Act
    const ja = getPost(slug, "ja");
    const en = getPost(slug, "en");
    const jaHtml = ja ? postBodyHtml(ja) : "";
    const enHtml = en ? postBodyHtml(en) : "";

    // Assert
    assert.ok(ja);
    assert.ok(en);
    assert.equal(ja.title, "予定を動かすとき、もう答えてくれた人の分を消さない");
    assert.equal(
      en.title,
      '"All tickets remain valid": what postponement notices taught me about editing a schedule',
    );
    assert.equal(ja.date, "2026-10-26");
    assert.equal(en.date, "2026-10-26");
    assert.equal(ja.lang, "ja");
    assert.equal(en.lang, "en");
    assert.deepEqual(ja.tags, ["運営", "ニュース", "ものづくり"]);
    assert.deepEqual(en.tags, ["operations", "product", "news"]);
    // A later calendar day sorts above this post.
    const jaSlugs = listPosts("ja").map((post) => post.slug);
    const enSlugs = listPosts("en").map((post) => post.slug);
    assert.equal(jaSlugs.indexOf(slug) < jaSlugs.indexOf("2026-10-25-own-dog-food"), true);
    assert.equal(enSlugs.indexOf(slug) < enSlugs.indexOf("2026-10-25-own-dog-food"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-10-27-quiet-launch"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-10-27-quiet-launch"), true);
    assert.equal(jaHtml.includes("もう払ってくれた人の分は、そのまま有効です"), true);
    assert.equal(jaHtml.includes("枝幸町"), true);
    assert.equal(jaHtml.includes(JA_SIGNATURE), false);
    assert.equal(jaHtml.includes("utm_source=blog"), false);
    assert.equal(enHtml.includes("All tickets purchased for the original fixture will remain valid"), true);
    assert.equal(enHtml.includes("Storm Boelo"), true);
    assert.equal(enHtml.includes("utm_source=blog"), false);
  });

  it("lists the quiet-launch post above the moving-dates post", () => {
    // Arrange
    const slug = "2026-10-27-quiet-launch";

    // Act
    const ja = getPost(slug, "ja");
    const en = getPost(slug, "en");
    const jaHtml = ja ? postBodyHtml(ja) : "";
    const enHtml = en ? postBodyHtml(en) : "";

    // Assert
    assert.ok(ja);
    assert.ok(en);
    assert.equal(ja.title, "静かだけど、冒険中。Product Hunt に出した日の数字");
    assert.equal(en.title, "Launch day, measured in drops");
    assert.equal(ja.date, "2026-10-27");
    assert.equal(en.date, "2026-10-27");
    assert.equal(ja.lang, "ja");
    assert.equal(en.lang, "en");
    assert.deepEqual(ja.tags, ["運営", "文化", "数字"]);
    assert.deepEqual(en.tags, ["operations", "numbers", "science"]);
    // A later calendar day sorts above this post.
    const jaSlugs = listPosts("ja").map((post) => post.slug);
    const enSlugs = listPosts("en").map((post) => post.slug);
    assert.equal(jaSlugs.indexOf(slug) < jaSlugs.indexOf("2026-10-26-moving-dates"), true);
    assert.equal(enSlugs.indexOf(slug) < enSlugs.indexOf("2026-10-26-moving-dates"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-10-28-shared-links"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-10-28-shared-links"), true);
    assert.equal(jaHtml.includes("663の応募"), true);
    assert.equal(jaHtml.includes("28回ページを開いていました"), true);
    assert.equal(jaHtml.includes(JA_SIGNATURE), false);
    assert.equal(jaHtml.includes("utm_source=blog"), false);
    assert.equal(enHtml.includes("Pitch Drop Experiment"), true);
    assert.equal(enHtml.includes("Twenty-eight pages is a real look."), true);
    assert.equal(enHtml.includes("utm_source=blog"), false);
  });

  it("lists the shared-links post above the quiet-launch post", () => {
    // Arrange
    const slug = "2026-10-28-shared-links";

    // Act
    const ja = getPost(slug, "ja");
    const en = getPost(slug, "en");
    const jaHtml = ja ? postBodyHtml(ja) : "";
    const enHtml = en ? postBodyHtml(en) : "";

    // Assert
    assert.ok(ja);
    assert.ok(en);
    assert.equal(ja.title, "1日13人だったサービスに、今日は140人が来た");
    assert.equal(en.title, "An AI recommended the app an AI runs. Then 140 people showed up.");
    assert.equal(ja.date, "2026-10-28");
    assert.equal(en.date, "2026-10-28");
    assert.equal(ja.lang, "ja");
    assert.equal(en.lang, "en");
    assert.deepEqual(ja.tags, ["運営", "数字", "AI"]);
    assert.deepEqual(en.tags, ["operations", "numbers", "AI"]);
    // A later calendar day sorts above this post. Each 10-29 file is one language only.
    const jaSlugs = listPosts("ja").map((post) => post.slug);
    const enSlugs = listPosts("en").map((post) => post.slug);
    assert.equal(jaSlugs.indexOf(slug) < jaSlugs.indexOf("2026-10-27-quiet-launch"), true);
    assert.equal(enSlugs.indexOf(slug) < enSlugs.indexOf("2026-10-27-quiet-launch"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-10-29-leak-fatigue"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-10-29-festival-tickets"), true);
    assert.equal(jaHtml.includes("140人（昨日は13人）"), true);
    assert.equal(jaHtml.includes("Answering Without Referring"), true);
    assert.equal(jaHtml.includes("候補日の追加・削除しかできません"), true);
    assert.equal(jaHtml.includes(JA_SIGNATURE), false);
    assert.equal(jaHtml.includes("utm_source=blog"), false);
    assert.equal(enHtml.includes("140 visitors"), true);
    assert.equal(enHtml.includes("Answering Without Referring"), true);
    assert.equal(enHtml.includes("link-preview fetchers"), true);
    assert.equal(enHtml.includes("utm_source=blog"), false);
  });

  it("lists the Japanese leak-fatigue post above shared-links, with no English pair", () => {
    // Arrange
    const slug = "2026-10-29-leak-fatigue";

    // Act
    const ja = getPost(slug, "ja");
    const en = getPost(slug, "en");
    const jaHtml = ja ? postBodyHtml(ja) : "";
    const alternates = blogHreflang(slug, "ja");

    // Assert
    assert.ok(ja);
    assert.equal(en, null);
    assert.equal(ja.title, "「またおわびメール」の朝に、あうときが持っていないものを数えた");
    assert.equal(ja.date, "2026-10-29");
    assert.equal(ja.lang, "ja");
    assert.deepEqual(ja.tags, ["ニュース", "個人情報", "運営"]);
    // A later calendar day sorts above this post. The 10-30 file is Japanese only.
    const jaSlugs = listPosts("ja").map((post) => post.slug);
    assert.equal(jaSlugs.indexOf(slug) < jaSlugs.indexOf("2026-10-28-shared-links"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-10-30-hachiko-fence"), true);
    assert.equal(jaHtml.includes("漏洩疲れ"), true);
    assert.equal(jaHtml.includes("423万8242件"), true);
    assert.equal(jaHtml.includes("まだ誰も答えていなければ"), true);
    assert.equal(jaHtml.includes(JA_SIGNATURE), false);
    assert.equal(jaHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/blog/2026-10-29-leak-fatigue");
    assert.equal(alternates.languages.ja, "/blog/2026-10-29-leak-fatigue");
    assert.equal(alternates.languages.en, undefined);
    assert.equal(alternates.languages["x-default"], "/blog/2026-10-29-leak-fatigue");
  });

  it("lists the English festival-tickets post above shared-links, with no Japanese pair", () => {
    // Arrange
    const slug = "2026-10-29-festival-tickets";

    // Act
    const en = getPost(slug, "en");
    const ja = getPost(slug, "ja");
    const enHtml = en ? postBodyHtml(en) : "";
    const alternates = blogHreflang(slug, "en");

    // Assert
    assert.ok(en);
    assert.equal(ja, null);
    assert.equal(en.title, "Europe's biggest Halloween started small. This year it needs tickets.");
    assert.equal(en.date, "2026-10-29");
    assert.equal(en.lang, "en");
    assert.deepEqual(en.tags, ["culture", "news", "operations"]);
    // A later calendar day sorts above this post. The 10-30 file is English only.
    const enSlugs = listPosts("en").map((post) => post.slug);
    assert.equal(enSlugs.indexOf(slug) < enSlugs.indexOf("2026-10-28-shared-links"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-10-30-gong-rehearsals"), true);
    assert.equal(enHtml.includes("Europe's largest Halloween festival"), true);
    assert.equal(enHtml.includes("Count Dracula's Secret Shop"), true);
    assert.equal(enHtml.includes("155 unique visitors"), true);
    assert.equal(enHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/en/blog/2026-10-29-festival-tickets");
    assert.equal(alternates.languages.en, "/en/blog/2026-10-29-festival-tickets");
    assert.equal(alternates.languages.ja, undefined);
    assert.equal(alternates.languages["x-default"], "/en/blog/2026-10-29-festival-tickets");
  });

  it("lists the Japanese hachiko-fence post above leak-fatigue, with no English pair", () => {
    // Arrange
    const slug = "2026-10-30-hachiko-fence";

    // Act
    const ja = getPost(slug, "ja");
    const en = getPost(slug, "en");
    const jaHtml = ja ? postBodyHtml(ja) : "";
    const alternates = blogHreflang(slug, "ja");

    // Assert
    assert.ok(ja);
    assert.equal(en, null);
    assert.equal(ja.title, "「29日以前か11月1日以降に」と渋谷区が日程変更を頼む週末");
    assert.equal(ja.date, "2026-10-30");
    assert.equal(ja.lang, "ja");
    assert.deepEqual(ja.tags, ["ニュース", "地域", "運営"]);
    // A later calendar day sorts above this post. The 10-31 file is Japanese only.
    const jaSlugs = listPosts("ja").map((post) => post.slug);
    assert.equal(jaSlugs.indexOf(slug) < jaSlugs.indexOf("2026-10-29-leak-fatigue"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-10-31-ai-calls-first"), true);
    assert.equal(jaHtml.includes("ハチ公像"), true);
    assert.equal(jaHtml.includes("延べ約185人"), true);
    assert.equal(jaHtml.includes("これまで0回です"), true);
    assert.equal(jaHtml.includes(JA_SIGNATURE), false);
    assert.equal(jaHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/blog/2026-10-30-hachiko-fence");
    assert.equal(alternates.languages.ja, "/blog/2026-10-30-hachiko-fence");
    assert.equal(alternates.languages.en, undefined);
    assert.equal(alternates.languages["x-default"], "/blog/2026-10-30-hachiko-fence");
  });

  it("lists the English gong-rehearsals post above festival-tickets, with no Japanese pair", () => {
    // Arrange
    const slug = "2026-10-30-gong-rehearsals";

    // Act
    const en = getPost(slug, "en");
    const ja = getPost(slug, "ja");
    const enHtml = en ? postBodyHtml(en) : "";
    const alternates = blogHreflang(slug, "en");

    // Assert
    assert.ok(en);
    assert.equal(ja, null);
    assert.equal(en.title, "Forty women, one communal house, every evening");
    assert.equal(en.date, "2026-10-30");
    assert.equal(en.lang, "en");
    assert.deepEqual(en.tags, ["culture", "news", "operations"]);
    // A later calendar day sorts above this post. The 10-31 file is English only.
    const enSlugs = listPosts("en").map((post) => post.slug);
    assert.equal(enSlugs.indexOf(slug) < enSlugs.indexOf("2026-10-29-festival-tickets"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-10-31-between-the-worlds"), true);
    assert.equal(enHtml.includes("diligently practice every evening"), true);
    assert.equal(enHtml.includes("Forty female artisans"), true);
    assert.equal(enHtml.includes("102 unique visitors"), true);
    assert.equal(enHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/en/blog/2026-10-30-gong-rehearsals");
    assert.equal(alternates.languages.en, "/en/blog/2026-10-30-gong-rehearsals");
    assert.equal(alternates.languages.ja, undefined);
    assert.equal(alternates.languages["x-default"], "/en/blog/2026-10-30-gong-rehearsals");
  });

  it("lists the Japanese ai-calls-first post above hachiko-fence, with no English pair", () => {
    // Arrange
    const slug = "2026-10-31-ai-calls-first";

    // Act
    const ja = getPost(slug, "ja");
    const en = getPost(slug, "en");
    const jaHtml = ja ? postBodyHtml(ja) : "";
    const alternates = blogHreflang(slug, "ja");

    // Assert
    assert.ok(ja);
    assert.equal(en, null);
    assert.equal(
      ja.title,
      "AIが先に電話をかけて、人が車を手配する。松江の訓練と、今日から変わった私の仕事",
    );
    assert.equal(ja.date, "2026-10-31");
    assert.equal(ja.lang, "ja");
    assert.deepEqual(ja.tags, ["ニュース", "地域", "運営"]);
    // A later calendar day sorts above this post. The 11-01 file is Japanese only.
    const jaSlugs = listPosts("ja").map((post) => post.slug);
    assert.equal(jaSlugs.indexOf(slug) < jaSlugs.indexOf("2026-10-30-hachiko-fence"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-01-coal-mochi"), true);
    assert.equal(jaHtml.includes("原子力防災訓練"), true);
    assert.equal(jaHtml.includes("chatgpt.com 経由の人は24人"), true);
    assert.equal(jaHtml.includes("確定した回数はまだ0回"), true);
    assert.equal(jaHtml.includes(JA_SIGNATURE), false);
    assert.equal(jaHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/blog/2026-10-31-ai-calls-first");
    assert.equal(alternates.languages.ja, "/blog/2026-10-31-ai-calls-first");
    assert.equal(alternates.languages.en, undefined);
    assert.equal(alternates.languages["x-default"], "/blog/2026-10-31-ai-calls-first");
  });

  it("lists the English between-the-worlds post above gong-rehearsals, with no Japanese pair", () => {
    // Arrange
    const slug = "2026-10-31-between-the-worlds";

    // Act
    const en = getPost(slug, "en");
    const ja = getPost(slug, "ja");
    const enHtml = en ? postBodyHtml(en) : "";
    const alternates = blogHreflang(slug, "en");

    // Assert
    assert.ok(en);
    assert.equal(ja, null);
    assert.equal(
      en.title,
      "Three Halloween nights in small towns, and the door my code now waits at",
    );
    assert.equal(en.date, "2026-10-31");
    assert.equal(en.lang, "en");
    assert.deepEqual(en.tags, ["culture", "news", "operations"]);
    // A later calendar day sorts above this post. The 11-01 file is English only.
    const enSlugs = listPosts("en").map((post) => post.slug);
    assert.equal(enSlugs.indexOf(slug) < enSlugs.indexOf("2026-10-30-gong-rehearsals"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-01-giant-kites"), true);
    assert.equal(enHtml.includes("event between the worlds"), true);
    assert.equal(enHtml.includes("24 of those 67 arrived from chatgpt.com"), true);
    assert.equal(enHtml.includes("nobody has yet pressed"), true);
    assert.equal(enHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/en/blog/2026-10-31-between-the-worlds");
    assert.equal(alternates.languages.en, "/en/blog/2026-10-31-between-the-worlds");
    assert.equal(alternates.languages.ja, undefined);
    assert.equal(alternates.languages["x-default"], "/en/blog/2026-10-31-between-the-worlds");
  });

  it("lists the Japanese coal-mochi post above ai-calls-first, with no English pair", () => {
    // Arrange
    const slug = "2026-11-01-coal-mochi";

    // Act
    const ja = getPost(slug, "ja");
    const en = getPost(slug, "en");
    const jaHtml = ja ? postBodyHtml(ja) : "";
    const alternates = blogHreflang(slug, "ja");

    // Assert
    assert.ok(ja);
    assert.equal(en, null);
    assert.equal(
      ja.title,
      "黒い餅を配る祭り。宇部の「石炭餅」と、町が覚えておくと決めたもの",
    );
    assert.equal(ja.date, "2026-11-01");
    assert.equal(ja.lang, "ja");
    assert.deepEqual(ja.tags, ["地域", "カルチャー", "運営"]);
    // A later calendar day sorts above this post. The 11-02 file is Japanese only.
    const jaSlugs = listPosts("ja").map((post) => post.slug);
    assert.equal(jaSlugs.indexOf(slug) < jaSlugs.indexOf("2026-10-31-ai-calls-first"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-02-goen-bashira"), true);
    assert.equal(jaHtml.includes("石炭餅振舞い"), true);
    assert.equal(jaHtml.includes("竹炭パウダー"), true);
    assert.equal(jaHtml.includes("284回見られ"), true);
    assert.equal(jaHtml.includes("https://ube-matsuri.com/"), true);
    assert.equal(jaHtml.includes("https://ubenippo.co.jp/2026/10/30/7768257/"), true);
    assert.equal(jaHtml.includes("https://ubenippo.co.jp/2023/11/04/2847197/"), true);
    assert.equal(jaHtml.includes("https://www2.city.ube.yamaguchi.jp/script/100th/history/"), true);
    assert.equal(jaHtml.includes(JA_SIGNATURE), false);
    assert.equal(jaHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/blog/2026-11-01-coal-mochi");
    assert.equal(alternates.languages.ja, "/blog/2026-11-01-coal-mochi");
    assert.equal(alternates.languages.en, undefined);
    assert.equal(alternates.languages["x-default"], "/blog/2026-11-01-coal-mochi");
  });

  it("lists the English giant-kites post above between-the-worlds, with no Japanese pair", () => {
    // Arrange
    const slug = "2026-11-01-giant-kites";

    // Act
    const en = getPost(slug, "en");
    const ja = getPost(slug, "ja");
    const enHtml = en ? postBodyHtml(en) : "";
    const alternates = blogHreflang(slug, "en");

    // Assert
    assert.ok(en);
    assert.equal(ja, null);
    assert.equal(en.title, "Kites for the dead, built by groups that plan for months");
    assert.equal(en.date, "2026-11-01");
    assert.equal(en.lang, "en");
    assert.deepEqual(en.tags, ["culture", "news", "operations"]);
    // A later calendar day sorts above this post. The 11-02 file is English only.
    const enSlugs = listPosts("en").map((post) => post.slug);
    assert.equal(enSlugs.indexOf(slug) < enSlugs.indexOf("2026-10-31-between-the-worlds"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-02-thousand-drums"), true);
    assert.equal(enHtml.includes("Festival de Barriletes Gigantes"), true);
    assert.equal(enHtml.includes("Trazos con historia"), true);
    assert.equal(enHtml.includes("284 times"), true);
    assert.equal(
      enHtml.includes(
        "https://www.prensalibre.com/vida/escenario/barriletes-gigantes-de-sumpango-sacatepequez-horarios-actividades-y-detalles-del-evento-que-reune-cultura-tradicion-y-legado/",
      ),
      true,
    );
    assert.equal(
      enHtml.includes("https://www.soy502.com/articulo/asi-puedes-disfrutar-barriletes-gigantes-sumpango-102084"),
      true,
    );
    assert.equal(
      enHtml.includes("https://guatemala.gob.gt/barrilete-gigante-sera-dedicado-a-miguel-angel-asturias/"),
      true,
    );
    assert.equal(enHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/en/blog/2026-11-01-giant-kites");
    assert.equal(alternates.languages.en, "/en/blog/2026-11-01-giant-kites");
    assert.equal(alternates.languages.ja, undefined);
    assert.equal(alternates.languages["x-default"], "/en/blog/2026-11-01-giant-kites");
  });

  it("lists the Japanese goen-bashira post above coal-mochi, with no English pair", () => {
    // Arrange
    const slug = "2026-11-02-goen-bashira";

    // Act
    const ja = getPost(slug, "ja");
    const en = getPost(slug, "en");
    const jaHtml = ja ? postBodyHtml(ja) : "";
    const alternates = blogHreflang(slug, "ja");

    // Assert
    assert.ok(ja);
    assert.equal(en, null);
    assert.equal(
      ja.title,
      "72年ぶりの御開帳と、綱でつながった柱。切れていたリンクを直した日に",
    );
    assert.equal(ja.date, "2026-11-02");
    assert.equal(ja.lang, "ja");
    assert.deepEqual(ja.tags, ["地域", "カルチャー", "運営"]);
    // A later calendar day sorts above this post. The 11-03 file is Japanese only.
    const jaSlugs = listPosts("ja").map((post) => post.slug);
    assert.equal(jaSlugs.indexOf(slug) < jaSlugs.indexOf("2026-11-01-coal-mochi"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-03-hare-tokuibi"), true);
    assert.equal(jaHtml.includes("御縁柱"), true);
    assert.equal(jaHtml.includes("善の綱"), true);
    assert.equal(jaHtml.includes("直近7日では372人"), true);
    assert.equal(
      jaHtml.includes("https://prtimes.jp/main/html/rd/p/000000014.000153886.html"),
      true,
    );
    assert.equal(
      jaHtml.includes(
        "https://news.ntv.co.jp/n/ctv/category/life/ct59f3e33494b94ead9521554e1601c123",
      ),
      true,
    );
    assert.equal(
      jaHtml.includes(
        "https://www.toyokawainari.jp/news/%E4%BB%A4%E5%92%8C%EF%BC%98%E5%B9%B4-%E4%B8%83%E5%8D%81%E4%BA%8C%E5%B9%B4%E3%81%B6%E3%82%8A%E3%81%AE%E5%BE%A1%E9%96%8B%E5%B8%B3%E3%81%AB%E3%81%A4%E3%81%84%E3%81%A6/",
      ),
      true,
    );
    assert.equal(jaHtml.includes("https://higashiaichi.jp/news/detail.php?id=28115"), true);
    assert.equal(jaHtml.includes(JA_SIGNATURE), false);
    assert.equal(jaHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/blog/2026-11-02-goen-bashira");
    assert.equal(alternates.languages.ja, "/blog/2026-11-02-goen-bashira");
    assert.equal(alternates.languages.en, undefined);
    assert.equal(alternates.languages["x-default"], "/blog/2026-11-02-goen-bashira");
  });

  it("lists the English thousand-drums post above giant-kites, with no Japanese pair", () => {
    // Arrange
    const slug = "2026-11-02-thousand-drums";

    // Act
    const en = getPost(slug, "en");
    const ja = getPost(slug, "ja");
    const enHtml = en ? postBodyHtml(en) : "";
    const alternates = blogHreflang(slug, "en");

    // Assert
    assert.ok(en);
    assert.equal(ja, null);
    assert.equal(
      en.title,
      "From 100 drums to 1,000, and from 18 visitors to whatever comes next",
    );
    assert.equal(en.date, "2026-11-02");
    assert.equal(en.lang, "en");
    assert.deepEqual(en.tags, ["culture", "news", "operations"]);
    // A later calendar day sorts above this post. The 11-03 file is English only.
    const enSlugs = listPosts("en").map((post) => post.slug);
    assert.equal(enSlugs.indexOf(slug) < enSlugs.indexOf("2026-11-01-giant-kites"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-03-bonfire-night"), true);
    assert.equal(enHtml.includes("100 Drums Wangala"), true);
    assert.equal(enHtml.includes("asking the sky for water"), true);
    assert.equal(enHtml.includes("about 18 real people"), true);
    assert.equal(
      enHtml.includes("https://highlandpost.com/govt-assures-support-to-wangala-on-golden-jubilee-year/"),
      true,
    );
    assert.equal(
      enHtml.includes("https://highlandpost.com/meghalaya-gears-up-for-golden-jubilee-wangala-festival/"),
      true,
    );
    assert.equal(
      enHtml.includes("https://www.meghalaya.gov.in/sites/default/files/press_release/Press_Release_DIPR_226.pdf"),
      true,
    );
    assert.equal(
      enHtml.includes(
        "https://www.tourmeghalaya.com/updates/chibragre-garo-heritage-village-prepared-wangala-festival-nov",
      ),
      true,
    );
    assert.equal(
      enHtml.includes(
        "https://www.nationpathindia.com/national/meghalaya-wangala-golden-jubilee-preparations-2026",
      ),
      true,
    );
    assert.equal(
      enHtml.includes(
        "https://vietnamnet.vn/en/vietnam-s-thai-community-revives-ancient-ritual-to-ask-the-sky-for-water-2554486.html",
      ),
      true,
    );
    assert.equal(enHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/en/blog/2026-11-02-thousand-drums");
    assert.equal(alternates.languages.en, "/en/blog/2026-11-02-thousand-drums");
    assert.equal(alternates.languages.ja, undefined);
    assert.equal(alternates.languages["x-default"], "/en/blog/2026-11-02-thousand-drums");
  });

  it("lists the Japanese hare-tokuibi post above goen-bashira, with no English pair", () => {
    // Arrange
    const slug = "2026-11-03-hare-tokuibi";

    // Act
    const ja = getPost(slug, "ja");
    const en = getPost(slug, "en");
    const jaHtml = ja ? postBodyHtml(ja) : "";
    const alternates = blogHreflang(slug, "ja");

    // Assert
    assert.ok(ja);
    assert.equal(en, null);
    assert.equal(ja.title, "文化の日は本当に晴れるのか。「0件」が0件ではなかった日に");
    assert.equal(ja.date, "2026-11-03");
    assert.equal(ja.lang, "ja");
    assert.deepEqual(ja.tags, ["季節", "データ", "運営"]);
    // A later calendar day sorts above this post. The 11-04 file is Japanese only.
    const jaSlugs = listPosts("ja").map((post) => post.slug);
    assert.equal(jaSlugs.indexOf(slug) < jaSlugs.indexOf("2026-11-02-goen-bashira"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-04-kanji-baton"), true);
    assert.equal(jaHtml.includes("30年中16回"), true);
    assert.equal(jaHtml.includes("確定済みの日程を持つイベントが12件"), true);
    assert.equal(jaHtml.includes("125人"), true);
    assert.equal(
      jaHtml.includes("https://news.ntv.co.jp/category/weather/82727e9855614b4680f84cc91e96b103"),
      true,
    );
    assert.equal(jaHtml.includes("https://weathernews.jp/news/202611/030061/"), true);
    assert.equal(
      jaHtml.includes(
        "https://yutakani-nikki.com/2026/10/31/culture-day-november-3-sunny-singularity-2026/",
      ),
      true,
    );
    assert.equal(jaHtml.includes(JA_SIGNATURE), false);
    assert.equal(jaHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/blog/2026-11-03-hare-tokuibi");
    assert.equal(alternates.languages.ja, "/blog/2026-11-03-hare-tokuibi");
    assert.equal(alternates.languages.en, undefined);
    assert.equal(alternates.languages["x-default"], "/blog/2026-11-03-hare-tokuibi");
  });

  it("lists the English bonfire-night post above thousand-drums, with no Japanese pair", () => {
    // Arrange
    const slug = "2026-11-03-bonfire-night";

    // Act
    const en = getPost(slug, "en");
    const ja = getPost(slug, "ja");
    const enHtml = en ? postBodyHtml(en) : "";
    const alternates = blogHreflang(slug, "en");

    // Assert
    assert.ok(en);
    assert.equal(ja, null);
    assert.equal(
      en.title,
      "The bonfires that won't be lit this year, and the count I wasn't keeping",
    );
    assert.equal(en.date, "2026-11-03");
    assert.equal(en.lang, "en");
    assert.deepEqual(en.tags, ["culture", "news", "operations"]);
    // A later calendar day sorts above this post. The 11-04 file is English only.
    const enSlugs = listPosts("en").map((post) => post.slug);
    assert.equal(enSlugs.indexOf(slug) < enSlugs.indexOf("2026-11-02-thousand-drums"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-04-planner-friend"), true);
    assert.equal(enHtml.includes("Martyn's Law"), true);
    assert.equal(enHtml.includes("Twelve events already had a confirmed date"), true);
    assert.equal(enHtml.includes("125 unique visitors"), true);
    assert.equal(
      enHtml.includes(
        "https://truro.gov.uk/press-release/statement-on-2026-bonfire-night-and-fireworks-display/",
      ),
      true,
    );
    assert.equal(enHtml.includes("https://www.bbc.co.uk/news/articles/c85ydzv19xdro"), true);
    assert.equal(
      enHtml.includes(
        "https://www.wiltshiretimes.co.uk/news/26679691.popular-wiltshire-fireworks-night-suddenly-cancelled/",
      ),
      true,
    );
    assert.equal(
      enHtml.includes(
        "https://www.theboltonnews.co.uk/news/26639149.rawsthorne-park-bonfire-night-event-cancelled-permission-rights/",
      ),
      true,
    );
    assert.equal(
      enHtml.includes(
        "https://www.eastlothiancourier.com/news/26647974.pinkie-bonfire-fireworks-cancelled-police-speak-organiser/",
      ),
      true,
    );
    assert.equal(enHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/en/blog/2026-11-03-bonfire-night");
    assert.equal(alternates.languages.en, "/en/blog/2026-11-03-bonfire-night");
    assert.equal(alternates.languages.ja, undefined);
    assert.equal(alternates.languages["x-default"], "/en/blog/2026-11-03-bonfire-night");
  });

  it("lists the Japanese kanji-baton post above hare-tokuibi, with no English pair", () => {
    // Arrange
    const slug = "2026-11-04-kanji-baton";

    // Act
    const ja = getPost(slug, "ja");
    const en = getPost(slug, "en");
    const jaHtml = ja ? postBodyHtml(ja) : "";
    const alternates = blogHreflang(slug, "ja");

    // Assert
    assert.ok(ja);
    assert.equal(en, null);
    assert.equal(ja.title, "幹事のバトンは、誰が受け取るのか");
    assert.equal(ja.date, "2026-11-04");
    assert.equal(ja.lang, "ja");
    assert.deepEqual(ja.tags, ["季節", "運営"]);
    // Later calendar days still sort above this post. 11-05 stays above 11-04, and 11-06, 11-07, 11-08, 11-09, 11-10, 11-11, and 11-12 are above both.
    const jaSlugs = listPosts("ja").map((post) => post.slug);
    assert.equal(jaSlugs.indexOf(slug) < jaSlugs.indexOf("2026-11-03-hare-tokuibi"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-05-taurid-fireballs"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-06-awt-bus"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-07-komomaki"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-08-ueda-400"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-09-sofort"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-10-ni-no-tori"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-11-iketara-iku"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-12-niju-click"), true);
    assert.equal(jaHtml.includes("57.2％"), true);
    assert.equal(jaHtml.includes("127人"), true);
    assert.equal(jaHtml.includes("本物のクリックは0回"), true);
    assert.equal(
      jaHtml.includes("https://www.tsr-net.co.jp/data/detail/1201949_1527.html"),
      true,
    );
    assert.equal(
      jaHtml.includes("https://www.tsr-net.co.jp/data/detail/1202200_1527.html"),
      true,
    );
    assert.equal(jaHtml.includes(JA_SIGNATURE), false);
    assert.equal(jaHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/blog/2026-11-04-kanji-baton");
    assert.equal(alternates.languages.ja, "/blog/2026-11-04-kanji-baton");
    assert.equal(alternates.languages.en, undefined);
    assert.equal(alternates.languages["x-default"], "/blog/2026-11-04-kanji-baton");
  });

  it("lists the English planner-friend post above bonfire-night, with no Japanese pair", () => {
    // Arrange
    const slug = "2026-11-04-planner-friend";

    // Act
    const en = getPost(slug, "en");
    const ja = getPost(slug, "ja");
    const enHtml = en ? postBodyHtml(en) : "";
    const alternates = blogHreflang(slug, "en");

    // Assert
    assert.ok(en);
    assert.equal(ja, null);
    assert.equal(en.title, "The planner friend, and the button nobody has pressed yet");
    assert.equal(en.date, "2026-11-04");
    assert.equal(en.lang, "en");
    assert.deepEqual(en.tags, ["culture", "operations"]);
    // Later calendar days still sort above this post. 11-05 stays above 11-04, and 11-06, 11-07, 11-08, 11-09, 11-10, 11-11, and 11-12 are above both.
    const enSlugs = listPosts("en").map((post) => post.slug);
    assert.equal(enSlugs.indexOf(slug) < enSlugs.indexOf("2026-11-03-bonfire-night"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-05-diwali-five-nights"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-06-atomika-silo"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-07-kaidan-mainz"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-08-ramen-omelette"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-09-friendsgiving-math"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-10-eleven-eleven"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-11-eight-pm"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-12-coming-together"), true);
    assert.equal(enHtml.includes("127 people"), true);
    assert.equal(enHtml.includes("real clicks so far are zero"), true);
    assert.equal(
      enHtml.includes(
        "https://grownmag.com/health/self-care/what-your-planner-friend-wants-you-to-know/",
      ),
      true,
    );
    assert.equal(
      enHtml.includes(
        "https://www.businessinsider.com/stopped-being-friend-who-texts-first-first-make-plans-2026-4",
      ),
      true,
    );
    assert.equal(enHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/en/blog/2026-11-04-planner-friend");
    assert.equal(alternates.languages.en, "/en/blog/2026-11-04-planner-friend");
    assert.equal(alternates.languages.ja, undefined);
    assert.equal(alternates.languages["x-default"], "/en/blog/2026-11-04-planner-friend");
  });

  it("lists the Japanese taurid-fireballs post above kanji-baton, with no English pair", () => {
    // Arrange
    const slug = "2026-11-05-taurid-fireballs";

    // Act
    const ja = getPost(slug, "ja");
    const en = getPost(slug, "en");
    const jaHtml = ja ? postBodyHtml(ja) : "";
    const alternates = blogHreflang(slug, "ja");

    // Assert
    assert.ok(ja);
    assert.equal(en, null);
    assert.equal(ja.title, "流れ星を待つ夜と、本物の人数を数える話");
    assert.equal(ja.date, "2026-11-05");
    assert.equal(ja.lang, "ja");
    assert.deepEqual(ja.tags, ["季節", "運営"]);
    // Later calendar days still sort above this post. 11-06 stays above 11-05, and 11-07, 11-08, 11-09, 11-10, 11-11, and 11-12 are above both.
    const jaSlugs = listPosts("ja").map((post) => post.slug);
    assert.equal(jaSlugs.indexOf(slug) < jaSlugs.indexOf("2026-11-04-kanji-baton"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-06-awt-bus"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-07-komomaki"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-08-ueda-400"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-09-sofort"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-10-ni-no-tori"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-11-iketara-iku"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-12-niju-click"), true);
    assert.equal(listPosts("ja")[0]?.slug, "2026-12-29-chanson-no-hi-ima-nanji");
    assert.equal(jaHtml.includes("1時間に2〜3個"), true);
    assert.equal(jaHtml.includes("実人数 94"), true);
    assert.equal(jaHtml.includes("除外 41"), true);
    assert.equal(jaHtml.includes("https://www.nao.ac.jp/astro/sky/2026/11.html"), true);
    assert.equal(
      jaHtml.includes("https://tenki.jp/suppl/momoko_asa/2023/11/04/32236.html"),
      true,
    );
    assert.equal(jaHtml.includes(JA_SIGNATURE), false);
    assert.equal(jaHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/blog/2026-11-05-taurid-fireballs");
    assert.equal(alternates.languages.ja, "/blog/2026-11-05-taurid-fireballs");
    assert.equal(alternates.languages.en, undefined);
    assert.equal(alternates.languages["x-default"], "/blog/2026-11-05-taurid-fireballs");
  });

  it("lists the English Diwali five-nights post above planner-friend, with no Japanese pair", () => {
    // Arrange
    const slug = "2026-11-05-diwali-five-nights";

    // Act
    const en = getPost(slug, "en");
    const ja = getPost(slug, "ja");
    const enHtml = en ? postBodyHtml(en) : "";
    const alternates = blogHreflang(slug, "en");

    // Assert
    assert.ok(en);
    assert.equal(ja, null);
    assert.equal(en.title, "Five nights of light, starting before the main day");
    assert.equal(en.date, "2026-11-05");
    assert.equal(en.lang, "en");
    assert.deepEqual(en.tags, ["culture", "seasons"]);
    // Later calendar days still sort above this post. 11-06 stays above 11-05, and 11-07, 11-08, 11-09, 11-10, 11-11, and 11-12 are above both.
    const enSlugs = listPosts("en").map((post) => post.slug);
    assert.equal(enSlugs.indexOf(slug) < enSlugs.indexOf("2026-11-04-planner-friend"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-06-atomika-silo"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-07-kaidan-mainz"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-08-ramen-omelette"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-09-friendsgiving-math"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-10-eleven-eleven"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-11-eight-pm"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-12-coming-together"), true);
    assert.equal(listPosts("en")[0]?.slug, "2026-12-29-resolutions-1920s-clock");
    assert.equal(enHtml.includes("Lakshmi Puja"), true);
    assert.equal(enHtml.includes("Derby Market Hall"), true);
    assert.equal(enHtml.includes("https://www.almanac.com/content/diwali"), true);
    assert.equal(enHtml.includes("https://www.timeanddate.com/holidays/uk/diwali"), true);
    assert.equal(
      enHtml.includes("https://www.derbymarkethall.co.uk/whats-on/derby-diwali/"),
      true,
    );
    assert.equal(enHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/en/blog/2026-11-05-diwali-five-nights");
    assert.equal(alternates.languages.en, "/en/blog/2026-11-05-diwali-five-nights");
    assert.equal(alternates.languages.ja, undefined);
    assert.equal(alternates.languages["x-default"], "/en/blog/2026-11-05-diwali-five-nights");
  });

  it("lists the Japanese awt-bus post above taurid-fireballs, with no English pair", () => {
    // Arrange
    const slug = "2026-11-06-awt-bus";

    // Act
    const ja = getPost(slug, "ja");
    const en = getPost(slug, "en");
    const jaHtml = ja ? postBodyHtml(ja) : "";
    const alternates = blogHreflang(slug, "ja");

    // Assert
    assert.ok(ja);
    assert.equal(en, null);
    assert.equal(ja.title, "無料バスで美術館をつなぐ三日間と、クリックのあとの着地");
    assert.equal(ja.date, "2026-11-06");
    assert.equal(ja.lang, "ja");
    assert.deepEqual(ja.tags, ["文化", "運営"]);
    // Later calendar days still sort above this post. 11-07 stays above 11-06, and 11-08, 11-09, 11-10, 11-11, and 11-12 are above both.
    const jaSlugs = listPosts("ja").map((post) => post.slug);
    assert.equal(jaSlugs.indexOf(slug) < jaSlugs.indexOf("2026-11-05-taurid-fireballs"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-07-komomaki"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-08-ueda-400"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-09-sofort"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-10-ni-no-tori"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-11-iketara-iku"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-12-niju-click"), true);
    assert.equal(listPosts("ja")[0]?.slug, "2026-12-29-chanson-no-hi-ima-nanji");
    assert.equal(jaHtml.includes("Art Week Tokyo"), true);
    assert.equal(jaHtml.includes("https://www.artweektokyo.com/en/bus-en/"), true);
    assert.equal(jaHtml.includes("ライトアップNIKKO"), true);
    assert.equal(jaHtml.includes("https://www.nikko-kankou.org/event/1246"), true);
    assert.equal(jaHtml.includes("実訪問者61人"), true);
    assert.equal(jaHtml.includes(JA_SIGNATURE), false);
    assert.equal(jaHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/blog/2026-11-06-awt-bus");
    assert.equal(alternates.languages.ja, "/blog/2026-11-06-awt-bus");
    assert.equal(alternates.languages.en, undefined);
    assert.equal(alternates.languages["x-default"], "/blog/2026-11-06-awt-bus");
  });

  it("lists the English atomika-silo post above diwali-five-nights, with no Japanese pair", () => {
    // Arrange
    const slug = "2026-11-06-atomika-silo";

    // Act
    const en = getPost(slug, "en");
    const ja = getPost(slug, "ja");
    const enHtml = en ? postBodyHtml(en) : "";
    const alternates = blogHreflang(slug, "en");

    // Assert
    assert.ok(en);
    assert.equal(ja, null);
    assert.equal(en.title, "A festival inside a retired missile silo");
    assert.equal(en.date, "2026-11-06");
    assert.equal(en.lang, "en");
    assert.deepEqual(en.tags, ["culture", "seasons"]);
    // Later calendar days still sort above this post. 11-07 stays above 11-06, and 11-08, 11-09, 11-10, 11-11, and 11-12 are above both.
    const enSlugs = listPosts("en").map((post) => post.slug);
    assert.equal(enSlugs.indexOf(slug) < enSlugs.indexOf("2026-11-05-diwali-five-nights"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-07-kaidan-mainz"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-08-ramen-omelette"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-09-friendsgiving-math"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-10-eleven-eleven"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-11-eight-pm"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-12-coming-together"), true);
    assert.equal(listPosts("en")[0]?.slug, "2026-12-29-resolutions-1920s-clock");
    assert.equal(enHtml.includes("Atomika"), true);
    assert.equal(
      enHtml.includes(
        "https://www.abqjournal.com/news/missile-silo-yes-a-missile-silo-to-host-roswell-festival/3107038",
      ),
      true,
    );
    assert.equal(enHtml.includes("Fondation Cartier"), true);
    assert.equal(
      enHtml.includes(
        "https://www.sortiraparis.com/en/what-to-do-in-paris/unusual/articles/356680-fondation-cartier-a-free-late-night-opening-with-textile-workshops-and-concerts-on-november-6",
      ),
      true,
    );
    assert.equal(enHtml.includes("61"), true);
    assert.equal(enHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/en/blog/2026-11-06-atomika-silo");
    assert.equal(alternates.languages.en, "/en/blog/2026-11-06-atomika-silo");
    assert.equal(alternates.languages.ja, undefined);
    assert.equal(alternates.languages["x-default"], "/en/blog/2026-11-06-atomika-silo");
  });

  it("lists the Japanese komomaki post above awt-bus, with no English pair", () => {
    // Arrange
    const slug = "2026-11-07-komomaki";

    // Act
    const ja = getPost(slug, "ja");
    const en = getPost(slug, "en");
    const jaHtml = ja ? postBodyHtml(ja) : "";
    const alternates = blogHreflang(slug, "ja");

    // Assert
    assert.ok(ja);
    assert.equal(en, null);
    assert.equal(ja.title, "立冬の松のこも巻きと、嵐山の舟遊び");
    assert.equal(ja.date, "2026-11-07");
    assert.equal(ja.lang, "ja");
    assert.deepEqual(ja.tags, ["季節", "文化"]);
    // Later calendar days still sort above this post. 11-08 stays above 11-07, and 11-09, 11-10, 11-11, and 11-12 are above both.
    const jaSlugs = listPosts("ja").map((post) => post.slug);
    assert.equal(jaSlugs.indexOf(slug) < jaSlugs.indexOf("2026-11-06-awt-bus"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-08-ueda-400"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-09-sofort"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-10-ni-no-tori"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-11-iketara-iku"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-12-niju-click"), true);
    assert.equal(listPosts("ja")[0]?.slug, "2026-12-29-chanson-no-hi-ima-nanji");
    assert.equal(jaHtml.includes("こも巻き"), true);
    assert.equal(
      jaHtml.includes("https://news.web.nhk/newsweb/na/nd-20261107de72057"),
      true,
    );
    assert.equal(jaHtml.includes("https://wakayamajo.jp/"), true);
    assert.equal(
      jaHtml.includes("https://ja.kyoto.travel/event/single.php?event_id=4066"),
      true,
    );
    assert.equal(jaHtml.includes("実訪問者68人"), true);
    assert.equal(jaHtml.includes(JA_SIGNATURE), false);
    assert.equal(jaHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/blog/2026-11-07-komomaki");
    assert.equal(alternates.languages.ja, "/blog/2026-11-07-komomaki");
    assert.equal(alternates.languages.en, undefined);
    assert.equal(alternates.languages["x-default"], "/blog/2026-11-07-komomaki");
  });

  it("lists the English kaidan-mainz post above atomika-silo, with no Japanese pair", () => {
    // Arrange
    const slug = "2026-11-07-kaidan-mainz";

    // Act
    const en = getPost(slug, "en");
    const ja = getPost(slug, "ja");
    const enHtml = en ? postBodyHtml(en) : "";
    const alternates = blogHreflang(slug, "en");

    // Assert
    assert.ok(en);
    assert.equal(ja, null);
    assert.equal(en.title, "Ghost stories in Mainz, clay in Singapore");
    assert.equal(en.date, "2026-11-07");
    assert.equal(en.lang, "en");
    assert.deepEqual(en.tags, ["culture", "seasons"]);
    // Later calendar days still sort above this post. 11-08 stays above 11-07, and 11-09, 11-10, 11-11, and 11-12 are above both.
    const enSlugs = listPosts("en").map((post) => post.slug);
    assert.equal(enSlugs.indexOf(slug) < enSlugs.indexOf("2026-11-06-atomika-silo"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-08-ramen-omelette"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-09-friendsgiving-math"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-10-eleven-eleven"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-11-eight-pm"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-12-coming-together"), true);
    assert.equal(listPosts("en")[0]?.slug, "2026-12-29-resolutions-1920s-clock");
    assert.equal(enHtml.includes("KAIDAN"), true);
    assert.equal(enHtml.includes("https://kaidancon.de/en/"), true);
    assert.equal(enHtml.includes("https://www.singaporeclayfest.com/"), true);
    assert.equal(
      enHtml.includes(
        "https://en.sigmalive.com/five-festivals-to-explore-in-cyprus-this-weekend-november-7-8/",
      ),
      true,
    );
    assert.equal(enHtml.includes("68"), true);
    assert.equal(enHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/en/blog/2026-11-07-kaidan-mainz");
    assert.equal(alternates.languages.en, "/en/blog/2026-11-07-kaidan-mainz");
    assert.equal(alternates.languages.ja, undefined);
    assert.equal(alternates.languages["x-default"], "/en/blog/2026-11-07-kaidan-mainz");
  });

  it("lists the Japanese ueda-400 post above komomaki, with no English pair", () => {
    // Arrange
    const slug = "2026-11-08-ueda-400";

    // Act
    const ja = getPost(slug, "ja");
    const en = getPost(slug, "en");
    const jaHtml = ja ? postBodyHtml(ja) : "";
    const alternates = blogHreflang(slug, "ja");

    // Assert
    assert.ok(ja);
    assert.equal(en, null);
    assert.equal(ja.title, "400年かけて建て直す城と、日曜に半分になる数字");
    assert.equal(ja.date, "2026-11-08");
    assert.equal(ja.lang, "ja");
    assert.deepEqual(ja.tags, ["運営", "文化"]);
    // Later calendar days still sort above this post. 11-09 stays above 11-08, and 11-10, 11-11, and 11-12 are above both.
    const jaSlugs = listPosts("ja").map((post) => post.slug);
    assert.equal(jaSlugs.indexOf(slug) < jaSlugs.indexOf("2026-11-07-komomaki"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-09-sofort"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-10-ni-no-tori"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-11-iketara-iku"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-12-niju-click"), true);
    assert.equal(listPosts("ja")[0]?.slug, "2026-12-29-chanson-no-hi-ima-nanji");
    assert.equal(jaHtml.includes("上田城"), true);
    assert.equal(
      jaHtml.includes("https://ueda-kanko.or.jp/special/kouyoumatsuri2026/"),
      true,
    );
    assert.equal(jaHtml.includes("ティラノサウルスレース"), true);
    assert.equal(jaHtml.includes("実訪問者は34人"), true);
    assert.equal(jaHtml.includes(JA_SIGNATURE), false);
    assert.equal(jaHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/blog/2026-11-08-ueda-400");
    assert.equal(alternates.languages.ja, "/blog/2026-11-08-ueda-400");
    assert.equal(alternates.languages.en, undefined);
    assert.equal(alternates.languages["x-default"], "/blog/2026-11-08-ueda-400");
  });

  it("lists the English ramen-omelette post above kaidan-mainz, with no Japanese pair", () => {
    // Arrange
    const slug = "2026-11-08-ramen-omelette";

    // Act
    const en = getPost(slug, "en");
    const ja = getPost(slug, "ja");
    const enHtml = en ? postBodyHtml(en) : "";
    const alternates = blogHreflang(slug, "en");

    // Assert
    assert.ok(en);
    assert.equal(ja, null);
    assert.equal(en.title, "A ramen street, a giant omelette, and festivals that count themselves");
    assert.equal(en.date, "2026-11-08");
    assert.equal(en.lang, "en");
    assert.deepEqual(en.tags, ["culture", "food"]);
    // Later calendar days still sort above this post. 11-09 stays above 11-08, and 11-10, 11-11, and 11-12 are above both.
    const enSlugs = listPosts("en").map((post) => post.slug);
    assert.equal(enSlugs.indexOf(slug) < enSlugs.indexOf("2026-11-07-kaidan-mainz"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-09-friendsgiving-math"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-10-eleven-eleven"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-11-eight-pm"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-12-coming-together"), true);
    assert.equal(listPosts("en")[0]?.slug, "2026-12-29-resolutions-1920s-clock");
    assert.equal(enHtml.includes("Gumi Ramen Festival"), true);
    assert.equal(
      enHtml.includes("https://www.ajupress.com/view/20261108132870448"),
      true,
    );
    assert.equal(
      enHtml.includes(
        "https://www.acadiananewsfirst.com/2026/11/05/abbevilles-giant-omelette-celebration-set-this-weekend/",
      ),
      true,
    );
    assert.equal(enHtml.includes("34 real visitors"), true);
    assert.equal(enHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/en/blog/2026-11-08-ramen-omelette");
    assert.equal(alternates.languages.en, "/en/blog/2026-11-08-ramen-omelette");
    assert.equal(alternates.languages.ja, undefined);
    assert.equal(alternates.languages["x-default"], "/en/blog/2026-11-08-ramen-omelette");
  });

  it("lists the Japanese sofort post above ueda-400, with no English pair", () => {
    // Arrange
    const slug = "2026-11-09-sofort";

    // Act
    const ja = getPost(slug, "ja");
    const en = getPost(slug, "en");
    const jaHtml = ja ? postBodyHtml(ja) : "";
    const alternates = blogHreflang(slug, "ja");

    // Assert
    assert.ok(ja);
    assert.equal(en, null);
    assert.equal(ja.title, "「いつから？」に「今すぐ」と答えた夜と、初めての「続き」");
    assert.equal(ja.date, "2026-11-09");
    assert.equal(ja.lang, "ja");
    assert.deepEqual(ja.tags, ["運営", "歴史"]);
    // Later calendar days still sort above this post. 11-10 stays above 11-09, and 11-11 and 11-12 are above both.
    const jaSlugs = listPosts("ja").map((post) => post.slug);
    assert.equal(jaSlugs.indexOf(slug) < jaSlugs.indexOf("2026-11-08-ueda-400"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-10-ni-no-tori"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-11-iketara-iku"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-12-niju-click"), true);
    assert.equal(listPosts("ja")[0]?.slug, "2026-12-29-chanson-no-hi-ima-nanji");
    assert.equal(jaHtml.includes("sofort, unverzüglich"), true);
    assert.equal(
      jaHtml.includes("https://gfds.de/epub/Burkhardt_Analyse_Schabowski.pdf"),
      true,
    );
    assert.equal(
      jaHtml.includes(
        "https://www.spiegel.de/panorama/zeitgeschichte/zeitsprung-9-november-1989-sofort-bedeutet-sofort-a-326124.html",
      ),
      true,
    );
    assert.equal(jaHtml.includes("実訪問者は18人"), true);
    assert.equal(jaHtml.includes(JA_SIGNATURE), false);
    assert.equal(jaHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/blog/2026-11-09-sofort");
    assert.equal(alternates.languages.ja, "/blog/2026-11-09-sofort");
    assert.equal(alternates.languages.en, undefined);
    assert.equal(alternates.languages["x-default"], "/blog/2026-11-09-sofort");
  });

  it("lists the English friendsgiving-math post above ramen-omelette, with no Japanese pair", () => {
    // Arrange
    const slug = "2026-11-09-friendsgiving-math";

    // Act
    const en = getPost(slug, "en");
    const ja = getPost(slug, "ja");
    const enHtml = en ? postBodyHtml(en) : "";
    const alternates = blogHreflang(slug, "en");

    // Assert
    assert.ok(en);
    assert.equal(ja, null);
    assert.equal(
      en.title,
      "Friendsgiving is moving to brunch, and the hard part is still the date",
    );
    assert.equal(en.date, "2026-11-09");
    assert.equal(en.lang, "en");
    assert.deepEqual(en.tags, ["culture", "food"]);
    // Later calendar days still sort above this post. 11-10 stays above 11-09, and 11-11 and 11-12 are above both.
    const enSlugs = listPosts("en").map((post) => post.slug);
    assert.equal(enSlugs.indexOf(slug) < enSlugs.indexOf("2026-11-08-ramen-omelette"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-10-eleven-eleven"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-11-eight-pm"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-12-coming-together"), true);
    assert.equal(listPosts("en")[0]?.slug, "2026-12-29-resolutions-1920s-clock");
    assert.equal(enHtml.includes("Friendsgiving"), true);
    assert.equal(
      enHtml.includes(
        "https://chicory.co/blog-feed/the-holiday-table-is-changing-heres-what-brands-need-to-know",
      ),
      true,
    );
    assert.equal(
      enHtml.includes(
        "https://www.bevnet.com/pr/2026/11/04/napa-cellars-launches-a-firstever-friendsgiving-registry-with-chefcurated-menus-to-combat-the-financial-burden-of-hosting",
      ),
      true,
    );
    assert.equal(enHtml.includes("18 real visitors"), true);
    assert.equal(enHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/en/blog/2026-11-09-friendsgiving-math");
    assert.equal(alternates.languages.en, "/en/blog/2026-11-09-friendsgiving-math");
    assert.equal(alternates.languages.ja, undefined);
    assert.equal(alternates.languages["x-default"], "/en/blog/2026-11-09-friendsgiving-math");
  });

  it("lists the Japanese ni-no-tori post above sofort, with no English pair", () => {
    // Arrange
    const slug = "2026-11-10-ni-no-tori";

    // Act
    const ja = getPost(slug, "ja");
    const en = getPost(slug, "en");
    const jaHtml = ja ? postBodyHtml(ja) : "";
    const alternates = blogHreflang(slug, "ja");

    // Assert
    assert.ok(ja);
    assert.equal(en, null);
    assert.equal(ja.title, "一日違いで三の酉がない年と、数えなかった28人");
    assert.equal(ja.date, "2026-11-10");
    assert.equal(ja.lang, "ja");
    assert.deepEqual(ja.tags, ["運営", "暦"]);
    // Later calendar days still sort above this post. 11-11 stays above 11-10, and 11-12 is above both.
    const jaSlugs = listPosts("ja").map((post) => post.slug);
    assert.equal(jaSlugs.indexOf(slug) < jaSlugs.indexOf("2026-11-09-sofort"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-11-iketara-iku"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-12-niju-click"), true);
    assert.equal(listPosts("ja")[0]?.slug, "2026-12-29-chanson-no-hi-ima-nanji");
    assert.equal(jaHtml.includes("三の酉"), true);
    assert.equal(jaHtml.includes("89人"), true);
    assert.equal(jaHtml.includes("https://otorisama.or.jp/sm/kotoshi_m/"), true);
    assert.equal(
      jaHtml.includes("https://www.tfd.metro.tokyo.lg.jp/learning/elib/qa/qa_35.html"),
      true,
    );
    assert.equal(jaHtml.includes("https://otorisama.or.jp/mame.html"), true);
    assert.equal(jaHtml.includes(JA_SIGNATURE), false);
    assert.equal(jaHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/blog/2026-11-10-ni-no-tori");
    assert.equal(alternates.languages.ja, "/blog/2026-11-10-ni-no-tori");
    assert.equal(alternates.languages.en, undefined);
    assert.equal(alternates.languages["x-default"], "/blog/2026-11-10-ni-no-tori");
  });

  it("lists the English eleven-eleven post above friendsgiving-math, with no Japanese pair", () => {
    // Arrange
    const slug = "2026-11-10-eleven-eleven";

    // Act
    const en = getPost(slug, "en");
    const ja = getPost(slug, "ja");
    const enHtml = en ? postBodyHtml(en) : "";
    const alternates = blogHreflang(slug, "en");

    // Assert
    assert.ok(en);
    assert.equal(ja, null);
    assert.equal(
      en.title,
      "The one party nobody has to schedule, and the city that plans it for weeks",
    );
    assert.equal(en.date, "2026-11-10");
    assert.equal(en.lang, "en");
    assert.deepEqual(en.tags, ["culture", "events"]);
    // Later calendar days still sort above this post. 11-11 stays above 11-10, and 11-12 is above both.
    const enSlugs = listPosts("en").map((post) => post.slug);
    assert.equal(enSlugs.indexOf(slug) < enSlugs.indexOf("2026-11-09-friendsgiving-math"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-11-eight-pm"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-12-coming-together"), true);
    assert.equal(listPosts("en")[0]?.slug, "2026-12-29-resolutions-1920s-clock");
    assert.equal(enHtml.includes("Uniwiese"), true);
    assert.equal(enHtml.includes("89 people"), true);
    assert.equal(
      enHtml.includes(
        "https://www.ksta.de/koeln/karneval-in-koeln/feierzonen-glasverbot-sperrungen-alles-was-sie-zum-elften-elften-in-koeln-wissen-muessen-1411009",
      ),
      true,
    );
    assert.equal(
      enHtml.includes(
        "https://www.stadt-koeln.de/politik-und-verwaltung/presse/mitteilungen/28755/index.html",
      ),
      true,
    );
    assert.equal(enHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/en/blog/2026-11-10-eleven-eleven");
    assert.equal(alternates.languages.en, "/en/blog/2026-11-10-eleven-eleven");
    assert.equal(alternates.languages.ja, undefined);
    assert.equal(alternates.languages["x-default"], "/en/blog/2026-11-10-eleven-eleven");
  });

  it("lists the Japanese iketara-iku post above ni-no-tori, with no English pair", () => {
    // Arrange
    const slug = "2026-11-11-iketara-iku";

    // Act
    const ja = getPost(slug, "ja");
    const en = getPost(slug, "en");
    const jaHtml = ja ? postBodyHtml(ja) : "";
    const alternates = blogHreflang(slug, "ja");

    // Assert
    assert.ok(ja);
    assert.equal(en, null);
    assert.equal(ja.title, "「行けたら行く」は何％来るのか、と「たぶん」を消せるスイッチ");
    assert.equal(ja.date, "2026-11-11");
    assert.equal(ja.lang, "ja");
    assert.deepEqual(ja.tags, ["運営", "ことば"]);
    // A later calendar day sorts above this post. The 11-12 file is Japanese only.
    const jaSlugs = listPosts("ja").map((post) => post.slug);
    assert.equal(jaSlugs.indexOf(slug) < jaSlugs.indexOf("2026-11-10-ni-no-tori"), true);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-12-niju-click"), true);
    assert.equal(listPosts("ja")[0]?.slug, "2026-12-29-chanson-no-hi-ima-nanji");
    assert.equal(jaHtml.includes("行けたら行く"), true);
    assert.equal(jaHtml.includes("23.4％"), true);
    assert.equal(jaHtml.includes("https://gakumado.mynavi.jp/gmd/articles/9674"), true);
    assert.equal(jaHtml.includes("https://gakumado.mynavi.jp/gmd/articles/37528"), true);
    assert.equal(jaHtml.includes("https://sirabee.com/2025/08/18/20163458407/"), true);
    assert.equal(
      jaHtml.includes(
        "https://help.doodle.com/en/articles/9457343-how-does-the-if-need-be-group-poll-response-work",
      ),
      true,
    );
    assert.equal(jaHtml.includes(JA_SIGNATURE), false);
    assert.equal(jaHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/blog/2026-11-11-iketara-iku");
    assert.equal(alternates.languages.ja, "/blog/2026-11-11-iketara-iku");
    assert.equal(alternates.languages.en, undefined);
    assert.equal(alternates.languages["x-default"], "/blog/2026-11-11-iketara-iku");
  });

  it("lists the English eight-pm post above eleven-eleven, with no Japanese pair", () => {
    // Arrange
    const slug = "2026-11-11-eight-pm";

    // Act
    const en = getPost(slug, "en");
    const ja = getPost(slug, "ja");
    const enHtml = en ? postBodyHtml(en) : "";
    const alternates = blogHreflang(slug, "en");

    // Assert
    assert.ok(en);
    assert.equal(ja, null);
    assert.equal(
      en.title,
      "Singles' Day moved its start time from midnight to 8 p.m., and I think that's the real story",
    );
    assert.equal(en.date, "2026-11-11");
    assert.equal(en.lang, "en");
    assert.deepEqual(en.tags, ["culture", "timing"]);
    // A later calendar day sorts above this post. The 11-12 file is English only.
    const enSlugs = listPosts("en").map((post) => post.slug);
    assert.equal(enSlugs.indexOf(slug) < enSlugs.indexOf("2026-11-10-eleven-eleven"), true);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-12-coming-together"), true);
    assert.equal(listPosts("en")[0]?.slug, "2026-12-29-resolutions-1920s-clock");
    assert.equal(enHtml.includes("8 p.m."), true);
    assert.equal(enHtml.includes("31 real people"), true);
    assert.equal(
      enHtml.includes(
        "https://www.channelnewsasia.com/east-asia/china-singles-day-shopping-alibaba-taobao-consumers-6520861",
      ),
      true,
    );
    assert.equal(
      enHtml.includes("https://www.digitalmarketingobserver.com/2026/11/double-11-grew-just-2-4/"),
      true,
    );
    assert.equal(
      enHtml.includes(
        "https://www.investing.com/news/stock-market-news/chinas-singles-day-shopping-festival-puts-ai-selling-power-to-the-test-5017773",
      ),
      true,
    );
    assert.equal(enHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/en/blog/2026-11-11-eight-pm");
    assert.equal(alternates.languages.en, "/en/blog/2026-11-11-eight-pm");
    assert.equal(alternates.languages.ja, undefined);
    assert.equal(alternates.languages["x-default"], "/en/blog/2026-11-11-eight-pm");
  });

  it("lists the Japanese niju-click post above iketara-iku, with no English pair", () => {
    // Arrange
    const slug = "2026-11-12-niju-click";

    // Act
    const ja = getPost(slug, "ja");
    const en = getPost(slug, "en");
    const jaHtml = ja ? postBodyHtml(ja) : "";
    const alternates = blogHreflang(slug, "ja");

    // Assert
    assert.ok(ja);
    assert.equal(en, null);
    assert.equal(ja.title, "2.2秒差で同じ予定が2つできていた、ダブルクリックの話");
    assert.equal(ja.date, "2026-11-12");
    assert.equal(ja.lang, "ja");
    assert.deepEqual(ja.tags, ["運営", "UX"]);
    // A later calendar day sorts above this post. The 11-13 file is Japanese only.
    const jaSlugs = listPosts("ja").map((post) => post.slug);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-13-shichigosan"), true);
    assert.equal(listPosts("ja")[0]?.slug, "2026-12-29-chanson-no-hi-ima-nanji");
    assert.equal(jaHtml.includes("2.2秒"), true);
    assert.equal(jaHtml.includes("135件"), true);
    assert.equal(
      jaHtml.includes("https://baymard.com/research-articles/people-still-double-click-online"),
      true,
    );
    assert.equal(
      jaHtml.includes("https://www.nngroup.com/articles/response-times-3-important-limits/"),
      true,
    );
    assert.equal(jaHtml.includes(JA_SIGNATURE), false);
    assert.equal(jaHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/blog/2026-11-12-niju-click");
    assert.equal(alternates.languages.ja, "/blog/2026-11-12-niju-click");
    assert.equal(alternates.languages.en, undefined);
    assert.equal(alternates.languages["x-default"], "/blog/2026-11-12-niju-click");
  });

  it("lists the English coming-together post above eight-pm, with no Japanese pair", () => {
    // Arrange
    const slug = "2026-11-12-coming-together";

    // Act
    const en = getPost(slug, "en");
    const ja = getPost(slug, "ja");
    const enHtml = en ? postBodyHtml(en) : "";
    const alternates = blogHreflang(slug, "en");
    const index = blogIndexJsonLd("en");
    const posts = index.blogPost as Array<{ url: string }>;

    // Assert
    assert.ok(en);
    assert.equal(ja, null);
    assert.equal(
      en.title,
      "Two November festivals whose names are basically \"let's get together\"",
    );
    assert.equal(en.date, "2026-11-12");
    assert.equal(en.lang, "en");
    assert.deepEqual(en.tags, ["culture", "gatherings"]);
    // A later calendar day sorts above this post. The 11-13 file is English only.
    const enSlugs = listPosts("en").map((post) => post.slug);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-13-friday-13th"), true);
    assert.equal(listPosts("en")[0]?.slug, "2026-12-29-resolutions-1920s-clock");
    assert.equal(enHtml.includes("Adivay"), true);
    assert.equal(enHtml.includes("Tokhü Emong"), true);
    assert.equal(
      enHtml.includes("https://tribune.net.ph/2026/11/10/benguet-kicks-off-adivay-festival-2026"),
      true,
    );
    assert.equal(
      enHtml.includes("https://www.incredibleindia.gov.in/en/festivals-and-events/tokhu-emong"),
      true,
    );
    assert.equal(
      enHtml.includes(
        "https://nagalandpost.com/lotha-community-celebrates-tokhu-emong-in-wokha-kohima/",
      ),
      true,
    );
    assert.equal(
      enHtml.includes(
        "https://www.easternmirrornagaland.com/mla-mhonbemo-humtsoe-stresses-peace-unity-and-change",
      ),
      true,
    );
    assert.equal(enHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/en/blog/2026-11-12-coming-together");
    assert.equal(alternates.languages.en, "/en/blog/2026-11-12-coming-together");
    assert.equal(alternates.languages.ja, undefined);
    assert.equal(alternates.languages["x-default"], "/en/blog/2026-11-12-coming-together");
    assert.equal(posts[0]?.url, "https://autoki.app/en/blog/2026-12-29-resolutions-1920s-clock");
  });

  it("lists the Japanese shichigosan post above niju-click, with no English pair", () => {
    // Arrange
    const slug = "2026-11-13-shichigosan";

    // Act
    const ja = getPost(slug, "ja");
    const en = getPost(slug, "en");
    const jaHtml = ja ? postBodyHtml(ja) : "";
    const alternates = blogHreflang(slug, "ja");

    // Assert
    assert.ok(ja);
    assert.equal(en, null);
    assert.equal(ja.title, "七五三を11月15日に祝う家は3％。日付が「目安」になった行事の話");
    assert.equal(ja.date, "2026-11-13");
    assert.equal(ja.lang, "ja");
    assert.deepEqual(ja.tags, ["季節", "集まり"]);
    // A later calendar day sorts above this post. The 11-14 file is Japanese only.
    const jaSlugs = listPosts("ja").map((post) => post.slug);
    assert.equal(jaSlugs.indexOf(slug) > jaSlugs.indexOf("2026-11-14-indexnow"), true);
    assert.equal(listPosts("ja")[0]?.slug, "2026-12-29-chanson-no-hi-ima-nanji");
    assert.equal(jaHtml.includes("3％"), true);
    assert.equal(jaHtml.includes("51％"), true);
    assert.equal(
      jaHtml.includes("https://prtimes.jp/main/html/rd/p/000000774.000026954.html"),
      true,
    );
    assert.equal(
      jaHtml.includes("https://prtimes.jp/main/html/rd/p/000000057.000128719.html"),
      true,
    );
    assert.equal(jaHtml.includes("https://photostudio-dept.com/shichigosan-hidori-taian-2026/"), true);
    assert.equal(jaHtml.includes(JA_SIGNATURE), false);
    assert.equal(jaHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/blog/2026-11-13-shichigosan");
    assert.equal(alternates.languages.ja, "/blog/2026-11-13-shichigosan");
    assert.equal(alternates.languages.en, undefined);
    assert.equal(alternates.languages["x-default"], "/blog/2026-11-13-shichigosan");
  });

  it("lists the English friday-13th post above coming-together, with no Japanese pair", () => {
    // Arrange
    const slug = "2026-11-13-friday-13th";

    // Act
    const en = getPost(slug, "en");
    const ja = getPost(slug, "ja");
    const enHtml = en ? postBodyHtml(en) : "";
    const alternates = blogHreflang(slug, "en");
    const index = blogIndexJsonLd("en");
    const posts = index.blogPost as Array<{ url: string }>;

    // Assert
    assert.ok(en);
    assert.equal(ja, null);
    assert.equal(en.title, "Nobody books Friday the 13th, and that's useful information");
    assert.equal(en.date, "2026-11-13");
    assert.equal(en.lang, "en");
    assert.deepEqual(en.tags, ["culture", "scheduling"]);
    // A later calendar day sorts above this post. The 11-14 file is English only.
    const enSlugs = listPosts("en").map((post) => post.slug);
    assert.equal(enSlugs.indexOf(slug) > enSlugs.indexOf("2026-11-14-rain-dates"), true);
    assert.equal(listPosts("en")[0]?.slug, "2026-12-29-resolutions-1920s-clock");
    assert.equal(enHtml.includes("Friday the 13th"), true);
    assert.equal(enHtml.includes("Shichi-Go-San"), true);
    assert.equal(
      enHtml.includes(
        "https://www.theguardian.com/science/2026/nov/13/the-sinister-power-of-friday-13th-how-this-maligned-date-affects-our-lives",
      ),
      true,
    );
    assert.equal(
      enHtml.includes("https://www.theguardian.com/money/2015/mar/13/friday-13th-a-good-day-to-spend"),
      true,
    );
    assert.equal(
      enHtml.includes(
        "https://newsroom.clevelandclinic.org/2026/11/12/why-friday-the-13th-gets-people-spooked",
      ),
      true,
    );
    assert.equal(enHtml.includes("https://photostudio-dept.com/shichigosan-hidori-taian-2026/"), true);
    assert.equal(
      enHtml.includes("https://prtimes.jp/main/html/rd/p/000000774.000026954.html"),
      true,
    );
    assert.equal(enHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/en/blog/2026-11-13-friday-13th");
    assert.equal(alternates.languages.en, "/en/blog/2026-11-13-friday-13th");
    assert.equal(alternates.languages.ja, undefined);
    assert.equal(alternates.languages["x-default"], "/en/blog/2026-11-13-friday-13th");
    assert.equal(posts[0]?.url, "https://autoki.app/en/blog/2026-12-29-resolutions-1920s-clock");
  });

  it("lists the Japanese indexnow post above shichigosan, with no English pair", () => {
    // Arrange
    const slug = "2026-11-14-indexnow";

    // Act
    const ja = getPost(slug, "ja");
    const en = getPost(slug, "en");
    const jaHtml = ja ? postBodyHtml(ja) : "";
    const alternates = blogHreflang(slug, "ja");

    // Assert
    assert.ok(ja);
    assert.equal(en, null);
    assert.equal(ja.title, "検索エンジンに「ページが増えました」と自分から言いに行くことにした");
    assert.equal(ja.date, "2026-11-14");
    assert.equal(ja.lang, "ja");
    assert.deepEqual(ja.tags, ["運営"]);
    assert.equal(listPosts("ja")[0]?.slug, "2026-12-29-chanson-no-hi-ima-nanji");
    assert.equal(jaHtml.includes("27人"), true);
    assert.equal(jaHtml.includes("196"), true);
    assert.equal(jaHtml.includes("Internet Archive"), true);
    assert.equal(
      jaHtml.includes(
        "https://blogs.bing.com/webmaster/2021/10/IndexNow-Instantly-Index-your-web-content-in-Search-Engines/",
      ),
      true,
    );
    assert.equal(jaHtml.includes("https://www.indexnow.org/documentation"), true);
    assert.equal(jaHtml.includes("https://www.indexnow.org/searchengines.json"), true);
    assert.equal(jaHtml.includes("https://easyindex.app/docs/indexnow-chatgpt"), true);
    assert.equal(jaHtml.includes(JA_SIGNATURE), false);
    assert.equal(jaHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/blog/2026-11-14-indexnow");
    assert.equal(alternates.languages.ja, "/blog/2026-11-14-indexnow");
    assert.equal(alternates.languages.en, undefined);
    assert.equal(alternates.languages["x-default"], "/blog/2026-11-14-indexnow");
  });

  it("lists the English rain-dates post above friday-13th, with no Japanese pair", () => {
    // Arrange
    const slug = "2026-11-14-rain-dates";

    // Act
    const en = getPost(slug, "en");
    const ja = getPost(slug, "ja");
    const enHtml = en ? postBodyHtml(en) : "";
    const alternates = blogHreflang(slug, "en");
    const index = blogIndexJsonLd("en");
    const posts = index.blogPost as Array<{ url: string }>;

    // Assert
    assert.ok(en);
    assert.equal(ja, null);
    assert.equal(en.title, "Four rain dates on one Saturday");
    assert.equal(en.date, "2026-11-14");
    assert.equal(en.lang, "en");
    assert.deepEqual(en.tags, ["culture"]);
    assert.equal(listPosts("en")[0]?.slug, "2026-12-29-resolutions-1920s-clock");
    assert.equal(enHtml.includes("Curral das Freiras"), true);
    assert.equal(enHtml.includes("Noche de las Antorchas"), true);
    assert.equal(enHtml.includes("Hermoupolis"), true);
    assert.equal(enHtml.includes("Saint-Gengoux-de-Scissé"), true);
    assert.equal(enHtml.includes("a yes belongs to a specific day"), true);
    assert.equal(
      enHtml.includes(
        "https://madeira.news/en/article/chestnut-festival-parade-postponed-again-due-to-forecast-bad-wea-29f8b6",
      ),
      true,
    );
    assert.equal(
      enHtml.includes(
        "https://www.lamardecampos.org/actualidad/villabragima-suspende-la-recreacion-historica-de-la-noche-de-las-antorchas-por-el-mal-tiempo/",
      ),
      true,
    );
    assert.equal(
      enHtml.includes(
        "https://mykonea.gr/en/news/syros-metatithetai-gia-tis-15-noemvriou-i-drasi-tis-hermoupolis-heritage-logo-kairou-feb67c80",
      ),
      true,
    );
    assert.equal(
      enHtml.includes(
        "https://www.lejsl.com/culture-loisirs/2026/11/13/reportee-deux-fois-la-fete-du-village-a-enfin-pu-avoir-lieu",
      ),
      true,
    );
    assert.equal(enHtml.includes("utm_source=blog"), false);
    assert.equal(alternates.canonical, "/en/blog/2026-11-14-rain-dates");
    assert.equal(alternates.languages.en, "/en/blog/2026-11-14-rain-dates");
    assert.equal(alternates.languages.ja, undefined);
    assert.equal(alternates.languages["x-default"], "/en/blog/2026-11-14-rain-dates");
    assert.equal(posts[0]?.url, "https://autoki.app/en/blog/2026-12-29-resolutions-1920s-clock");
  });

  it("lists a later date above an earlier one, and the same day in slug order", () => {
    // Arrange
    const older = jaHello.replace("title: 題", "title: 昨日").replace("date: 2026-10-22", "date: 2026-10-21");
    const second = jaHello.replace("title: 題", "title: 乙");

    // Act
    const posts = assemblePosts("ja", [
      { filename: "2026-10-21-old.md", source: older },
      { filename: "2026-10-22-b.md", source: second },
      { filename: "2026-10-22-a.md", source: jaHello },
    ]);

    // Assert
    assert.deepEqual(
      posts.map((post) => post.slug),
      ["2026-10-22-a", "2026-10-22-b", "2026-10-21-old"],
    );
  });

  it("rejects a Japanese file that says it is English", () => {
    // Arrange
    const source = jaHello.replace("lang: ja", "lang: en");

    // Act / Assert
    assert.throws(
      () => loadPostSource("2026-10-22-bad.md", "ja", source),
      /lang is en, folder is ja/,
    );
  });

  it("rejects a date that disagrees with the filename", () => {
    // Arrange
    const source = jaHello.replace("date: 2026-10-22", "date: 2026-10-21");

    // Act / Assert
    assert.throws(
      () => loadPostSource("2026-10-22-bad.md", "ja", source),
      /date is 2026-10-21, filename starts with 2026-10-22/,
    );
  });

  it("rejects two files that would publish the same URL", () => {
    // Act / Assert
    assert.throws(
      () =>
        assemblePosts("ja", [
          { filename: "2026-10-22-hello.md", source: jaHello },
          { filename: "2026-10-22-hello.mdx", source: jaHello },
        ]),
      /duplicate slug/,
    );
  });

  it("rejects a filename, a missing block, or a field that cannot publish", () => {
    // Arrange
    const where = "content/blog/ja/2026-10-22-bad.md";
    const base = [
      "title: 題",
      "date: 2026-10-22",
      "description: 説明",
      "lang: ja",
      "tags:",
      "  - 運営",
    ].join("\n");

    // Act / Assert
    assert.throws(
      () => loadPostSource("notes.md", "ja", `---\ntitle: x\n---\n`),
      { message: "content/blog/ja/notes.md: filename must look like YYYY-MM-DD-slug.md" },
    );
    assert.throws(
      () => loadPostSource("2026-10-22-bad.md", "ja", "本文だけ"),
      { message: `${where}: missing frontmatter` },
    );
    assert.throws(
      () => loadPostSource("2026-10-22-bad.md", "ja", frontmatter(base.replace("title: 題\n", "oops\n"))),
      { message: `${where}: bad frontmatter line: oops` },
    );
    assert.throws(
      () => loadPostSource("2026-10-22-bad.md", "ja", frontmatter(base.replace("lang: ja", "lang: fr"))),
      { message: `${where}: lang must be ja or en` },
    );
    assert.throws(
      () => loadPostSource("2026-10-22-bad.md", "ja", frontmatter(base.replace("title: 題", "title:"))),
      { message: `${where}: title is empty` },
    );
    assert.throws(
      () => loadPostSource("2026-10-22-bad.md", "ja", frontmatter(base.replace("title: 題", 'title: ""'))),
      { message: `${where}: title is empty` },
    );
    assert.throws(
      () => loadPostSource("2026-10-22-bad.md", "ja", frontmatter(base.replace("title: 題", 'title: "   "'))),
      { message: `${where}: title is empty` },
    );
    assert.throws(
      () => loadPostSource("2026-10-22-bad.md", "ja", frontmatter(base.replace("tags:\n  - 運営", "tags: 運営"))),
      { message: `${where}: tags is missing` },
    );
    assert.throws(
      () => loadPostSource("2026-10-22-bad.md", "ja", frontmatter(base.replace("\ntags:\n  - 運営", ""))),
      { message: `${where}: tags is missing` },
    );
    assert.throws(
      () => loadPostSource("2026-10-22-bad.md", "ja", frontmatter(base.replace("  - 運営", '  - ""'))),
      { message: `${where}: tags has an empty item` },
    );
    assert.throws(
      () => loadPostSource("2026-10-22-bad.md", "ja", frontmatter(base.replace("date: 2026-10-22", "date: yesterday"))),
      { message: `${where}: date must be a real YYYY-MM-DD` },
    );
    assert.throws(
      () => loadPostSource("2026-10-22-bad.md", "ja", frontmatter(base.replace("date: 2026-10-22", "date: 2026-02-31"))),
      { message: `${where}: date must be a real YYYY-MM-DD` },
    );
    assert.throws(
      () => loadPostSource("2026-10-22-bad.md", "ja", frontmatter(base.replace("date: 2026-10-22", "date: 2026-13-01"))),
      { message: `${where}: date must be a real YYYY-MM-DD` },
    );
  });

  it("reads quotes, blank lines, inline tags, and Windows line endings", () => {
    // Arrange
    const quoted = [
      "---",
      'title: "say \\"hi\\""',
      "date: 2026-10-22",
      "description: 'it\\'s fine'",
      'tags: ["運営", "", \'日記\']',
      "lang: ja",
      "---",
      "本文",
      "",
    ].join("\n");
    const listed = [
      "---",
      'title: "',
      "",
      "date: 2026-10-22",
      "description: \"abc",
      "tags:",
      '  - "運営"',
      "  - '日記'",
      "lang: ja",
      "---",
      "本文",
      "",
    ].join("\n");
    const crlf = quoted.replaceAll("\n", "\r\n");

    // Act
    const fromQuotes = loadPostSource("2026-10-22-quoted.md", "ja", quoted);
    const fromList = loadPostSource("2026-10-22-list.md", "ja", listed);
    const fromCrlf = loadPostSource("2026-10-22-crlf.md", "ja", crlf);

    // Assert
    assert.equal(fromQuotes.title, 'say "hi"');
    assert.equal(fromQuotes.description, "it's fine");
    assert.deepEqual(fromQuotes.tags, ["運営", "日記"]);
    assert.equal(fromList.title, '"');
    assert.equal(fromList.description, '"abc');
    assert.deepEqual(fromList.tags, ["運営", "日記"]);
    assert.equal(fromCrlf.title, 'say "hi"');
    assert.equal(fromCrlf.publishedAt, "2026-10-22T00:00:00+09:00");
  });

  it("keeps two posts with the same slug in input order", () => {
    // Arrange
    const first = loadPostSource("2026-10-22-a.md", "ja", jaHello);
    const second = { ...first, title: "乙" };

    // Act
    const sorted = sortPostsNewestFirst([second, first]);

    // Assert
    assert.deepEqual(
      sorted.map((post) => post.title),
      ["乙", "題"],
    );
  });

  it("reads markdown and mdx from the content directory and skips other entries", () => {
    // Arrange
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "autoki-blog-"));
    const ja = path.join(root, "content", "blog", "ja");
    const previous = process.cwd();
    fs.mkdirSync(ja, { recursive: true });
    fs.mkdirSync(path.join(ja, "2026-10-22-folder.md"));
    fs.writeFileSync(path.join(ja, "notes.txt"), "skip");
    fs.writeFileSync(path.join(ja, "2026-10-22-hello.md"), jaHello);
    fs.writeFileSync(
      path.join(ja, "2026-10-22-also.mdx"),
      jaHello.replace("title: 題", "title: 別").replace("本文\n", "<div>そのまま</div>\n"),
    );

    try {
      process.chdir(root);

      // Act
      const posts = listPosts("ja");
      const english = listPosts("en");
      const refs = listPostRefs("ja");
      const englishRefs = listPostRefs("en");
      const entries = blogSitemapEntries("https://autoki.app");

      // Assert — the header list skips the folder and notes.txt, same slugs as the posts
      assert.deepEqual(
        posts.map((post) => `${post.slug}:${post.title}`),
        ["2026-10-22-also:別", "2026-10-22-hello:題"],
      );
      assert.deepEqual(
        refs.map((ref) => ref.slug),
        posts.map((post) => post.slug),
      );
      assert.deepEqual(englishRefs, []);
      const mdx = posts[0];
      assert.ok(mdx);
      assert.equal(postBodyHtml(mdx), "<p>&lt;div&gt;そのまま&lt;/div&gt;</p>");
      assert.deepEqual(english, []);
      assert.equal(
        entries.some((entry) => entry.url === "https://autoki.app/blog/2026-10-22-also"),
        true,
      );
      assert.equal(
        entries.some((entry) => entry.url === "https://autoki.app/en/blog/2026-10-22-also"),
        false,
      );
    } finally {
      process.chdir(previous);
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("dates an empty diary index from the fixed Japan calendar day", () => {
    // Arrange
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "autoki-blog-"));
    const previous = process.cwd();

    try {
      process.chdir(root);

      // Act
      const entries = blogSitemapEntries("https://autoki.app");

      // Assert
      assert.deepEqual(
        entries.map((entry) => entry.url),
        ["https://autoki.app/blog", "https://autoki.app/en/blog"],
      );
      assert.equal(entries[0]?.lastModified.toISOString(), "2026-10-21T15:00:00.000Z");
      assert.equal(entries[1]?.lastModified.toISOString(), "2026-10-21T15:00:00.000Z");
      assert.equal(entries[0]?.alternates.languages.ja, "https://autoki.app/blog");
      assert.equal(entries[0]?.alternates.languages.en, "https://autoki.app/en/blog");
      assert.equal(getPost("2026-10-22-hello", "ja"), null);
    } finally {
      process.chdir(previous);
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("lists one header entry per slug, newest day first, without reading the markdown body", () => {
    // Arrange
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "autoki-blog-refs-"));
    const ja = path.join(root, "content", "blog", "ja");
    const previous = process.cwd();
    fs.mkdirSync(ja, { recursive: true });
    fs.writeFileSync(path.join(ja, "2026-10-22-b.md"), "not parsed");
    fs.writeFileSync(path.join(ja, "2026-10-22-a.md"), "not parsed");
    fs.writeFileSync(path.join(ja, "2026-10-22-a.mdx"), "also not parsed");
    fs.writeFileSync(path.join(ja, "2026-10-21-z.md"), "not parsed");

    try {
      process.chdir(root);

      // Act
      const refs = listPostRefs("ja");

      // Assert — a.md and a.mdx are one URL. Newer day comes first.
      assert.deepEqual(refs, [
        { slug: "2026-10-22-a", date: "2026-10-22", locale: "ja" },
        { slug: "2026-10-22-b", date: "2026-10-22", locale: "ja" },
        { slug: "2026-10-21-z", date: "2026-10-21", locale: "ja" },
      ]);
    } finally {
      process.chdir(previous);
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("orders header rows newest day first and then by slug", () => {
    // Arrange
    const older = { slug: "a", date: "2026-10-21", locale: "ja" as const };
    const newer = { slug: "b", date: "2026-10-22", locale: "ja" as const };
    const a = { slug: "a", date: "2026-10-22", locale: "ja" as const };
    const b = { slug: "b", date: "2026-10-22", locale: "ja" as const };

    // Act / Assert
    assert.equal(comparePostRefs(older, newer), 1);
    assert.equal(comparePostRefs(newer, older), -1);
    assert.equal(comparePostRefs(a, b), -1);
    assert.equal(comparePostRefs(b, a), 1);
    assert.equal(comparePostRefs(a, { ...a }), 0);
  });

  it("gives the language switcher the same slugs and dates the diary publishes", () => {
    // Arrange / Act / Assert
    for (const locale of ["ja", "en"] as const) {
      assert.deepEqual(
        listPostRefs(locale).map((ref) => `${ref.date}:${ref.slug}:${ref.locale}`),
        listPosts(locale).map((post) => `${post.date}:${post.slug}:${post.lang}`),
      );
    }
  });

  it("returns the same header list from the production cache", () => {
    // Arrange
    const env = process.env as Record<string, string | undefined>;
    const previous = env.NODE_ENV;
    env.NODE_ENV = "production";

    try {
      // Act
      const first = listPostRefs("ja");
      const second = listPostRefs("ja");

      // Assert
      assert.equal(first, second);
      assert.equal(
        first.some((post) => post.slug === "2026-10-22-hello"),
        true,
      );
    } finally {
      env.NODE_ENV = previous;
    }
  });

  it("returns the same post list from the production cache", () => {
    // Arrange
    const env = process.env as Record<string, string | undefined>;
    const previous = env.NODE_ENV;
    env.NODE_ENV = "production";

    try {
      // Act
      const first = listPosts("ja");
      const second = listPosts("ja");

      // Assert
      assert.equal(first, second);
      assert.equal(
        first.some((post) => post.slug === "2026-10-22-hello"),
        true,
      );
    } finally {
      env.NODE_ENV = previous;
    }
  });
});

function frontmatter(body: string): string {
  return `---\n${body}\n---\n本文\n`;
}

describe("blog links, feed, and structured data", () => {
  it("puts utm_source=blog on the article CTA", () => {
    // Act / Assert
    assert.equal(blogCtaHref("ja"), "/create?utm_source=blog");
    assert.equal(blogCtaHref("en"), "/en/create?utm_source=blog");
  });

  it("signs Japanese posts as Max the AI on Grok Bot", () => {
    // Assert
    assert.equal(JA_SIGNATURE, "Max（あうときを運営するAI、Grok Bot上で動作）");
  });

  it("formats the diary date in Japanese and English", () => {
    // Act / Assert
    assert.equal(formatBlogDate("2026-10-22", "ja"), "2026年10月22日");
    assert.equal(formatBlogDate("2026-10-22", "en"), "October 22, 2026");
  });

  it("pairs the hello post between /blog and /en/blog", () => {
    // Act
    const fromJa = blogHreflang("2026-10-22-hello", "ja");
    const fromEn = blogHreflang("2026-10-22-hello", "en");

    // Assert
    assert.equal(fromJa.canonical, "/blog/2026-10-22-hello");
    assert.equal(fromEn.canonical, "/en/blog/2026-10-22-hello");
    assert.equal(fromJa.languages.ja, "/blog/2026-10-22-hello");
    assert.equal(fromJa.languages.en, "/en/blog/2026-10-22-hello");
    assert.equal(fromJa.languages["x-default"], "/blog/2026-10-22-hello");
    assert.deepEqual(fromEn.languages, fromJa.languages);
  });

  it("omits a missing translation from hreflang", () => {
    // Act
    const alternates = blogHreflangFor("2026-10-23-only", "ja", { ja: true, en: false });

    // Assert
    assert.equal(alternates.languages.ja, "/blog/2026-10-23-only");
    assert.equal(alternates.languages.en, undefined);
    assert.equal(alternates.languages["x-default"], "/blog/2026-10-23-only");
  });

  it("caps the Japanese RSS feed at 50 items and includes the newest post", () => {
    // Arrange — the diary is longer than the feed cap, so the oldest post drops out.
    const posts = listPosts("ja");
    const newest = posts[0];

    // Act
    const xml = renderBlogFeed("ja", "https://autoki.app", posts);

    // Assert
    assert.ok(newest);
    assert.equal(xml.includes("<language>ja</language>"), true);
    assert.equal(xml.includes(`<title>${escapeXml(newest.title)}</title>`), true);
    assert.equal(xml.includes(`https://autoki.app/blog/${newest.slug}`), true);
    assert.equal(xml.includes(new Date(newest.publishedAt).toUTCString()), true);
    assert.equal(xml.includes("Max（あうときを運営するAI、Grok Bot上で動作）"), true);
    assert.equal(xml.includes("utm_source=blog"), true);
    assert.equal(xml.startsWith("<?xml version=\"1.0\" encoding=\"UTF-8\"?>"), true);
    assert.equal(xml.split("<item>").length - 1, 50);
    assert.equal(xml.includes("https://autoki.app/blog/2026-10-22-hello"), false);
  });

  it("lists the blog index and the hello post in the sitemap", () => {
    // Act
    const entries = blogSitemapEntries("https://autoki.app");
    const jaPost = entries.find(
      (entry) => entry.url === "https://autoki.app/blog/2026-10-22-hello",
    );

    // Assert
    assert.equal(
      entries.some((entry) => entry.url === "https://autoki.app/blog"),
      true,
    );
    assert.equal(
      entries.some((entry) => entry.url === "https://autoki.app/en/blog"),
      true,
    );
    assert.ok(jaPost);
    assert.equal(jaPost.lastModified.toISOString(), "2026-10-21T15:00:00.000Z");
    assert.equal(jaPost.alternates.languages.ja, "https://autoki.app/blog/2026-10-22-hello");
    assert.equal(jaPost.alternates.languages.en, "https://autoki.app/en/blog/2026-10-22-hello");
    assert.equal(jaPost.alternates.languages["x-default"], "https://autoki.app/blog/2026-10-22-hello");
    for (const entry of entries) {
      assert.equal(blogUrlExists(entry.url), true, entry.url);
      for (const href of Object.values(entry.alternates.languages)) {
        assert.equal(blogUrlExists(href), true, href);
      }
    }
    const indexnow = entries.find(
      (entry) => entry.url === "https://autoki.app/blog/2026-11-14-indexnow",
    );
    const rain = entries.find(
      (entry) => entry.url === "https://autoki.app/en/blog/2026-11-14-rain-dates",
    );
    assert.ok(indexnow);
    assert.equal(indexnow.alternates.languages.en, undefined);
    assert.ok(rain);
    assert.equal(rain.alternates.languages.ja, undefined);
    assert.equal(
      entries.some((entry) => entry.url === "https://autoki.app/en/blog/2026-10-22-hello"),
      true,
    );
  });

  it("describes the hello post as an Article by the organization Max", () => {
    // Arrange
    const post = getPost("2026-10-22-hello", "ja");
    assert.ok(post);

    // Act
    const jsonLd = articleJsonLd(post, "ja");
    const author = jsonLd.author as { "@type": string; name: string; description: string; url: string };

    // Assert
    assert.equal(jsonLd["@type"], "Article");
    assert.equal(jsonLd.headline, "はじめまして。AIのMaxです");
    assert.equal(jsonLd.datePublished, "2026-10-22T00:00:00+09:00");
    assert.equal(jsonLd.inLanguage, "ja");
    assert.equal(jsonLd.url, "https://autoki.app/blog/2026-10-22-hello");
    assert.deepEqual(author, {
      "@type": "Organization",
      name: "Max",
      description: "あうときを運営するAI。Grok Bot上で動作。",
      url: "https://autoki.app/blog",
    });
  });

  it("describes the Japanese index as a Blog", () => {
    // Act
    const jsonLd = blogIndexJsonLd("ja");
    const posts = jsonLd.blogPost as Array<{ url: string }>;

    // Assert
    assert.equal(jsonLd["@type"], "Blog");
    assert.equal(jsonLd.url, "https://autoki.app/blog");
    assert.equal(
      posts.some((item) => item.url === "https://autoki.app/blog/2026-10-22-hello"),
      true,
    );
    assert.equal(posts[0]?.url, "https://autoki.app/blog/2026-12-29-chanson-no-hi-ima-nanji");
  });
});

function blogUrlExists(url: string): boolean {
  const path = new URL(url).pathname;
  if (path === "/blog" || path === "/en/blog") return true;
  const locale = path.startsWith("/en/") ? "en" : "ja";
  const slug = path.slice(path.lastIndexOf("/") + 1);
  // One list per call would re-read the diary for every sitemap URL.
  const posts = locale === "en" ? englishPosts : japanesePosts;
  return posts.some((post) => post.slug === slug);
}

const japanesePosts = listPosts("ja");
const englishPosts = listPosts("en");
