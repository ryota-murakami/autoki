import assert from "node:assert/strict";
import { afterEach, describe, it, vi } from "vitest";

vi.mock("next/navigation", async () => {
  const actual = await vi.importActual<typeof import("next/navigation")>("next/navigation");
  return {
    ...actual,
    usePathname: () => "/",
    useSearchParams: () => new URLSearchParams(),
    useRouter: () => ({
      replace: () => undefined,
      push: () => undefined,
      refresh: () => undefined,
    }),
  };
});
import { createClient } from "@libsql/client";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactElement, ReactNode } from "react";
import { BlogIndexView } from "@/components/blog/blog-index-view";
import { BlogProse } from "@/components/blog/blog-prose";
import { SettingSwitch } from "@/components/setting-switch";
import { WebApplicationJsonLd } from "@/components/web-application-json-ld";
import { I18nProvider } from "@/lib/i18n/provider";
import { MeetingPlannerPage } from "@/components/meeting-planner-page";
import { ensureDb, resetDbForTests, setDbClientForTests } from "@/lib/db";
import { events } from "@/lib/db/schema";
import { inter, notoSansJp, notoSansKr } from "@/app/fonts";
import manifest from "@/app/manifest";
import sitemap from "@/app/sitemap";
import JapaneseLayout, { viewport as jaViewport } from "@/app/_pages/ja/document";
import EnglishLayout, { viewport as enViewport } from "@/app/_pages/en/document";
import KoreanLayout, { viewport as koViewport } from "@/app/_pages/ko/document";
import JapaneseNotFound from "@/app/_pages/ja/not-found";
import EnglishNotFound from "@/app/_pages/en/not-found";
import KoreanNotFound from "@/app/_pages/ko/not-found";
import RootNotFound from "@/app/not-found";
import JapaneseHome from "@/app/_pages/ja/page";
import EnglishHome from "@/app/_pages/en/page";
import KoreanHome from "@/app/_pages/ko/page";
import JapaneseCreateLayout, { metadata as jaCreateMetadata } from "@/app/_pages/ja/create/layout";
import EnglishCreateLayout, { metadata as enCreateMetadata } from "@/app/_pages/en/create/layout";
import KoreanCreateLayout, { metadata as koCreateMetadata } from "@/app/_pages/ko/create/layout";
import JapaneseDemo, { metadata as jaDemoMetadata } from "@/app/_pages/ja/demo/page";
import EnglishDemo, { metadata as enDemoMetadata } from "@/app/_pages/en/demo/page";
import KoreanDemo, { metadata as koDemoMetadata } from "@/app/_pages/ko/demo/page";
import JapaneseEventLayout, { metadata as jaEventLayoutMetadata } from "@/app/_pages/ja/e/layout";
import EnglishEventLayout, { metadata as enEventLayoutMetadata } from "@/app/_pages/en/e/layout";
import KoreanEventLayout, { metadata as koEventLayoutMetadata } from "@/app/_pages/ko/e/layout";
import JapaneseUnknown from "@/app/_pages/ja/unknown/page";
import EnglishUnknown from "@/app/_pages/en/unknown/page";
import KoreanUnknown from "@/app/_pages/ko/unknown/page";
import JaShare, { generateMetadata as jaShareMetadata } from "@/app/_pages/ja/e/share";
import EnShare, { generateMetadata as enShareMetadata } from "@/app/_pages/en/e/share";
import KoShare, { generateMetadata as koShareMetadata } from "@/app/_pages/ko/e/share";
import JaCreated, { generateMetadata as jaCreatedMetadata } from "@/app/_pages/ja/e/created/page";
import EnCreated, { generateMetadata as enCreatedMetadata } from "@/app/_pages/en/e/created/page";
import KoCreated, { generateMetadata as koCreatedMetadata } from "@/app/_pages/ko/e/created/page";
import JaEdit, { generateMetadata as jaEditMetadata } from "@/app/_pages/ja/e/edit/page";
import EnEdit, { generateMetadata as enEditMetadata } from "@/app/_pages/en/e/edit/page";
import KoEdit, { generateMetadata as koEditMetadata } from "@/app/_pages/ko/e/edit/page";
import JaResults, { generateMetadata as jaResultsMetadata } from "@/app/_pages/ja/e/results/page";
import EnResults, { generateMetadata as enResultsMetadata } from "@/app/_pages/en/e/results/page";
import KoResults, { generateMetadata as koResultsMetadata } from "@/app/_pages/ko/e/results/page";
import JaOg from "@/app/(ja)/e/[id]/opengraph-image";
import EnOg from "@/app/(en)/en/e/[id]/opengraph-image";
import KoOg from "@/app/(ko)/ko/e/[id]/opengraph-image";
import JaBlogIndex from "@/app/_pages/ja/blog-index";
import EnBlogIndex from "@/app/_pages/en/blog-index";
import JaBlogArticle, {
  generateMetadata as jaBlogArticleMetadata,
  generateStaticParams as jaBlogParams,
} from "@/app/_pages/ja/blog-slug/page";
import EnBlogArticle, {
  generateMetadata as enBlogArticleMetadata,
  generateStaticParams as enBlogParams,
} from "@/app/_pages/en/blog-slug/page";
import { GET as jaFeed } from "@/app/blog/feed.xml/route";
import { GET as enFeed } from "@/app/en/blog/feed.xml/route";
import { listPosts } from "@/lib/blog/posts";
import { GET as llmsGet, HEAD as llmsHead } from "@/app/llms.txt/route";
import JaCompare, {
  generateMetadata as jaCompareMetadata,
  generateStaticParams as jaCompareParams,
} from "@/app/[locale]/hikaku/[slug]/page";
import EnCompare, {
  generateMetadata as enCompareMetadata,
  generateStaticParams as enCompareParams,
} from "@/app/[locale]/alternatives/[slug]/page";
import JaCompareIndex from "@/app/[locale]/hikaku/page";
import EnCompareIndex, {
  generateMetadata as enCompareIndexMetadata,
  generateStaticParams as enCompareIndexParams,
} from "@/app/[locale]/alternatives/page";
import JaUse, {
  generateMetadata as jaUseMetadata,
  generateStaticParams as jaUseParams,
} from "@/app/[locale]/tsukaikata/[slug]/page";
import EnUse, {
  generateMetadata as enUseMetadata,
  generateStaticParams as enUseParams,
} from "@/app/_pages/en/use-cases/slug/page";
import KoUse, {
  generateMetadata as koUseMetadata,
  generateStaticParams as koUseParams,
} from "@/app/_pages/ko/use-cases/slug/page";
import JaUseIndex from "@/app/[locale]/tsukaikata/page";
import EnUseIndex from "@/app/_pages/en/use-cases/page";
import KoUseIndex from "@/app/_pages/ko/use-cases/page";
import JaTimeIndex from "@/app/[locale]/jisa/page";
import EnTimeIndex from "@/app/[locale]/time-difference/page";
import JaTimePair, {
  generateMetadata as jaTimeMetadata,
  generateStaticParams as jaTimeParams,
} from "@/app/[locale]/jisa/[slug]/page";
import EnTimePair, {
  generateMetadata as enTimeMetadata,
  generateStaticParams as enTimeParams,
} from "@/app/[locale]/time-difference/[slug]/page";
import JaPlanner from "@/app/[locale]/jisa/keisan/page";
import EnPlanner from "@/app/[locale]/meeting-planner/page";
import type { Block } from "@/lib/blog/markdown";

const NOT_FOUND = "NEXT_HTTP_ERROR_FALLBACK;404";
const EVENT_ID = "evtPages01";
const FIXED_ID = "evtPages02";

function html(node: ReactNode): string {
  return renderToStaticMarkup(node as ReactElement);
}

/** JSON-LD nodes in the order the page printed the script tags. */
function jsonLdNodes(markup: string): Array<Record<string, unknown>> {
  const nodes: Array<Record<string, unknown>> = [];
  for (const match of markup.matchAll(
    /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,
  )) {
    nodes.push(JSON.parse(match[1]) as Record<string, unknown>);
  }
  return nodes;
}

/** Read text the server already put on elements, without rendering a client child. */
function textOf(node: ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (typeof node === "object" && "props" in node) {
    return textOf((node as ReactElement<{ children?: ReactNode }>).props.children);
  }
  return "";
}

function isNotFound(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    (error as { digest?: string }).digest === NOT_FOUND
  );
}

describe("document shell", () => {
  it("puts the Japanese, English, and Korean font variables on the document", () => {
    // Arrange / Act
    const ja = html(JapaneseLayout({ children: "本文" }));
    const en = html(EnglishLayout({ children: "Body" }));
    const ko = html(KoreanLayout({ children: "본문" }));

    // Assert — the shim echoes the variable fonts.ts asked the compiler for
    assert.equal(notoSansJp.variable, "--font-noto-sans-jp");
    assert.equal(inter.variable, "--font-inter");
    assert.equal(notoSansKr.variable, "--font-noto-sans-kr");
    assert.match(ja, /lang="ja"/);
    assert.match(ja, /--font-noto-sans-jp/);
    assert.match(ja, /--font-inter/);
    assert.doesNotMatch(ja, /--font-noto-sans-kr/);
    assert.match(ja, /本文/);
    assert.match(en, /lang="en"/);
    assert.match(en, /Body/);
    assert.match(ko, /lang="ko"/);
    assert.match(ko, /--font-noto-sans-kr/);
    assert.match(ko, /본문/);
  });

  it("keeps the light theme-color green and paints the dark browser chrome #121212", () => {
    // Arrange / Act
    const expected = [
      { media: "(prefers-color-scheme: light)", color: "#059669" },
      { media: "(prefers-color-scheme: dark)", color: "#121212" },
    ];

    // Assert
    assert.deepEqual(jaViewport.themeColor, expected);
    assert.deepEqual(enViewport.themeColor, expected);
    assert.deepEqual(koViewport.themeColor, expected);
  });

  it("shows a locale 404 with a link back to that locale's home", () => {
    // Arrange / Act
    const ja = html(JapaneseNotFound());
    const en = html(EnglishNotFound());
    const ko = html(KoreanNotFound());
    const root = html(RootNotFound());

    // Assert
    assert.match(ja, /ページが見つかりません/);
    assert.match(ja, /href="\/"/);
    assert.match(en, /Page not found/);
    assert.match(en, /href="\/en"/);
    assert.match(ko, /페이지를 찾을 수 없습니다/);
    assert.match(ko, /href="\/ko"/);
    assert.match(root, /Page not found/);
    assert.match(root, /href="\/ko"/);
  });

  it("sends an unknown path to the locale 404 instead of a 200 shell", () => {
    // Arrange / Act / Assert
    assert.throws(() => JapaneseUnknown(), isNotFound);
    assert.throws(() => EnglishUnknown(), isNotFound);
    assert.throws(() => KoreanUnknown(), isNotFound);
  });
});

describe("landing and static metadata", () => {
  it("prints yen, dollar, and won prices on the three home pages", async () => {
    // Arrange — an empty database hides the usage line
    setDbClientForTests(createClient({ url: ":memory:" }));
    await ensureDb();

    // Act — the layout provides the locale; the page does not
    let ja = "";
    let en = "";
    let ko = "";
    try {
      ja = html(<I18nProvider locale="ja">{await JapaneseHome()}</I18nProvider>);
      en = html(<I18nProvider locale="en">{await EnglishHome()}</I18nProvider>);
      ko = html(<I18nProvider locale="ko">{await KoreanHome()}</I18nProvider>);
    } finally {
      resetDbForTests();
    }

    // Assert
    assert.match(ja, /JPY/);
    assert.match(ja, /みんなの空き時間を集める/);
    assert.doesNotMatch(ja, /これまでに/);
    assert.match(en, /USD/);
    assert.match(en, /https:\/\/autoki\.app\/en/);
    assert.match(ko, /KRW/);
    assert.match(ko, /https:\/\/autoki\.app\/ko/);
  });

  it("keeps the November home card when the visual suite freezes the clock", async () => {
    // Arrange — the visual build sets this flag, and today is past that season
    const previous = process.env.E2E_FREEZE_TIME;
    process.env.E2E_FREEZE_TIME = "1";
    setDbClientForTests(createClient({ url: ":memory:" }));
    await ensureDb();

    // Act
    let ja = "";
    let en = "";
    try {
      ja = html(<I18nProvider locale="ja">{await JapaneseHome()}</I18nProvider>);
      en = html(<I18nProvider locale="en">{await EnglishHome()}</I18nProvider>);
    } finally {
      resetDbForTests();
      if (previous === undefined) delete process.env.E2E_FREEZE_TIME;
      else process.env.E2E_FREEZE_TIME = previous;
    }

    // Assert — 2026-11-15 keeps the November evenings and the year-end chip.
    // The unit pathname mock stays `/`, so the English body still reads Japanese.
    assert.match(ja, /忘年会ではじめる/);
    assert.equal(ja.includes("新年会ではじめる"), false);
    assert.match(en, /12\/4–12\/18/);
    assert.match(en, /Holiday party/);
    assert.match(en, /Friendsgiving/);
    assert.equal(en.includes("January Friday evenings"), false);
  });

  it("defaults the structured-data card to Japanese when the page omits a locale", () => {
    // Arrange / Act
    const card = html(WebApplicationJsonLd({}));

    // Assert
    assert.match(card, /JPY/);
    assert.doesNotMatch(card, /https:\/\/autoki\.app\/en/);
  });

  it("publishes WebSite and Organization JSON-LD on the Japanese, English, and Korean homes", async () => {
    // Arrange — an empty database hides the usage line
    setDbClientForTests(createClient({ url: ":memory:" }));
    await ensureDb();

    // Act
    let ja = "";
    let en = "";
    let ko = "";
    try {
      ja = html(<I18nProvider locale="ja">{await JapaneseHome()}</I18nProvider>);
      en = html(<I18nProvider locale="en">{await EnglishHome()}</I18nProvider>);
      ko = html(<I18nProvider locale="ko">{await KoreanHome()}</I18nProvider>);
    } finally {
      resetDbForTests();
    }
    const jaNodes = jsonLdNodes(ja);
    const enNodes = jsonLdNodes(en);
    const koNodes = jsonLdNodes(ko);

    // Assert — WebApplication stays. The brand nodes use the domain root on every language.
    assert.deepEqual(
      jaNodes.map((node) => node["@type"]),
      ["WebApplication", "WebSite", "Organization"],
    );
    assert.equal(jaNodes[0]?.url, "https://autoki.app");
    assert.equal(jaNodes[0]?.inLanguage, "ja");
    assert.deepEqual(jaNodes[1], {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "Autoki",
      alternateName: ["あうとき", "Autoki"],
      url: "https://autoki.app",
      inLanguage: "ja",
    });
    assert.deepEqual(jaNodes[2], {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "Autoki",
      alternateName: "あうとき",
      url: "https://autoki.app",
      logo: "https://autoki.app/icon-512.png",
      sameAs: [
        "https://x.com/autoki_app",
        "https://bsky.app/profile/autoki-app.bsky.social",
      ],
    });

    assert.deepEqual(
      enNodes.map((node) => node["@type"]),
      ["WebApplication", "WebSite", "Organization"],
    );
    assert.equal(enNodes[0]?.url, "https://autoki.app/en");
    assert.equal(enNodes[0]?.inLanguage, "en");
    assert.deepEqual(enNodes[1], {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "Autoki",
      alternateName: ["あうとき", "Autoki"],
      url: "https://autoki.app",
      inLanguage: "en",
    });
    assert.deepEqual(enNodes[2], {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "Autoki",
      alternateName: "あうとき",
      url: "https://autoki.app",
      logo: "https://autoki.app/icon-512.png",
      sameAs: [
        "https://x.com/autoki_app",
        "https://bsky.app/profile/autoki-app.bsky.social",
      ],
    });

    assert.deepEqual(
      koNodes.map((node) => node["@type"]),
      ["WebApplication", "WebSite", "Organization"],
    );
    assert.equal(koNodes[0]?.url, "https://autoki.app/ko");
    assert.equal(koNodes[0]?.inLanguage, "ko");
    assert.deepEqual(koNodes[1], {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "Autoki",
      alternateName: ["あうとき", "Autoki"],
      url: "https://autoki.app",
      inLanguage: "ko",
    });
    assert.deepEqual(koNodes[2], {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "Autoki",
      alternateName: "あうとき",
      url: "https://autoki.app",
      logo: "https://autoki.app/icon-512.png",
      sameAs: [
        "https://x.com/autoki_app",
        "https://bsky.app/profile/autoki-app.bsky.social",
      ],
    });
  });

  it("serves the home-screen manifest and a sitemap that includes the hello post", () => {
    // Arrange / Act
    const app = manifest();
    const entries = sitemap();

    // Assert
    assert.equal(app.short_name, "あうとき");
    assert.equal(app.lang, "ja");
    assert.equal(app.icons?.[0]?.src, "/icon-192.png");
    assert.ok(entries.some((entry) => entry.url === "https://autoki.app/blog/2026-10-22-hello"));
    assert.ok(entries.some((entry) => entry.url === "https://autoki.app/en"));
    const shinnenkai = entries.find(
      (entry) => entry.url === "https://autoki.app/tsukaikata/shinnenkai",
    );
    const modified = shinnenkai?.lastModified;
    if (!(modified instanceof Date)) assert.fail("shinnenkai lastModified");
    assert.equal(Date.now() - modified.getTime() < 60_000, true);
    const dosokai = entries.find((entry) => entry.url === "https://autoki.app/tsukaikata/dosokai");
    const dosokaiModified = dosokai?.lastModified;
    if (!(dosokaiModified instanceof Date)) assert.fail("dosokai lastModified");
    assert.equal(Date.now() - dosokaiModified.getTime() < 60_000, true);
  });

  it("names the create and demo screens in each language and passes the form through", () => {
    // Arrange / Act
    const jaForm = JapaneseCreateLayout({ children: "フォーム" });
    const enForm = EnglishCreateLayout({ children: "form" });
    const koForm = KoreanCreateLayout({ children: "양식" });

    // Assert
    assert.equal(jaForm, "フォーム");
    assert.equal(enForm, "form");
    assert.equal(koForm, "양식");
    assert.equal(jaCreateMetadata.title, "イベントを作成 — 空き時間を集めて日程を決める");
    assert.equal(enCreateMetadata.title, "Create an event — collect free times");
    assert.equal(koCreateMetadata.title, "이벤트 만들기 — 빈 시간 모으기");
    assert.equal(jaDemoMetadata.title, "回答画面を試す");
    assert.equal(enDemoMetadata.title, "Try the answer screen");
    assert.equal(koDemoMetadata.title, "답변 화면 체험");
    assert.equal(JapaneseDemo().type, EnglishDemo().type);
    assert.equal(KoreanDemo().type, EnglishDemo().type);
  });

  it("keeps every event URL out of the index", () => {
    /**
     * @param robots - Next metadata. A string form has no `index` flag.
     * @returns The index flag when the value is an object.
     */
    function robotsIndex(robots: { index?: boolean } | string | null | undefined): boolean | undefined {
      if (!robots || typeof robots === "string") return undefined;
      return robots.index;
    }

    // Arrange / Act / Assert
    assert.equal(JapaneseEventLayout({ children: "share" }), "share");
    assert.equal(EnglishEventLayout({ children: "share" }), "share");
    assert.equal(KoreanEventLayout({ children: "share" }), "share");
    assert.equal(robotsIndex(jaEventLayoutMetadata.robots), false);
    assert.equal(robotsIndex(enEventLayoutMetadata.robots), false);
    assert.equal(robotsIndex(koEventLayoutMetadata.robots), false);
  });
});

describe("diary pages", () => {
  it("lists the Japanese diary and keeps internal=1 on the post links", async () => {
    // Arrange / Act
    const page = await JaBlogIndex({ searchParams: Promise.resolve({ internal: "1" }) });
    const markup = html(page);

    // Assert
    assert.match(markup, /ブログ/);
    assert.match(markup, /2026-10-22-hello/);
    assert.match(markup, /internal=1/);
  });

  it("ignores a repeated internal flag and lists the English diary", async () => {
    // Arrange / Act
    const ja = await JaBlogIndex({ searchParams: Promise.resolve({ internal: ["1"] }) });
    const en = await EnBlogIndex({ searchParams: Promise.resolve({ internal: "1" }) });
    const enMeta = await enBlogArticleMetadata({
      params: Promise.resolve({ slug: "2026-10-22-hello" }),
    });

    // Assert
    assert.doesNotMatch(html(ja), /internal=1/);
    assert.match(html(en), /Blog/);
    assert.match(html(<BlogIndexView locale="ko" />), /まだ記事がありません/);
    assert.match(html(en), /internal=1/);
    assert.equal(typeof enMeta.title, "string");
    assert.match(html(en), /2026-10-22-hello/);
  });

  it("renders the hello article in Japanese and English and 404s an unknown slug", async () => {
    // Arrange
    const jaParams = jaBlogParams();
    const enParams = enBlogParams();

    // Act
    const ja = await JaBlogArticle({ params: Promise.resolve({ slug: "2026-10-22-hello" }) });
    const en = await EnBlogArticle({ params: Promise.resolve({ slug: "2026-10-22-hello" }) });
    const jaMeta = await jaBlogArticleMetadata({
      params: Promise.resolve({ slug: "2026-10-22-hello" }),
    });
    const missing = await jaBlogArticleMetadata({ params: Promise.resolve({ slug: "missing" }) });

    // Assert — one post is the case; the param list still includes it
    assert.ok(jaParams.some((item) => item.slug === "2026-10-22-hello"));
    assert.ok(enParams.some((item) => item.slug === "2026-10-22-hello"));
    assert.match(html(ja), /2026年10月22日/);
    assert.match(html(en), /October 22, 2026/);
    assert.equal(typeof jaMeta.title, "string");
    assert.equal(Object.keys(missing).length, 0);
    const missingPage = await JaBlogArticle({ params: Promise.resolve({ slug: "not-a-post" }) });
    assert.throws(() => html(missingPage), isNotFound);
  });

  it("renders every prose block the diary parser can emit", () => {
    // Arrange — a fixture, not a walk of content/blog
    const blocks: Block[] = [
      { type: "heading", level: 2, children: [{ type: "text", value: "見出し2" }] },
      { type: "heading", level: 3, children: [{ type: "text", value: "見出し3" }] },
      { type: "heading", level: 4, children: [{ type: "text", value: "見出し4" }] },
      {
        type: "paragraph",
        children: [
          { type: "text", value: "本文 " },
          { type: "strong", children: [{ type: "text", value: "太字" }] },
          { type: "em", children: [{ type: "text", value: "斜体" }] },
          { type: "code", value: "code" },
          { type: "link", href: "/create", children: [{ type: "text", value: "内部" }] },
          { type: "link", href: "https://autoki.app", children: [{ type: "text", value: "外部" }] },
          { type: "image", alt: "図", src: "/icon.svg" },
        ],
      },
      { type: "quote", children: [{ type: "text", value: "引用" }] },
      { type: "code", value: "const n = 1;" },
      { type: "rule" },
      { type: "list", ordered: false, items: [[{ type: "text", value: "項目" }]] },
      { type: "list", ordered: true, items: [[{ type: "text", value: "一番" }]] },
    ];

    // Act
    const markup = html(<BlogProse blocks={blocks} />);

    // Assert
    assert.match(markup, /<h2[^>]*>見出し2<\/h2>/);
    assert.match(markup, /<h3[^>]*>見出し3<\/h3>/);
    assert.match(markup, /<h4[^>]*>見出し4<\/h4>/);
    assert.match(markup, /<strong[^>]*>太字<\/strong>/);
    assert.match(markup, /<em>斜体<\/em>/);
    assert.match(markup, /<blockquote[^>]*>引用<\/blockquote>/);
    assert.match(markup, /const n = 1;/);
    assert.match(markup, /<hr/);
    assert.match(markup, /<ul/);
    assert.match(markup, /<ol/);
    assert.match(markup, /href="\/create"/);
    assert.match(markup, /target="_blank"/);
    assert.match(markup, /alt="図"/);
  });

  it("serves the Japanese and English feeds and answers HEAD /llms.txt without a body", async () => {
    // Arrange / Act
    const ja = jaFeed();
    const en = enFeed();
    const head = llmsHead();
    const get = llmsGet();

    // Assert — the feed keeps the newest 50 posts. Hello is older than that window.
    const jaNewest = listPosts("ja")[0];
    const enNewest = listPosts("en")[0];
    const jaXml = await ja.text();
    const enXml = await en.text();
    assert.ok(jaNewest);
    assert.ok(enNewest);
    assert.equal(ja.headers.get("content-type"), "application/rss+xml; charset=utf-8");
    assert.match(jaXml, new RegExp(`/blog/${jaNewest.slug}`));
    assert.match(enXml, new RegExp(`/en/blog/${enNewest.slug}`));
    assert.equal(jaXml.includes("/blog/2026-10-22-hello"), false);
    assert.equal(enXml.includes("/en/blog/2026-10-22-hello"), false);
    assert.equal(head.status, 200);
    assert.equal(await head.text(), "");
    assert.equal(head.headers.get("content-type"), get.headers.get("content-type"));
  });
});

describe("guide pages", () => {
  it("shows the comparison index and one article in each language", async () => {
    // Arrange
    const jaParams = jaCompareParams();
    const enParams = enCompareParams();

    // Act
    const jaIndex = html(JaCompareIndex());
    const enIndex = html(await EnCompareIndex({ params: Promise.resolve({ locale: "en" }) }));
    const koIndex = html(await EnCompareIndex({ params: Promise.resolve({ locale: "ko" }) }));
    const ja = await JaCompare({ params: Promise.resolve({ slug: "chouseisan" }) });
    const en = await EnCompare({ params: Promise.resolve({ slug: "doodle" }) });
    const ko = await EnCompare({
      params: Promise.resolve({ locale: "ko", slug: "when2meet" }),
    });
    const jaMeta = await jaCompareMetadata({ params: Promise.resolve({ slug: "chouseisan" }) });
    const missing = await enCompareMetadata({ params: Promise.resolve({ slug: "missing" }) });
    const koMeta = await enCompareMetadata({
      params: Promise.resolve({ locale: "ko", slug: "when2meet" }),
    });
    const koIndexMeta = await enCompareIndexMetadata({
      params: Promise.resolve({ locale: "ko" }),
    });
    const enIndexMeta = await enCompareIndexMetadata({
      params: Promise.resolve({ locale: "en" }),
    });

    // Assert
    assert.match(jaIndex, /比較/);
    assert.match(enIndex, /Alternatives for group scheduling/);
    assert.match(koIndex, /그룹 일정 도구 비교/);
    assert.match(koIndex, /href="\/ko\/alternatives\/when2meet"/);
    assert.match(koIndex, /href="\/ko\/create"/);
    assert.match(koIndex, /href="\/ko\/use-cases\/dongari"/);
    assert.equal(koIndex.includes("/en/alternatives"), false);
    assert.ok(enCompareIndexParams().some((item) => item.locale === "ko"));
    assert.ok(jaParams.some((item) => item.slug === "chouseisan"));
    assert.ok(jaParams.some((item) => item.slug === "tonton"));
    assert.ok(jaParams.some((item) => item.slug === "line-schedule"));
    assert.ok(jaParams.some((item) => item.slug === "timetree"));
    assert.ok(jaParams.some((item) => item.slug === "google-forms"));
    assert.ok(enParams.some((item) => item.slug === "doodle"));
    assert.ok(enParams.some((item) => item.slug === "lettucemeet"));
    assert.ok(enParams.some((item) => item.slug === "whenisgood"));
    assert.ok(enParams.some((item) => item.locale === "ko" && item.slug === "when2meet"));
    assert.equal(
      enParams.some((item) => item.locale === "ko" && item.slug === "doodle"),
      false,
    );
    const lettuce = html(await EnCompare({ params: Promise.resolve({ slug: "lettucemeet" }) }));
    const lettuceMeta = await enCompareMetadata({
      params: Promise.resolve({ slug: "lettucemeet" }),
    });
    const whenisgood = html(await EnCompare({ params: Promise.resolve({ slug: "whenisgood" }) }));
    const whenisgoodMeta = await enCompareMetadata({
      params: Promise.resolve({ slug: "whenisgood" }),
    });
    assert.match(html(ja), /調整さん/);
    assert.match(jaIndex, /トントン/);
    assert.match(jaIndex, /LINEスケジュール/);
    assert.match(jaIndex, /TimeTree/);
    assert.match(jaIndex, /Google フォーム/);
    assert.match(jaIndex, /href="\/hikaku\/google-forms"/);
    const tonton = html(await JaCompare({ params: Promise.resolve({ slug: "tonton" }) }));
    const tontonMeta = await jaCompareMetadata({ params: Promise.resolve({ slug: "tonton" }) });
    assert.match(tonton, /トントン終了後の日程調整/);
    assert.match(tonton, /再開せず終了/);
    assert.match(tonton, /Nextonton/);
    assert.match(tonton, /href="\/create"/);
    assert.match(tonton, /href="\/demo"/);
    assert.match(tonton, /"@type":"FAQPage"/);
    assert.deepEqual(tontonMeta.title, {
      absolute: "トントン（日程調整）終了後の代替ツール — 時間帯で合わせるなら｜あうとき",
    });
    const lineSchedule = html(await JaCompare({ params: Promise.resolve({ slug: "line-schedule" }) }));
    const lineMeta = await jaCompareMetadata({ params: Promise.resolve({ slug: "line-schedule" }) });
    assert.match(lineSchedule, /LINEスケジュールとあうとき/);
    assert.match(lineSchedule, /iPad・PC版LINE/);
    assert.match(lineSchedule, /1カ月間更新がない/);
    assert.match(lineSchedule, /href="\/create"/);
    assert.match(lineSchedule, /href="\/demo"/);
    assert.match(lineSchedule, /href="\/hikaku\/tonton"/);
    assert.match(lineSchedule, /"@type":"FAQPage"/);
    assert.deepEqual(lineMeta.title, {
      absolute: "LINEスケジュールの代わり — 時間帯で合わせる日程調整｜あうとき",
    });
    const timetree = html(await JaCompare({ params: Promise.resolve({ slug: "timetree" }) }));
    const timetreeMeta = await jaCompareMetadata({ params: Promise.resolve({ slug: "timetree" }) });
    assert.match(timetree, /TimeTreeとあうとき/);
    assert.match(timetree, /空き日程共有機能/);
    assert.match(timetree, /月額300円/);
    assert.match(timetree, /href="\/create"/);
    assert.match(timetree, /href="\/demo"/);
    assert.match(timetree, /href="\/hikaku\/tonton"/);
    assert.match(timetree, /href="\/hikaku\/line-schedule"/);
    assert.match(timetree, /"@type":"FAQPage"/);
    assert.deepEqual(timetreeMeta.title, {
      absolute: "TimeTreeの日程調整 — 共有カレンダーとあうときの使い分け｜あうとき",
    });
    const googleForms = html(await JaCompare({ params: Promise.resolve({ slug: "google-forms" }) }));
    const googleFormsMeta = await jaCompareMetadata({
      params: Promise.resolve({ slug: "google-forms" }),
    });
    assert.match(googleForms, /Google フォームとあうとき/);
    assert.match(googleForms, /チェックボックス/);
    assert.match(googleForms, /スプレッドシート/);
    assert.match(googleForms, /href="\/create"/);
    assert.match(googleForms, /href="\/demo"/);
    assert.match(googleForms, /href="\/hikaku\/tonton"/);
    assert.match(googleForms, /href="\/hikaku\/timetree"/);
    assert.match(googleForms, /"@type":"FAQPage"/);
    assert.deepEqual(googleFormsMeta.title, {
      absolute: "Google フォームの日程調整 — 候補日アンケートとあうときの使い分け｜あうとき",
    });
    assert.match(html(en), /Doodle/);
    assert.match(lettuce, /LettuceMeet compared with Autoki/);
    assert.match(lettuce, /Facts as of December 2026/);
    assert.match(lettuce, /href="\/en\/create"/);
    assert.match(lettuce, /"@type":"FAQPage"/);
    assert.match(lettuce, /"@type":"BreadcrumbList"/);
    assert.deepEqual(lettuceMeta.title, {
      absolute: "Free LettuceMeet alternative — group scheduling | Autoki",
    });
    assert.match(enIndex, /WhenIsGood/);
    assert.match(whenisgood, /WhenIsGood compared with Autoki/);
    assert.match(whenisgood, /Facts as of December 2026/);
    assert.match(whenisgood, /href="\/en\/create"/);
    assert.match(whenisgood, /href="\/en\/alternatives\/lettucemeet"/);
    assert.match(whenisgood, /"@type":"FAQPage"/);
    assert.match(whenisgood, /"@type":"BreadcrumbList"/);
    assert.deepEqual(whenisgoodMeta.title, {
      absolute: "Free WhenIsGood alternative — availability grid | Autoki",
    });
    assert.match(html(ko), /When2meet\(웬투밋\)과 Autoki/);
    assert.match(html(ko), /href="\/ko\/create"/);
    assert.match(html(ko), /href="\/ko\/alternatives"/);
    assert.match(html(ko), /"@type":"FAQPage"/);
    assert.match(html(ko), /아시아|Asia\/Seoul|시간대/);
    assert.equal(html(ko).includes("다른 비교"), false);
    assert.deepEqual(koMeta.title, {
      absolute: "When2meet 대안 — 로그인 없이 시간 맞추기 | Autoki",
    });
    assert.deepEqual(koIndexMeta.title, {
      absolute: "그룹 일정 도구 비교 — When2meet(웬투밋) | Autoki",
    });
    assert.equal(typeof enIndexMeta.title, "object");
    assert.equal(typeof jaMeta.title, "object");
    assert.equal(Object.keys(missing).length, 0);
    const missingPage = await JaCompare({ params: Promise.resolve({ slug: "missing" }) });
    assert.throws(() => html(missingPage), isNotFound);
    await assert.rejects(
      () => EnCompareIndex({ params: Promise.resolve({ locale: "ja" }) }),
      isNotFound,
    );
    await assert.rejects(
      () => enCompareIndexMetadata({ params: Promise.resolve({ locale: "ja" }) }),
      isNotFound,
    );
    await assert.rejects(
      () => EnCompare({ params: Promise.resolve({ locale: "ja", slug: "when2meet" }) }),
      isNotFound,
    );
    await assert.rejects(
      () =>
        enCompareMetadata({
          params: Promise.resolve({ locale: "ja", slug: "when2meet" }),
        }),
      isNotFound,
    );
    const missingKo = await EnCompare({
      params: Promise.resolve({ locale: "ko", slug: "doodle" }),
    });
    assert.throws(() => html(missingKo), isNotFound);
  });

  it("shows the use-case index and one guide, including the Korean 송년회 page", async () => {
    // Arrange / Act
    const ja = await JaUse({ params: Promise.resolve({ slug: "bonenkai" }) });
    const en = await EnUse({ params: Promise.resolve({ slug: "team-meeting" }) });
    const ko = await KoUse({ params: Promise.resolve({ slug: "songnyeonhoe" }) });
    const koMeta = await koUseMetadata({ params: Promise.resolve({ slug: "songnyeonhoe" }) });
    const jaMeta = await jaUseMetadata({ params: Promise.resolve({ slug: "bonenkai" }) });
    const enMeta = await enUseMetadata({ params: Promise.resolve({ slug: "team-meeting" }) });

    // Assert
    assert.match(html(JaUseIndex()), /場面ごとの使い方/);
    assert.match(html(EnUseIndex()), /Scheduling pages for common plans/);
    assert.match(html(KoUseIndex()), /모임/);
    assert.match(html(ja), /忘年会/);
    assert.match(html(en), /Team meeting|meeting/i);
    assert.match(html(ko), /송년회/);
    assert.ok(jaUseParams().some((item) => item.slug === "bonenkai"));
    assert.ok(enUseParams().some((item) => item.slug === "team-meeting"));
    assert.ok(koUseParams().some((item) => item.slug === "songnyeonhoe"));
    assert.equal(typeof koMeta.title, "object");
    assert.equal(typeof jaMeta.title, "object");
    assert.equal(typeof enMeta.title, "object");
    const missingPage = await KoUse({ params: Promise.resolve({ slug: "missing" }) });
    assert.throws(() => html(missingPage), isNotFound);
  });

  it("shows クリスマス会 and 帰省中の集まり with their own titles and create templates", async () => {
    // Arrange / Act
    const index = html(JaUseIndex());
    const christmas = html(await JaUse({ params: Promise.resolve({ slug: "christmas" }) }));
    const kisei = html(await JaUse({ params: Promise.resolve({ slug: "kisei" }) }));
    const bonenkai = html(await JaUse({ params: Promise.resolve({ slug: "bonenkai" }) }));
    const shinnenkai = html(await JaUse({ params: Promise.resolve({ slug: "shinnenkai" }) }));
    const dosokai = html(await JaUse({ params: Promise.resolve({ slug: "dosokai" }) }));
    const christmasMeta = await jaUseMetadata({ params: Promise.resolve({ slug: "christmas" }) });
    const kiseiMeta = await jaUseMetadata({ params: Promise.resolve({ slug: "kisei" }) });

    // Assert — the index and the neighboring year-end guides link to both new pages
    assert.match(index, /href="\/tsukaikata\/christmas"/);
    assert.match(index, /href="\/tsukaikata\/kisei"/);
    assert.match(christmas, /<h1[^>]*>クリスマス会の日程調整<\/h1>/);
    assert.match(christmas, /href="\/create\?template=christmas"/);
    assert.match(christmas, /プレゼント交換の予算もここで決められますか？/);
    assert.match(christmas, /href="\/tsukaikata\/kisei"/);
    assert.match(kisei, /<h1[^>]*>帰省中に地元の友達と会う日程調整<\/h1>/);
    assert.match(kisei, /href="\/create\?template=kisei"/);
    assert.match(kisei, /href="\/tsukaikata\/dosokai"/);
    assert.match(kisei, /同窓会や、少人数の飲みとどう違いますか？/);
    assert.match(bonenkai, /href="\/tsukaikata\/christmas"/);
    assert.match(bonenkai, /href="\/tsukaikata\/kisei"/);
    assert.match(shinnenkai, /href="\/tsukaikata\/christmas"/);
    assert.match(shinnenkai, /href="\/tsukaikata\/kisei"/);
    assert.match(dosokai, /href="\/tsukaikata\/christmas"/);
    assert.match(dosokai, /href="\/tsukaikata\/kisei"/);
    assert.ok(jaUseParams().some((item) => item.slug === "christmas"));
    assert.ok(jaUseParams().some((item) => item.slug === "kisei"));
    assert.deepEqual(christmasMeta.title, {
      absolute: "クリスマス会の日程調整 — 登録不要・無料で空き時間を集める｜あうとき",
    });
    assert.equal(
      christmasMeta.description,
      "クリスマス会やクリスマスパーティーの候補日を共有して、参加できる午後を集めます。12月前半の土日が入った状態で始められます。登録不要、無料。",
    );
    assert.equal(christmasMeta.alternates?.canonical, "/tsukaikata/christmas");
    assert.equal(christmasMeta.alternates?.languages?.ja, "/tsukaikata/christmas");
    assert.equal(christmasMeta.alternates?.languages?.en, undefined);
    assert.equal(christmasMeta.alternates?.languages?.["x-default"], "/tsukaikata/christmas");
    assert.deepEqual(kiseiMeta.title, {
      absolute: "帰省中に地元の友達と会う日程調整 — 登録不要・無料｜あうとき",
    });
    assert.equal(
      kiseiMeta.description,
      "年末年始やお盆の帰省中に、地元の友達と会う候補日を共有します。12月29日〜1月3日が入った状態で始められます。登録不要、無料。",
    );
    assert.equal(kiseiMeta.alternates?.canonical, "/tsukaikata/kisei");
    assert.equal(kiseiMeta.alternates?.languages?.ja, "/tsukaikata/kisei");
    assert.equal(kiseiMeta.alternates?.languages?.en, undefined);
    assert.equal(kiseiMeta.alternates?.languages?.["x-default"], "/tsukaikata/kisei");
  });

  it("shows the time-difference index, one city pair, and the meeting planner", async () => {
    // Arrange
    const query = Promise.resolve({
      date: "2026-10-27",
      tz: "Asia/Tokyo,America/New_York",
      extra: ["ignored"],
    });

    // Act
    const jaIndex = html(JaTimeIndex());
    const enIndex = html(EnTimeIndex());
    const ja = await JaTimePair({ params: Promise.resolve({ slug: "tokyo-new-york" }) });
    const en = await EnTimePair({ params: Promise.resolve({ slug: "tokyo-new-york" }) });
    const jaMeta = await jaTimeMetadata({ params: Promise.resolve({ slug: "tokyo-new-york" }) });
    const missing = await enTimeMetadata({ params: Promise.resolve({ slug: "no-such-pair" }) });
    const plannerJa = textOf(await MeetingPlannerPage({ locale: "ja", searchParams: query }));
    const plannerEn = textOf(await MeetingPlannerPage({ locale: "en", searchParams: query }));
    assert.equal(JaPlanner({ searchParams: query }).type, MeetingPlannerPage);
    assert.equal(EnPlanner({ searchParams: query }).type, MeetingPlannerPage);

    // Assert
    assert.match(jaIndex, /都市別の時差/);
    assert.match(enIndex, /Time differences between cities/);
    assert.match(html(ja), /東京/);
    assert.match(html(en), /Tokyo/);
    assert.equal(html(en).includes("年"), false);
    assert.match(html(en), /Japan time/);
    assert.match(html(en), /Is Japan ahead of the US\?/);
    assert.match(html(en), /"@type":"FAQPage"/);
    assert.match(html(ja), /2026年/);
    assert.equal(typeof jaMeta.title, "string");
    assert.match(String(jaMeta.title), /時差/);
    assert.match(String(jaMeta.description), /ニューヨーク（NY）の現在時刻/);
    assert.equal(jaMeta.alternates?.canonical, "/jisa/tokyo-new-york");
    assert.equal(Object.keys(missing).length, 0);
    assert.ok(jaTimeParams().some((item) => item.slug === "tokyo-new-york"));
    assert.ok(enTimeParams().some((item) => item.slug === "tokyo-new-york"));
    assert.match(plannerJa, /時差計算/);
    assert.match(plannerEn, /Time zone meeting planner/);
    const missingPair = await JaTimePair({ params: Promise.resolve({ slug: "no-such-pair" }) });
    assert.throws(() => html(missingPair), isNotFound);
  });
});

describe("event pages", () => {
  afterEach(() => {
    resetDbForTests();
  });

  async function seed(): Promise<void> {
    const client = createClient({ url: ":memory:" });
    setDbClientForTests(client);
    const db = await ensureDb();
    await db.insert(events).values([
      {
        id: EVENT_ID,
        title: "定例",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "range",
        rangeStart: "2026-10-28",
        rangeEnd: "2026-10-28",
        timeStart: 18,
        timeEnd: 20,
        slotDurationMinutes: 60,
        timeStartMinutes: 18 * 60,
        timeEndMinutes: 20 * 60,
        organizerKey: "organizer-secret",
        confirmedSlot: null,
        createdAt: "2026-10-20T00:00:00.000Z",
      },
      {
        id: FIXED_ID,
        title: "出席確認",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "fixed",
        timeStart: 18,
        timeEnd: 20,
        organizerKey: "organizer-secret",
        confirmedSlot: null,
        createdAt: "2026-10-20T00:00:00.000Z",
      },
    ]);
  }

  it("names the invite, the created link, the editor, and the results in each language", async () => {
    // Arrange
    await seed();
    const params = Promise.resolve({ id: EVENT_ID });
    const searchParams = Promise.resolve({});

    // Act
    const share = await Promise.all([
      jaShareMetadata({ params }),
      enShareMetadata({ params }),
      koShareMetadata({ params }),
    ]);
    const created = await Promise.all([
      jaCreatedMetadata({ params, searchParams }),
      enCreatedMetadata({ params, searchParams }),
      koCreatedMetadata({ params, searchParams }),
    ]);
    const edit = await Promise.all([
      jaEditMetadata({ params, searchParams }),
      enEditMetadata({ params, searchParams }),
      koEditMetadata({ params, searchParams }),
    ]);
    const results = await Promise.all([
      jaResultsMetadata({ params, searchParams }),
      enResultsMetadata({ params, searchParams }),
      koResultsMetadata({ params, searchParams }),
    ]);

    // Assert
    assert.equal(share[0].description, "定例 — あうとき (Autoki) で空き時間を回答。");
    assert.equal(share[1].description, "定例 — Mark when you're free on Autoki.");
    assert.equal(share[2].description, "定例 — Autoki에서 되는 시간을 표시해 주세요.");
    assert.equal(
      created[0].description,
      "定例 — あうとき (Autoki) の共有リンク。結果URLは必ず保存してください。",
    );
    assert.equal(
      created[1].description,
      "定例 — Your share link is ready. Save the results URL; it contains a secret key.",
    );
    assert.equal(
      created[2].description,
      "定例 — 공유 링크가 준비되었습니다. 결과 주소에는 비밀 키가 있으니 저장하세요.",
    );
    assert.equal(edit[0].description, "定例 — あうとき (Autoki) の設定。共有リンクはそのままです。");
    assert.equal(
      edit[1].description,
      "定例 — Change the event settings. The share link stays the same.",
    );
    assert.equal(edit[2].description, "定例 — 이벤트 설정을 바꿉니다. 공유 링크는 그대로입니다.");
    assert.equal(results[0].description, "定例 — あうとき (Autoki) の集計結果");
    assert.equal(results[1].description, "定例 — See which hours overlap on Autoki.");
    assert.equal(results[2].description, "定例 — Autoki에서 겹치는 시간을 봅니다.");
  });

  it("passes the saved notice and the attendance intent into the created page", async () => {
    // Arrange
    await seed();

    // Act
    const saved = await JaCreated({
      params: Promise.resolve({ id: EVENT_ID }),
      searchParams: Promise.resolve({ key: "organizer-secret", notice: "saved" }),
    });
    const cleared = await EnCreated({
      params: Promise.resolve({ id: EVENT_ID }),
      searchParams: Promise.resolve({ notice: "confirmed-cleared" }),
    });
    const ignored = await KoCreated({
      params: Promise.resolve({ id: EVENT_ID }),
      searchParams: Promise.resolve({ notice: "nope" }),
    });
    const fixed = await JaCreated({
      params: Promise.resolve({ id: FIXED_ID }),
      searchParams: Promise.resolve({}),
    });
    const share = await JaShare({ params: Promise.resolve({ id: EVENT_ID }) });
    const edit = await EnEdit({
      params: Promise.resolve({ id: EVENT_ID }),
      searchParams: Promise.resolve({ key: "organizer-secret" }),
    });
    const jaEdit = await JaEdit({
      params: Promise.resolve({ id: EVENT_ID }),
      searchParams: Promise.resolve({}),
    });
    const koEdit = await KoEdit({
      params: Promise.resolve({ id: EVENT_ID }),
      searchParams: Promise.resolve({ key: "organizer-secret" }),
    });
    const results = await KoResults({
      params: Promise.resolve({ id: EVENT_ID }),
      searchParams: Promise.resolve({}),
    });
    const jaResults = await JaResults({
      params: Promise.resolve({ id: EVENT_ID }),
      searchParams: Promise.resolve({ key: "organizer-secret" }),
    });
    const enResults = await EnResults({
      params: Promise.resolve({ id: EVENT_ID }),
      searchParams: Promise.resolve({}),
    });
    const enShare = await EnShare({ params: Promise.resolve({ id: EVENT_ID }) });
    const koShare = await KoShare({ params: Promise.resolve({ id: EVENT_ID }) });
    const enSaved = await EnCreated({
      params: Promise.resolve({ id: EVENT_ID }),
      searchParams: Promise.resolve({ notice: "saved" }),
    });
    const enIgnored = await EnCreated({
      params: Promise.resolve({ id: EVENT_ID }),
      searchParams: Promise.resolve({ notice: "nope" }),
    });
    const koSaved = await KoCreated({
      params: Promise.resolve({ id: EVENT_ID }),
      searchParams: Promise.resolve({ key: "organizer-secret", notice: "saved" }),
    });
    const enEditOpen = await EnEdit({
      params: Promise.resolve({ id: EVENT_ID }),
      searchParams: Promise.resolve({}),
    });
    const koEditOpen = await KoEdit({
      params: Promise.resolve({ id: EVENT_ID }),
      searchParams: Promise.resolve({}),
    });
    const jaResultsOpen = await JaResults({
      params: Promise.resolve({ id: EVENT_ID }),
      searchParams: Promise.resolve({}),
    });

    // Assert
    assert.equal(saved.props.notice, "saved");
    assert.equal(saved.props.organizerKey, "organizer-secret");
    assert.equal(saved.props.initialTitle, "定例");
    assert.equal(saved.props.initialIntent, "schedule");
    assert.equal(cleared.props.notice, "confirmed-cleared");
    assert.equal(cleared.props.organizerKey, null);
    assert.equal(ignored.props.notice, null);
    assert.equal(fixed.props.initialTitle, "出席確認");
    assert.equal(fixed.props.initialIntent, "fixed");
    assert.equal(share.props.eventId, EVENT_ID);
    assert.equal(edit.props.children.props.organizerKey, "organizer-secret");
    assert.equal(jaEdit.props.children.props.organizerKey, null);
    assert.equal(koEdit.props.children.props.organizerKey, "organizer-secret");
    assert.equal(results.props.organizerKey, null);
    assert.equal(jaResults.props.organizerKey, "organizer-secret");
    assert.equal(enResults.props.organizerKey, null);
    assert.equal(enShare.props.eventId, EVENT_ID);
    assert.equal(koShare.props.eventId, EVENT_ID);
    assert.equal(enSaved.props.notice, "saved");
    assert.equal(enIgnored.props.notice, null);
    assert.equal(koSaved.props.notice, "saved");
    assert.equal(koSaved.props.organizerKey, "organizer-secret");
    assert.equal(enEditOpen.props.children.props.organizerKey, null);
    assert.equal(koEditOpen.props.children.props.organizerKey, null);
    assert.equal(jaResultsOpen.props.organizerKey, null);
  });

  it("404s a missing event and still returns a card when the database read fails", async () => {
    // Arrange
    await seed();
    const missing = Promise.resolve({ id: "missingid" });

    // Act / Assert
    const fallback = await jaShareMetadata({ params: missing });
    assert.equal(fallback.title, "あうとき");
    await assert.rejects(() => JaShare({ params: missing }), isNotFound);
    await assert.rejects(() => EnShare({ params: missing }), isNotFound);
    await assert.rejects(() => KoShare({ params: missing }), isNotFound);

    const client = createClient({ url: ":memory:" });
    setDbClientForTests(client);
    await ensureDb();
    client.close();
    const failedParams = Promise.resolve({ id: EVENT_ID });
    const failed = await Promise.all([
      jaShareMetadata({ params: failedParams }),
      enShareMetadata({ params: failedParams }),
      koShareMetadata({ params: failedParams }),
      jaCreatedMetadata({ params: failedParams, searchParams: Promise.resolve({}) }),
      enCreatedMetadata({ params: failedParams, searchParams: Promise.resolve({}) }),
      koCreatedMetadata({ params: failedParams, searchParams: Promise.resolve({}) }),
      jaEditMetadata({ params: failedParams, searchParams: Promise.resolve({}) }),
      enEditMetadata({ params: failedParams, searchParams: Promise.resolve({}) }),
      koEditMetadata({ params: failedParams, searchParams: Promise.resolve({}) }),
      jaResultsMetadata({ params: failedParams, searchParams: Promise.resolve({}) }),
      enResultsMetadata({ params: failedParams, searchParams: Promise.resolve({}) }),
      koResultsMetadata({ params: failedParams, searchParams: Promise.resolve({}) }),
    ]);
    assert.equal(failed[1].title, "Autoki");
    assert.equal(failed[0].title, "あうとき");
    const jaDown = await JaOg({ params: failedParams });
    const enDown = await EnOg({ params: failedParams });
    const koDown = await KoOg({ params: failedParams });
    assert.equal(jaDown.headers.get("content-type"), "image/png");
    assert.equal(enDown.headers.get("content-type"), "image/png");
    assert.equal(koDown.headers.get("content-type"), "image/png");
  });

  it("returns the common card for a bad id and a generated card for a saved event", async () => {
    // Arrange
    await seed();

    // Act
    const bad = await EnOg({ params: Promise.resolve({ id: "!!!" }) });
    const enAbsent = await EnOg({ params: Promise.resolve({ id: "missingid" }) });
    const absent = await KoOg({ params: Promise.resolve({ id: "missingid" }) });
    const koBad = await KoOg({ params: Promise.resolve({ id: "!!!" }) });
    const jaBad = await JaOg({ params: Promise.resolve({ id: "!!!" }) });
    const jaAbsent = await JaOg({ params: Promise.resolve({ id: "missingid" }) });
    const card = await JaOg({ params: Promise.resolve({ id: EVENT_ID }) });
    const enCard = await EnOg({ params: Promise.resolve({ id: EVENT_ID }) });
    const koCard = await KoOg({ params: Promise.resolve({ id: EVENT_ID }) });

    // Assert
    assert.equal(bad.headers.get("content-type"), "image/png");
    assert.equal(enAbsent.headers.get("content-type"), "image/png");
    assert.equal(absent.headers.get("content-type"), "image/png");
    assert.equal(koBad.headers.get("content-type"), "image/png");
    assert.equal(jaBad.headers.get("content-type"), "image/png");
    assert.equal(jaAbsent.headers.get("content-type"), "image/png");
    assert.equal(card.headers.get("content-type"), "image/png");
    assert.ok((await card.arrayBuffer()).byteLength > 32);
    assert.ok((await enCard.arrayBuffer()).byteLength > 32);
    assert.ok((await koCard.arrayBuffer()).byteLength > 32);
  });

  it("keeps the internal flag on the English diary index", async () => {
    // Act
    const page = await EnBlogIndex({ searchParams: Promise.resolve({ internal: "1" }) });
    const list = await EnBlogIndex({ searchParams: Promise.resolve({ internal: ["1"] }) });

    // Assert
    assert.equal(page.props.internal, "1");
    assert.equal(list.props.internal, null);
  });
});

describe("settings switch", () => {
  it("turns the switch off when the row is clicked", () => {
    // Arrange
    const seen: boolean[] = [];
    const element = SettingSwitch({
      id: "allow-maybe",
      label: "たぶん",
      hint: "迷っている時間",
      checked: true,
      onCheckedChange: (next) => {
        seen.push(next);
      },
    });

    // Act
    const markup = html(element);
    const button = findSwitch(element);
    button();

    // Assert
    assert.match(markup, /たぶん/);
    assert.match(markup, /data-switch="on"/);
    assert.deepEqual(seen, [false]);
    assert.match(
      html(
        SettingSwitch({
          id: "allow-maybe",
          label: "たぶん",
          hint: "迷っている時間",
          checked: false,
          onCheckedChange: () => undefined,
        }),
      ),
      /data-switch="off"/,
    );
  });
});

function findSwitch(node: ReactNode): () => void {
  if (!node || typeof node !== "object" || !("props" in node)) {
    throw new Error("switch not found");
  }
  const props = (node as ReactElement<{ onClick?: () => void; role?: string; children?: ReactNode }>).props;
  if (props.role === "switch" && props.onClick) return props.onClick;
  const children = Array.isArray(props.children) ? props.children : [props.children];
  for (const child of children) {
    try {
      return findSwitch(child);
    } catch {
      // Keep looking through the row.
    }
  }
  throw new Error("switch not found");
}
