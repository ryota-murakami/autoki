import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { OCCASIONS } from "@/lib/occasions/meta";
import { PAIRS } from "@/lib/time-diff/pairs";
import {
  absoluteHreflang,
  buildSitemapEntries,
  englishSuggestionHref,
  hreflangAlternates,
  indexableRoutes,
  localeFromPathname,
  localizeReturnedPath,
  pathForLocale,
  switchLocaleHref,
} from "@/lib/i18n/paths";
import { browserPrefersNonJapanese } from "@/lib/i18n/locale-preference";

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
      ["/tsukaikata/bonenkai", "/en/use-cases/holiday-party"],
      ["/tsukaikata/meeting", "/en/use-cases/team-meeting"],
      ["/tsukaikata/ryokou", "/en/use-cases/trip"],
      ["/blog", "/en/blog"],
      ["/blog/2026-10-22-hello", "/en/blog/2026-10-22-hello"],
      ["/blog/feed.xml", "/en/blog/feed.xml"],
      ["/e/abc", "/en/e/abc"],
      ["/e/abc/results", "/en/e/abc/results"],
      ["/e/abc/created", "/en/e/abc/created"],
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
    assert.equal(
      englishSuggestionHref("/tsukaikata/bonenkai", ""),
      "/en/use-cases/holiday-party",
    );
    assert.equal(englishSuggestionHref("/tsukaikata/shinnenkai", "ref=producthunt"), "/en?ref=producthunt");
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
    const pairedBasics = 6 + PAIRS.length;
    const both = OCCASIONS.filter((occasion) => occasion.ja && occasion.en).length;
    const jaOnly = OCCASIONS.filter((occasion) => occasion.ja && !occasion.en).length;
    const enOnly = OCCASIONS.filter((occasion) => occasion.en && !occasion.ja).length;

    // Act
    const entries = buildSitemapEntries("https://autoki.app", stamped);
    const english = entries.filter((entry) => entry.url.includes("/en"));
    const tokyo = entries.find(
      (entry) => entry.url === "https://autoki.app/en/time-difference/tokyo-new-york",
    );

    // Assert
    assert.equal(indexableRoutes().length, pairedBasics + OCCASIONS.length);
    assert.equal(english.length, pairedBasics + both + enOnly);
    assert.equal(entries.length, pairedBasics * 2 + both * 2 + jaOnly + enOnly);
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

  it("pairs 忘年会 with the holiday party page and leaves 新年会 without an English URL", () => {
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
    assert.equal(fromJa.languages["x-default"], "/tsukaikata/bonenkai");
    assert.deepEqual(fromEn.languages, fromJa.languages);
    assert.equal(shinnen.languages.ja, "/tsukaikata/shinnenkai");
    assert.equal(shinnen.languages.en, undefined);
    assert.equal(shinnen.languages["x-default"], "/tsukaikata/shinnenkai");
    assert.equal(friendsgiving.languages.ja, undefined);
    assert.equal(friendsgiving.languages.en, "/en/use-cases/friendsgiving");
    assert.equal(switched, "/en/use-cases");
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
      entries.find((entry) => entry.url === "https://autoki.app/tsukaikata/shinnenkai")
        ?.alternates.languages.en,
      undefined,
    );
  });
});
