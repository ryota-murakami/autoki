import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { ALTERNATIVES } from "@/lib/alternatives/meta";
import { OCCASIONS } from "@/lib/occasions/meta";
import { PAIRS } from "@/lib/time-diff/pairs";
import { getPost, listPosts } from "@/lib/blog/posts";
import {
  absoluteHreflang,
  publicPathname,
  blogIndexPath,
  blogPostPath,
  buildSitemapEntries,
  englishSuggestionHref,
  koreanSuggestionHref,
  hreflangAlternates,
  indexableRoutes,
  localeFromPathname,
  carryInternalFlag,
  createdRedirectPath,
  createdRedirectFromPage,
  isInviteeAnswerPath,
  isOrganizerResultsPath,
  withEnglishMark,
  localizeReturnedPath,
  hasKoreanPage,
  pathForLocale,
  showsEnglishSuggestion,
  switchLocaleHref,
  type BlogSwitchPost,
} from "@/lib/i18n/paths";
import { browserPrefersKorean, browserPrefersNonJapanese } from "@/lib/i18n/locale-preference";

describe("locale routing", () => {
  it("keeps the Japanese URLs and opens English under /en", () => {
    // Arrange
    const cases = [
      ["/", "/en"],
      ["/create", "/en/create"],
      ["/demo", "/en/demo"],
      ["/jisa", "/en/time-difference"],
      ["/jisa/keisan", "/en/meeting-planner"],
      ["/jisa/tokyo-new-york", "/en/time-difference/tokyo-new-york"],
      ["/jisa/london-singapore", "/en/time-difference/london-singapore"],
      ["/tsukaikata", "/en/use-cases"],
      ["/hikaku", "/en/alternatives"],
      ["/hikaku/doodle", "/en/alternatives/doodle"],
      ["/hikaku/when2meet", "/en/alternatives/when2meet"],
      ["/tsukaikata/bonenkai", "/en/use-cases/holiday-party"],
      ["/tsukaikata/meeting", "/en/use-cases/team-meeting"],
      ["/tsukaikata/ryokou", "/en/use-cases/trip"],
      ["/blog", "/en/blog"],
      ["/blog/2026-10-22-hello", "/en/blog/2026-10-22-hello"],
      ["/blog/feed.xml", "/en/blog/feed.xml"],
      ["/e/abc", "/en/e/abc"],
      ["/e/abc/results", "/en/e/abc/results"],
      ["/e/abc/created", "/en/e/abc/created"],
      ["/e/abc/edit", "/en/e/abc/edit"],
    ] as const;

    // Act / Assert
    for (const [ja, en] of cases) {
      assert.equal(pathForLocale(ja, "ja"), ja);
      assert.equal(pathForLocale(en, "en"), en);
      assert.equal(pathForLocale(ja, "en"), en);
      assert.equal(pathForLocale(en, "ja"), ja);
      assert.equal(localeFromPathname(ja), "ja");
      assert.equal(localeFromPathname(en), "en");
    }
  });

  it("keeps the organizer key when the language switcher changes locale", () => {
    // Arrange
    const pathname = "/e/abc/results";
    const search = "key=secret";

    // Act
    const href = switchLocaleHref(pathname, search, "en");

    // Assert
    assert.equal(href, "/en/e/abc/results?key=secret");
    assert.equal(
      switchLocaleHref(
        "/jisa/keisan",
        "date=2026-10-27&tz=Asia/Tokyo,America/New_York",
        "en",
      ),
      "/en/meeting-planner?date=2026-10-27&tz=Asia/Tokyo,America/New_York",
    );
    assert.equal(
      localizeReturnedPath("/e/abc/created?key=secret", "en"),
      "/en/e/abc/created?key=secret",
    );
    assert.equal(localizeReturnedPath("/e/abc/created?key=secret", "ja"), "/e/abc/created?key=secret");
  });

  it("keeps internal=1 on the page opened after creating an event", () => {
    // Arrange / Act / Assert — a public create drops nothing that was not there
    assert.equal(
      createdRedirectPath("/e/abc/created?key=secret", "ja", ""),
      "/e/abc/created?key=secret",
    );
    assert.equal(
      createdRedirectPath("/e/abc/created?key=secret", "ja", "internal=1"),
      "/e/abc/created?key=secret&internal=1",
    );
    assert.equal(
      createdRedirectPath("/e/abc/created?key=secret&notice=saved", "en", "?internal=1"),
      "/en/e/abc/created?key=secret&notice=saved&internal=1",
    );
    // An explicit clear stays a clear, so the next page does not re-mark the browser.
    assert.equal(
      createdRedirectPath("/e/abc/created?key=secret", "ja", "internal=0"),
      "/e/abc/created?key=secret&internal=0",
    );
    assert.equal(
      createdRedirectPath("/e/abc/created?key=secret", "ko", "internal=1"),
      "/ko/e/abc/created?key=secret&internal=1",
    );
  });

  it("opens /e after a create submitted on /create", () => {
    // Arrange — the API path is unprefixed, the same shape POST /api/events returns
    const apiPath = "/e/tvCffFvhaj/created?key=secret";

    // Act
    const href = createdRedirectFromPage(apiPath, "/create", "");

    // Assert — a stored Korean visit must not prefix this URL
    assert.equal(href, "/e/tvCffFvhaj/created?key=secret");
  });

  it("opens /ko/e after a create submitted on /ko/create", () => {
    // Arrange
    const apiPath = "/e/tvCffFvhaj/created?key=secret";

    // Act
    const href = createdRedirectFromPage(apiPath, "/ko/create", "internal=1");

    // Assert
    assert.equal(href, "/ko/e/tvCffFvhaj/created?key=secret&internal=1");
  });

  it("opens /en/e after an edit submitted on the English edit page", () => {
    // Arrange
    const apiPath = "/e/abc/created?key=secret&notice=saved";

    // Act
    const href = createdRedirectFromPage(apiPath, "/en/e/abc/edit", "?internal=1");

    // Assert
    assert.equal(href, "/en/e/abc/created?key=secret&notice=saved&internal=1");
  });

  it("opens the scheduler in Korean and sends untranslated pages back to /ko", () => {
    // Arrange / Act / Assert
    assert.equal(pathForLocale("/", "ko"), "/ko");
    assert.equal(pathForLocale("/create", "ko"), "/ko/create");
    assert.equal(pathForLocale("/demo", "ko"), "/ko/demo");
    assert.equal(pathForLocale("/e/abc", "ko"), "/ko/e/abc");
    assert.equal(pathForLocale("/e/abc/results", "ko"), "/ko/e/abc/results");
    assert.equal(pathForLocale("/ko/create", "ja"), "/create");
    assert.equal(pathForLocale("/ko/e/abc/edit", "en"), "/en/e/abc/edit");
    assert.equal(localeFromPathname("/ko"), "ko");
    assert.equal(localeFromPathname("/ko/create"), "ko");
    // Diary, city pairs, the calculator, and guides without a Korean article open /ko.
    assert.equal(pathForLocale("/blog/2026-10-22-hello", "ko"), "/ko");
    assert.equal(pathForLocale("/jisa/tokyo-new-york", "ko"), "/ko");
    assert.equal(pathForLocale("/jisa/keisan", "ko"), "/ko");
    assert.equal(pathForLocale("/en/meeting-planner", "ko"), "/ko");
    assert.equal(switchLocaleHref("/jisa/keisan", "date=2026-12-08", "ko"), "/ko?date=2026-12-08");
    assert.equal(koreanSuggestionHref("/jisa/keisan", "date=2026-12-08"), "/ko?date=2026-12-08");
    assert.equal(hasKoreanPage("/jisa/keisan"), false);
    assert.equal(hasKoreanPage("/en/meeting-planner"), false);
    assert.equal(hasKoreanPage("/blog/2026-10-22-hello"), false);
    assert.equal(hasKoreanPage("/jisa/tokyo-new-york"), false);
    assert.equal(hasKoreanPage("/hikaku/doodle"), false);
    assert.equal(hasKoreanPage("/hikaku"), true);
    assert.equal(hasKoreanPage("/hikaku/when2meet"), true);
    assert.equal(hasKoreanPage("/ko/alternatives"), true);
    assert.equal(hasKoreanPage("/ko/alternatives/when2meet"), true);
    assert.equal(hasKoreanPage("/tsukaikata/nomikai"), false);
    assert.equal(hasKoreanPage("/"), true);
    assert.equal(hasKoreanPage("/create"), true);
    assert.equal(hasKoreanPage("/e/abc"), true);
    assert.equal(hasKoreanPage("/tsukaikata/bonenkai"), true);
    assert.equal(pathForLocale("/tsukaikata/nomikai", "ko"), "/ko");
    assert.equal(pathForLocale("/hikaku/doodle", "ko"), "/ko");
    assert.equal(pathForLocale("/hikaku", "ko"), "/ko/alternatives");
    assert.equal(pathForLocale("/hikaku/when2meet", "ko"), "/ko/alternatives/when2meet");
    assert.equal(pathForLocale("/en/alternatives", "ko"), "/ko/alternatives");
    assert.equal(pathForLocale("/en/alternatives/when2meet", "ja"), "/hikaku/when2meet");
    assert.equal(pathForLocale("/ko/alternatives", "en"), "/en/alternatives");
    assert.equal(pathForLocale("/ko/alternatives/when2meet", "ja"), "/hikaku/when2meet");
    assert.equal(pathForLocale("/en/alternatives/doodle", "ko"), "/ko");
    assert.equal(pathForLocale("/tsukaikata", "ko"), "/ko/use-cases");
    assert.equal(pathForLocale("/tsukaikata/bonenkai", "ko"), "/ko/use-cases/songnyeonhoe");
    assert.equal(pathForLocale("/en/use-cases/holiday-party", "ko"), "/ko/use-cases/songnyeonhoe");
    assert.equal(pathForLocale("/ko/use-cases/songnyeonhoe", "ja"), "/tsukaikata/bonenkai");
    assert.equal(pathForLocale("/ko/use-cases/songnyeonhoe", "en"), "/en/use-cases/holiday-party");
    assert.equal(pathForLocale("/ko/use-cases/sinnyeonhoe", "en"), "/en/use-cases/new-year-party");
    assert.equal(pathForLocale("/ko/use-cases/hanil", "ja"), "/tsukaikata");
    assert.equal(pathForLocale("/en/use-cases/friendsgiving", "ko"), "/ko");
    assert.equal(switchLocaleHref("/e/abc/results", "key=secret", "ko"), "/ko/e/abc/results?key=secret");
    assert.equal(koreanSuggestionHref("/", "ref=bing"), "/ko?ref=bing");
    assert.equal(koreanSuggestionHref("/create", "template=bonenkai"), "/ko/create?template=bonenkai");
    assert.equal(koreanSuggestionHref("/jisa", ""), "/ko");
    assert.equal(koreanSuggestionHref("/blog/2026-10-22-hello", ""), "/ko");
    assert.equal(koreanSuggestionHref("/tsukaikata", "ref=bing"), "/ko/use-cases?ref=bing");
    assert.equal(koreanSuggestionHref("/tsukaikata/bonenkai", ""), "/ko/use-cases/songnyeonhoe");
    assert.equal(koreanSuggestionHref("/tsukaikata/nomikai", ""), "/ko");
    assert.equal(koreanSuggestionHref("/hikaku", ""), "/ko/alternatives");
    assert.equal(koreanSuggestionHref("/hikaku/when2meet", ""), "/ko/alternatives/when2meet");
    assert.equal(koreanSuggestionHref("/hikaku/doodle", ""), "/ko");
    assert.equal(browserPrefersKorean(["ko-KR", "en"]), true);
    assert.equal(browserPrefersKorean(["ko_KR"]), true);
    assert.equal(browserPrefersKorean(["en-US", "ko"]), false);
    assert.equal(browserPrefersKorean(["ja-JP"]), false);
    assert.equal(browserPrefersKorean([]), false);
  });

  it("points the English banner at the paired page and falls back to /en when that page does not exist", () => {
    // Arrange
    const englishBlogSlugs = ["2026-10-22-hello"];

    // Act / Assert
    assert.equal(englishSuggestionHref("/", ""), "/en");
    assert.equal(englishSuggestionHref("/create", "template=bonenkai"), "/en/create?template=bonenkai");
    assert.equal(englishSuggestionHref("/demo", "ref=producthunt"), "/en/demo?ref=producthunt");
    assert.equal(englishSuggestionHref("/jisa", ""), "/en/time-difference");
    assert.equal(englishSuggestionHref("/jisa/keisan", ""), "/en/meeting-planner");
    assert.equal(
      englishSuggestionHref("/jisa/tokyo-new-york", ""),
      "/en/time-difference/tokyo-new-york",
    );
    assert.equal(englishSuggestionHref("/jisa/not-a-city", ""), "/en");
    assert.equal(englishSuggestionHref("/tsukaikata", ""), "/en/use-cases");
    assert.equal(englishSuggestionHref("/hikaku", ""), "/en/alternatives");
    assert.equal(englishSuggestionHref("/hikaku/doodle", "ref=producthunt"), "/en/alternatives/doodle?ref=producthunt");
    assert.equal(englishSuggestionHref("/hikaku/chouseisan", ""), "/en");
    assert.equal(
      englishSuggestionHref("/tsukaikata/bonenkai", ""),
      "/en/use-cases/holiday-party",
    );
    assert.equal(
      englishSuggestionHref("/tsukaikata/shinnenkai", "ref=producthunt"),
      "/en/use-cases/new-year-party?ref=producthunt",
    );
    assert.equal(englishSuggestionHref("/blog", ""), "/en/blog");
    assert.equal(
      englishSuggestionHref("/blog/2026-10-22-hello", "", { englishBlogSlugs }),
      "/en/blog/2026-10-22-hello",
    );
    assert.equal(
      englishSuggestionHref("/blog/2026-10-22-only-ja", "", { englishBlogSlugs }),
      "/en",
    );
    assert.equal(englishSuggestionHref("/blog/feed.xml", ""), "/en/blog/feed.xml");
    assert.equal(englishSuggestionHref("/e/abc/results", "key=secret"), "/en/e/abc/results?key=secret");
    assert.equal(englishSuggestionHref("/not-a-page", ""), "/en");
  });

  it("opens a real diary page from every language toggle", () => {
    // Arrange — the files on disk, including same-day posts with different slugs
    const blogPosts: BlogSwitchPost[] = (["ja", "en"] as const).flatMap((locale) =>
      listPosts(locale).map((post) => ({
        slug: post.slug,
        date: post.date,
        locale: post.lang,
      })),
    );

    // Act / Assert — the toggle never builds a URL that 404s
    for (const post of blogPosts) {
      const from = blogPostPath(post.slug, post.locale);
      const to = post.locale === "ja" ? "en" : "ja";
      const href = switchLocaleHref(from, "internal=1", to, { blogPosts });
      const path = href.split("?")[0] ?? href;
      assert.equal(href.endsWith("internal=1") || href.includes("internal=1"), true);
      if (path === blogIndexPath(to)) continue;
      const slug = path.slice(path.lastIndexOf("/") + 1);
      assert.ok(getPost(slug, to), href);
    }
    assert.equal(
      switchLocaleHref("/blog/2026-11-14-indexnow", "", "en", { blogPosts }).split("?")[0],
      "/en/blog/2026-11-14-rain-dates",
    );
    assert.equal(
      switchLocaleHref("/en/blog/2026-11-14-rain-dates", "", "ja", { blogPosts }).split("?")[0],
      "/blog/2026-11-14-indexnow",
    );
    assert.equal(
      switchLocaleHref("/blog/2026-10-22-hello", "", "en", { blogPosts }),
      "/en/blog/2026-10-22-hello",
    );
    assert.equal(
      switchLocaleHref("/blog/feed.xml", "", "en", { blogPosts }),
      "/en/blog/feed.xml",
    );

    const ambiguous: BlogSwitchPost[] = [
      { slug: "2026-12-01-one", date: "2026-12-01", locale: "ja" },
      { slug: "2026-12-01-alpha", date: "2026-12-01", locale: "en" },
      { slug: "2026-12-01-beta", date: "2026-12-01", locale: "en" },
      { slug: "2026-12-02-only", date: "2026-12-02", locale: "ja" },
    ];
    assert.equal(
      switchLocaleHref("/blog/2026-12-01-one", "", "en", { blogPosts: ambiguous }),
      "/en/blog",
    );
    assert.equal(
      switchLocaleHref("/blog/2026-12-02-only", "", "en", { blogPosts: ambiguous }),
      "/en/blog",
    );
  });

  it("offers the English banner on marketing pages and hides it on create and event pages", () => {
    // Arrange / Act / Assert
    assert.equal(showsEnglishSuggestion("/"), true);
    assert.equal(showsEnglishSuggestion("/tsukaikata/bonenkai"), true);
    assert.equal(showsEnglishSuggestion("/jisa/tokyo-new-york"), true);
    assert.equal(showsEnglishSuggestion("/jisa/keisan"), true);
    assert.equal(showsEnglishSuggestion("/blog/2026-10-22-hello"), true);
    assert.equal(showsEnglishSuggestion("/create"), false);
    assert.equal(showsEnglishSuggestion("/create?template=bonenkai"), false);
    assert.equal(showsEnglishSuggestion("/e/abc"), false);
    assert.equal(showsEnglishSuggestion("/e/abc/results?key=secret"), false);
    assert.equal(showsEnglishSuggestion("/e/abc/created"), false);
    assert.equal(showsEnglishSuggestion("/demo"), false);
    assert.equal(showsEnglishSuggestion("/hikaku"), false);
  });
});

describe("answer-page chrome", () => {
  it("quiets create on the invitee screen and the demo, and leaves organizer pages loud", () => {
    // Arrange / Act / Assert
    assert.equal(isInviteeAnswerPath("/e/abc"), true);
    assert.equal(isInviteeAnswerPath("/en/e/abc"), true);
    assert.equal(isInviteeAnswerPath("/ko/e/abc/"), true);
    assert.equal(isInviteeAnswerPath("/demo"), true);
    assert.equal(isInviteeAnswerPath("/ko/demo"), true);
    assert.equal(isInviteeAnswerPath("/e/abc/results"), false);
    assert.equal(isOrganizerResultsPath("/e/abc/results"), true);
    assert.equal(isOrganizerResultsPath("/en/e/abc/results"), true);
    assert.equal(isOrganizerResultsPath("/ko/e/abc/results/"), true);
    assert.equal(isOrganizerResultsPath("/e/abc"), false);
    assert.equal(isInviteeAnswerPath("/en/e/abc/created"), false);
    assert.equal(isInviteeAnswerPath("/e/abc/edit"), false);
    assert.equal(isInviteeAnswerPath("/create"), false);
    assert.equal(isInviteeAnswerPath("/ko/create"), false);
  });

  it("marks Korean links that open an English page", () => {
    // Arrange / Act / Assert
    assert.equal(withEnglishMark("ko", "시차"), "시차 (English)");
    assert.equal(withEnglishMark("ko", "도쿄 × 뉴욕"), "도쿄 × 뉴욕 (English)");
    assert.equal(withEnglishMark("ja", "時差"), "時差");
    assert.equal(withEnglishMark("en", "Time difference"), "Time difference");
    assert.equal(withEnglishMark("ko", "시차 (English)"), "시차 (English)");
  });
});

describe("browser language hint", () => {
  it("suggests English unless the preferred language is Japanese", () => {
    // Arrange / Act / Assert
    assert.equal(browserPrefersNonJapanese(["en-US", "en"]), true);
    assert.equal(browserPrefersNonJapanese(["fr-FR", "fr"]), true);
    assert.equal(browserPrefersNonJapanese(["zh-CN"]), true);
    assert.equal(browserPrefersNonJapanese(["ja-JP", "en-US"]), false);
    assert.equal(browserPrefersNonJapanese(["ja"]), false);
    assert.equal(browserPrefersNonJapanese(["ja_JP"]), false);
    assert.equal(browserPrefersNonJapanese(["", "en"]), true);
    assert.equal(browserPrefersNonJapanese([]), false);
    assert.equal(browserPrefersNonJapanese([""]), false);
  });
});

describe("hreflang alternates", () => {
  it("drops a share mark from the canonical path", () => {
    // Arrange / Act / Assert — `?s=copy` is a visit tag, not a second page
    assert.equal(hreflangAlternates("/e/abc?s=copy").canonical, "/e/abc");
    assert.equal(hreflangAlternates("/en/e/abc?s=line").canonical, "/en/e/abc");
  });

  it("points ja, en, and x-default at the locale pair with Japanese as the default", () => {
    // Arrange
    const jaPath = "/jisa/tokyo-new-york";
    const enPath = "/en/time-difference/tokyo-new-york";

    // Act
    const fromJa = hreflangAlternates(jaPath);
    const fromEn = hreflangAlternates(enPath);
    const absolute = absoluteHreflang("https://autoki.app", enPath);

    // Assert
    assert.equal(fromJa.canonical, jaPath);
    assert.equal(fromEn.canonical, enPath);
    assert.deepEqual(fromJa.languages, {
      ja: jaPath,
      en: enPath,
      "x-default": jaPath,
    });
    assert.deepEqual(fromEn.languages, fromJa.languages);
    assert.equal(absolute.canonical, `https://autoki.app${enPath}`);
    assert.equal(absolute.languages.ja, `https://autoki.app${jaPath}`);
    assert.equal(absolute.languages.en, `https://autoki.app${enPath}`);
    assert.equal(absolute.languages["x-default"], `https://autoki.app${jaPath}`);
  });

  it("lists every English time-difference URL in the sitemap next to its Japanese pair", () => {
    // Arrange
    const stamped = new Date("2026-10-19T00:00:00.000Z");
    // Home, create, demo, time index, planner, use-case index, comparison index, plus city pairs.
    const pairedBasics = 7 + PAIRS.length;
    const altBoth = ALTERNATIVES.filter((item) => item.ja && item.en).length;
    const altJaOnly = ALTERNATIVES.filter((item) => item.ja && !item.en).length;
    const altEnOnly = ALTERNATIVES.filter((item) => item.en && !item.ja).length;
    const both = OCCASIONS.filter((occasion) => occasion.ja && occasion.en).length;
    const jaOnly = OCCASIONS.filter((occasion) => occasion.ja && !occasion.en).length;
    const enOnly = OCCASIONS.filter((occasion) => occasion.en && !occasion.ja).length;
    const koOccasions = OCCASIONS.filter((occasion) => occasion.ko).length;
    const koAlternatives = ALTERNATIVES.filter((item) => item.ko).length;
    // Home, create, demo, the use-case index, and the comparison index. City pairs stay ja/en.
    const koBasics = 5;

    // Act
    const entries = buildSitemapEntries("https://autoki.app", stamped);
    const english = entries.filter((entry) => entry.url.includes("/en"));
    const tokyo = entries.find(
      (entry) => entry.url === "https://autoki.app/en/time-difference/tokyo-new-york",
    );

    // Assert
    assert.equal(altBoth, 2);
    assert.equal(altJaOnly, 6);
    assert.equal(altEnOnly, 4);
    assert.equal(indexableRoutes().length, pairedBasics + OCCASIONS.length + ALTERNATIVES.length);
    assert.equal(english.length, pairedBasics + both + enOnly + altBoth + altEnOnly);
    assert.equal(
      entries.length,
      pairedBasics * 2 +
        both * 2 +
        jaOnly +
        enOnly +
        altBoth * 2 +
        altJaOnly +
        altEnOnly +
        koBasics +
        koOccasions +
        koAlternatives,
    );
    assert.equal(koOccasions, 7);
    assert.equal(koAlternatives, 1);
    assert.equal(
      entries.some((entry) => entry.url === "https://autoki.app/ko"),
      true,
    );
    assert.equal(
      entries.some((entry) => entry.url === "https://autoki.app/ko/create"),
      true,
    );
    assert.equal(
      entries.some((entry) => entry.url === "https://autoki.app/ko/demo"),
      true,
    );
    const home = entries.find((entry) => entry.url === "https://autoki.app");
    assert.ok(home);
    assert.equal(home.alternates.languages.ko, "https://autoki.app/ko");
    assert.equal(home.alternates.languages["x-default"], "https://autoki.app");
    const jisa = entries.find((entry) => entry.url === "https://autoki.app/jisa");
    assert.ok(jisa);
    assert.equal(jisa.alternates.languages.ko, undefined);
    assert.ok(tokyo);
    assert.equal(tokyo.alternates.languages.ja, "https://autoki.app/jisa/tokyo-new-york");
    assert.equal(
      tokyo.alternates.languages.en,
      "https://autoki.app/en/time-difference/tokyo-new-york",
    );
    assert.equal(tokyo.alternates.languages["x-default"], "https://autoki.app/jisa/tokyo-new-york");
    assert.equal(
      entries.some((entry) => entry.url.includes("/e/")),
      false,
    );
    const demo = entries.find((entry) => entry.url === "https://autoki.app/demo");
    assert.ok(demo);
    assert.equal(demo.alternates.languages.ja, "https://autoki.app/demo");
    assert.equal(demo.alternates.languages.en, "https://autoki.app/en/demo");
    assert.equal(demo.alternates.languages.ko, "https://autoki.app/ko/demo");
    assert.equal(demo.alternates.languages["x-default"], "https://autoki.app/demo");
    assert.equal(
      entries.some((entry) => entry.url === "https://autoki.app/en/demo"),
      true,
    );
    const planner = entries.find((entry) => entry.url === "https://autoki.app/jisa/keisan");
    assert.ok(planner);
    assert.equal(planner.alternates.languages.ja, "https://autoki.app/jisa/keisan");
    assert.equal(planner.alternates.languages.en, "https://autoki.app/en/meeting-planner");
    assert.equal(planner.alternates.languages["x-default"], "https://autoki.app/jisa/keisan");
    assert.equal(
      entries.some((entry) => entry.url === "https://autoki.app/en/meeting-planner"),
      true,
    );
  });

  it("pairs 忘年会 with the holiday party page and 新年会 with the New Year party page", () => {
    // Arrange
    const stamped = new Date("2026-10-19T00:00:00.000Z");

    // Act
    const fromJa = hreflangAlternates("/tsukaikata/bonenkai");
    const fromEn = hreflangAlternates("/en/use-cases/holiday-party");
    const shinnen = hreflangAlternates("/tsukaikata/shinnenkai");
    const friendsgiving = hreflangAlternates("/en/use-cases/friendsgiving");
    const entries = buildSitemapEntries("https://autoki.app", stamped);
    const switched = pathForLocale("/tsukaikata/shinnenkai", "en");

    // Assert
    assert.equal(fromJa.canonical, "/tsukaikata/bonenkai");
    assert.equal(fromEn.canonical, "/en/use-cases/holiday-party");
    assert.equal(fromJa.languages.ja, "/tsukaikata/bonenkai");
    assert.equal(fromJa.languages.en, "/en/use-cases/holiday-party");
    assert.equal(fromJa.languages.ko, "/ko/use-cases/songnyeonhoe");
    assert.equal(fromJa.languages["x-default"], "/tsukaikata/bonenkai");
    assert.deepEqual(fromEn.languages, fromJa.languages);
    assert.deepEqual(hreflangAlternates("/ko/use-cases/songnyeonhoe").languages, fromJa.languages);
    assert.equal(
      hreflangAlternates("/ko/use-cases/songnyeonhoe").canonical,
      "/ko/use-cases/songnyeonhoe",
    );
    assert.equal(shinnen.languages.ja, "/tsukaikata/shinnenkai");
    assert.equal(shinnen.languages.en, "/en/use-cases/new-year-party");
    assert.equal(shinnen.languages.ko, "/ko/use-cases/sinnyeonhoe");
    assert.equal(shinnen.languages["x-default"], "/tsukaikata/shinnenkai");
    assert.equal(friendsgiving.languages.ja, undefined);
    assert.equal(friendsgiving.languages.en, "/en/use-cases/friendsgiving");
    assert.equal(friendsgiving.languages.ko, undefined);
    const hanil = hreflangAlternates("/ko/use-cases/hanil");
    assert.equal(hanil.canonical, "/ko/use-cases/hanil");
    assert.equal(hanil.languages.ja, undefined);
    assert.equal(hanil.languages.en, undefined);
    assert.equal(hanil.languages.ko, "/ko/use-cases/hanil");
    assert.equal(hanil.languages["x-default"], "/ko/use-cases/hanil");
    assert.equal(hreflangAlternates("/tsukaikata").languages.ko, "/ko/use-cases");
    assert.equal(hreflangAlternates("/en/use-cases").languages.ko, "/ko/use-cases");
    assert.equal(hreflangAlternates("/ko/use-cases").canonical, "/ko/use-cases");
    assert.equal(switched, "/en/use-cases/new-year-party");
    assert.equal(
      entries.some((entry) => entry.url === "https://autoki.app/tsukaikata/bonenkai"),
      true,
    );
    assert.equal(
      entries.some((entry) => entry.url === "https://autoki.app/en/use-cases/holiday-party"),
      true,
    );
    assert.equal(
      entries.some((entry) => entry.url === "https://autoki.app/en/use-cases/shinnenkai"),
      false,
    );
    assert.equal(
      entries.some((entry) => entry.url === "https://autoki.app/ko/use-cases"),
      true,
    );
    assert.equal(
      entries.some((entry) => entry.url === "https://autoki.app/ko/use-cases/songnyeonhoe"),
      true,
    );
    assert.equal(
      entries.some((entry) => entry.url === "https://autoki.app/ko/use-cases/hanil"),
      true,
    );
    assert.equal(
      entries.find((entry) => entry.url === "https://autoki.app/tsukaikata/bonenkai")?.alternates
        .languages.ko,
      "https://autoki.app/ko/use-cases/songnyeonhoe",
    );
    assert.equal(
      entries.find((entry) => entry.url === "https://autoki.app/ko/use-cases/hanil")?.alternates
        .languages.ja,
      undefined,
    );
    assert.equal(
      entries.find((entry) => entry.url === "https://autoki.app/tsukaikata/shinnenkai")
        ?.alternates.languages.en,
      "https://autoki.app/en/use-cases/new-year-party",
    );
  });

  it("lists クリスマス会 and 帰省中の集まり in the sitemap without an English pair", () => {
    // Arrange
    const stamped = new Date("2026-11-30T00:00:00.000Z");

    // Act
    const entries = buildSitemapEntries("https://autoki.app", stamped);
    const christmas = hreflangAlternates("/tsukaikata/christmas");
    const kisei = hreflangAlternates("/tsukaikata/kisei");

    // Assert — holiday-party stays paired with 忘年会, not with these guides
    assert.equal(christmas.canonical, "/tsukaikata/christmas");
    assert.equal(christmas.languages.ja, "/tsukaikata/christmas");
    assert.equal(christmas.languages.en, undefined);
    assert.equal(christmas.languages.ko, undefined);
    assert.equal(christmas.languages["x-default"], "/tsukaikata/christmas");
    assert.equal(kisei.canonical, "/tsukaikata/kisei");
    assert.equal(kisei.languages.en, undefined);
    assert.equal(kisei.languages["x-default"], "/tsukaikata/kisei");
    assert.equal(pathForLocale("/tsukaikata/christmas", "en"), "/en/use-cases");
    assert.equal(pathForLocale("/tsukaikata/kisei", "ko"), "/ko");
    assert.equal(englishSuggestionHref("/tsukaikata/christmas", ""), "/en");
    assert.equal(englishSuggestionHref("/tsukaikata/kisei", ""), "/en");
    assert.equal(
      entries.some((entry) => entry.url === "https://autoki.app/tsukaikata/christmas"),
      true,
    );
    assert.equal(
      entries.some((entry) => entry.url === "https://autoki.app/tsukaikata/kisei"),
      true,
    );
    assert.equal(
      entries.some((entry) => entry.url === "https://autoki.app/en/use-cases/christmas"),
      false,
    );
    assert.equal(
      entries.some((entry) => entry.url === "https://autoki.app/en/use-cases/holiday-party"),
      true,
    );
    assert.equal(
      entries.find((entry) => entry.url === "https://autoki.app/tsukaikata/christmas")?.alternates
        .languages.en,
      undefined,
    );
  });

  it("pairs Doodle and When2meet and leaves 調整さん and Rallly on one language", () => {
    // Arrange
    const stamped = new Date("2026-10-24T00:00:00.000Z");

    // Act
    const doodle = hreflangAlternates("/hikaku/doodle");
    const when2meet = hreflangAlternates("/hikaku/when2meet");
    const compareIndex = hreflangAlternates("/hikaku");
    const chouseisan = hreflangAlternates("/hikaku/chouseisan");
    const rallly = hreflangAlternates("/en/alternatives/rallly");
    const entries = buildSitemapEntries("https://autoki.app", stamped);
    const urls = entries.map((entry) => entry.url);

    // Assert
    assert.equal(doodle.canonical, "/hikaku/doodle");
    assert.equal(doodle.languages.ja, "/hikaku/doodle");
    assert.equal(doodle.languages.en, "/en/alternatives/doodle");
    assert.equal(doodle.languages["x-default"], "/hikaku/doodle");
    assert.equal(doodle.languages.ko, undefined);
    assert.deepEqual(hreflangAlternates("/en/alternatives/doodle").languages, doodle.languages);
    assert.equal(when2meet.languages.ja, "/hikaku/when2meet");
    assert.equal(when2meet.languages.en, "/en/alternatives/when2meet");
    assert.equal(when2meet.languages.ko, "/ko/alternatives/when2meet");
    assert.equal(when2meet.languages["x-default"], "/hikaku/when2meet");
    assert.deepEqual(
      hreflangAlternates("/ko/alternatives/when2meet").languages,
      when2meet.languages,
    );
    assert.equal(compareIndex.languages.ko, "/ko/alternatives");
    assert.equal(compareIndex.languages["x-default"], "/hikaku");
    assert.deepEqual(hreflangAlternates("/ko/alternatives").languages, compareIndex.languages);
    assert.equal(chouseisan.languages.en, undefined);
    assert.equal(chouseisan.languages.ko, undefined);
    assert.equal(chouseisan.languages["x-default"], "/hikaku/chouseisan");
    assert.equal(rallly.languages.ja, undefined);
    assert.equal(rallly.languages.en, "/en/alternatives/rallly");
    assert.equal(pathForLocale("/hikaku/chouseisan", "en"), "/en/alternatives");
    assert.equal(pathForLocale("/hikaku/densuke", "en"), "/en/alternatives");
    assert.equal(pathForLocale("/hikaku/tonton", "en"), "/en/alternatives");
    assert.equal(pathForLocale("/hikaku/line-schedule", "en"), "/en/alternatives");
    assert.equal(pathForLocale("/hikaku/timetree", "en"), "/en/alternatives");
    assert.equal(pathForLocale("/hikaku/google-forms", "en"), "/en/alternatives");
    assert.equal(pathForLocale("/en/alternatives/rallly", "ja"), "/hikaku");
    assert.equal(pathForLocale("/en/alternatives/crab-fit", "ja"), "/hikaku");
    assert.equal(pathForLocale("/en/alternatives/lettucemeet", "ja"), "/hikaku");
    assert.equal(pathForLocale("/en/alternatives/whenisgood", "ja"), "/hikaku");
    assert.equal(
      switchLocaleHref("/hikaku/when2meet", "ref=producthunt", "en"),
      "/en/alternatives/when2meet?ref=producthunt",
    );
    assert.equal(
      switchLocaleHref("/hikaku/when2meet", "ref=producthunt", "ko"),
      "/ko/alternatives/when2meet?ref=producthunt",
    );
    assert.equal(switchLocaleHref("/hikaku", "", "ko"), "/ko/alternatives");
    for (const url of [
      "https://autoki.app/hikaku",
      "https://autoki.app/en/alternatives",
      "https://autoki.app/ko/alternatives",
      "https://autoki.app/hikaku/chouseisan",
      "https://autoki.app/hikaku/densuke",
      "https://autoki.app/hikaku/doodle",
      "https://autoki.app/en/alternatives/doodle",
      "https://autoki.app/hikaku/when2meet",
      "https://autoki.app/hikaku/tonton",
      "https://autoki.app/hikaku/line-schedule",
      "https://autoki.app/hikaku/timetree",
      "https://autoki.app/hikaku/google-forms",
      "https://autoki.app/en/alternatives/when2meet",
      "https://autoki.app/ko/alternatives/when2meet",
      "https://autoki.app/en/alternatives/rallly",
      "https://autoki.app/en/alternatives/crab-fit",
      "https://autoki.app/en/alternatives/lettucemeet",
      "https://autoki.app/en/alternatives/whenisgood",
    ]) {
      assert.equal(urls.includes(url), true, url);
    }
    assert.equal(urls.includes("https://autoki.app/ko/alternatives/doodle"), false);
    assert.equal(urls.includes("https://autoki.app/en/alternatives/chouseisan"), false);
    assert.equal(urls.includes("https://autoki.app/en/alternatives/tonton"), false);
    assert.equal(urls.includes("https://autoki.app/en/alternatives/line-schedule"), false);
    assert.equal(urls.includes("https://autoki.app/en/alternatives/timetree"), false);
    assert.equal(urls.includes("https://autoki.app/en/alternatives/google-forms"), false);
    assert.equal(urls.includes("https://autoki.app/hikaku/rallly"), false);
    assert.equal(urls.includes("https://autoki.app/hikaku/lettucemeet"), false);
    assert.equal(urls.includes("https://autoki.app/hikaku/whenisgood"), false);
    assert.equal(urls.includes("https://autoki.app/en/hikaku"), false);
    const doodleEntry = entries.find((entry) => entry.url === "https://autoki.app/hikaku/doodle");
    assert.equal(doodleEntry?.alternates.languages.en, "https://autoki.app/en/alternatives/doodle");
    assert.equal(doodleEntry?.alternates.languages.ko, undefined);
    assert.equal(
      entries.find((entry) => entry.url === "https://autoki.app/hikaku/when2meet")?.alternates
        .languages.ko,
      "https://autoki.app/ko/alternatives/when2meet",
    );
    assert.equal(
      entries.find((entry) => entry.url === "https://autoki.app/hikaku/chouseisan")?.alternates
        .languages.en,
      undefined,
    );
  });

  it("sends an unknown page to the locale prefix and drops a trailing slash", () => {
    // Arrange / Act / Assert
    assert.equal(pathForLocale("/secret-page/", "en"), "/en/secret-page");
    assert.equal(pathForLocale("/en/secret-page", "ja"), "/secret-page");
    assert.equal(pathForLocale("/secret-page", "ko"), "/ko");
    assert.equal(pathForLocale("secret-page", "ja"), "/secret-page");
    assert.equal(pathForLocale("/ko/", "en"), "/en");
  });

  it("fills an empty path, keeps a hash, and leaves an unknown slug on itself", () => {
    // Arrange / Act / Assert
    assert.equal(localizeReturnedPath("", "en"), "/en");
    assert.equal(localizeReturnedPath("?key=1", "ja"), "/?key=1");
    assert.equal(localizeReturnedPath("/e/abc", "en"), "/en/e/abc");
    assert.equal(
      carryInternalFlag("/e/abc#share", new URLSearchParams("internal=1")),
      "/e/abc?internal=1#share",
    );
    assert.equal(
      carryInternalFlag("/e/abc?x=1", new URLSearchParams("internal=0")),
      "/e/abc?x=1&internal=0",
    );
    const occasion = hreflangAlternates("/tsukaikata/not-a-real-slug");
    assert.equal(occasion.canonical, "/tsukaikata/not-a-real-slug");
    assert.equal(occasion.languages["x-default"], "/tsukaikata/not-a-real-slug");
    assert.equal(
      hreflangAlternates("/en/use-cases/not-a-real-slug").canonical,
      "/en/use-cases/not-a-real-slug",
    );
    assert.equal(
      hreflangAlternates("/ko/use-cases/not-a-real-slug").canonical,
      "/ko/use-cases/not-a-real-slug",
    );
    assert.equal(hreflangAlternates("/hikaku/not-a-real-slug").canonical, "/hikaku/not-a-real-slug");
    assert.equal(
      hreflangAlternates("/en/alternatives/not-a-real-slug").canonical,
      "/en/alternatives/not-a-real-slug",
    );
    assert.equal(
      hreflangAlternates("/ko/alternatives/not-a-real-slug").canonical,
      "/ko/alternatives/not-a-real-slug",
    );
    assert.equal(hreflangAlternates("/ko/secret-page").canonical, "/ko/secret-page");
    assert.equal(pathForLocale("", "ja"), "/");
  });

  it("treats next-intl's internal /ja prefix as the public Japanese path", () => {
    // Arrange / Act / Assert
    assert.equal(publicPathname("/ja"), "/");
    assert.equal(publicPathname("/ja/"), "/");
    assert.equal(publicPathname("/ja/create"), "/create");
    assert.equal(publicPathname("/ja/create/"), "/create");
    assert.equal(publicPathname("/ja/jisa/tokyo-new-york"), "/jisa/tokyo-new-york");
    assert.equal(publicPathname("/create?x=1#y"), "/create");
    assert.equal(publicPathname("create"), "/create");
    assert.equal(publicPathname(null), "/");
    assert.equal(publicPathname(""), "/");
    assert.equal(localeFromPathname("/ja/create"), "ja");
    assert.equal(localeFromPathname("/ja"), "ja");
    assert.equal(pathForLocale("/ja/create", "ko"), "/ko/create");
    assert.equal(pathForLocale("/ja/jisa", "en"), "/en/time-difference");
    assert.equal(isInviteeAnswerPath(publicPathname("/ja/e/abc")), true);
    assert.equal(isOrganizerResultsPath(publicPathname("/ja/e/abc/results")), true);
    assert.equal(showsEnglishSuggestion("/ja"), true);
    assert.equal(publicPathname("/en/create"), "/en/create");
  });
});
