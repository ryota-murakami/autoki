import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PAIRS } from "@/lib/time-diff/pairs";
import {
  absoluteHreflang,
  buildSitemapEntries,
  hreflangAlternates,
  indexableRoutes,
  localeFromPathname,
  localizeReturnedPath,
  pathForLocale,
  switchLocaleHref,
} from "@/lib/i18n/paths";

describe("locale routing", () => {
  it("keeps the Japanese URLs and opens English under /en", () => {
    // Arrange
    const cases = [
      ["/", "/en"],
      ["/create", "/en/create"],
      ["/jisa", "/en/time-difference"],
      ["/jisa/tokyo-new-york", "/en/time-difference/tokyo-new-york"],
      ["/jisa/london-singapore", "/en/time-difference/london-singapore"],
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
      localizeReturnedPath("/e/abc/created?key=secret", "en"),
      "/en/e/abc/created?key=secret",
    );
    assert.equal(localizeReturnedPath("/e/abc/created?key=secret", "ja"), "/e/abc/created?key=secret");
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

    // Act
    const entries = buildSitemapEntries("https://autoki.app", stamped);
    const english = entries.filter((entry) => entry.url.includes("/en"));
    const tokyo = entries.find(
      (entry) => entry.url === "https://autoki.app/en/time-difference/tokyo-new-york",
    );

    // Assert
    assert.equal(indexableRoutes().length, PAIRS.length + 3);
    assert.equal(english.length, PAIRS.length + 3);
    assert.equal(entries.length, (PAIRS.length + 3) * 2);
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
  });
});
