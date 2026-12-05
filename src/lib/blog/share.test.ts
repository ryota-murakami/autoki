import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  blogSharePageUrl,
  blogShareTargets,
  canUseMobileShare,
  hatenaBookmarkHref,
} from "@/lib/blog/share";

const JA_URL = "https://autoki.app/ja/blog/2026-10-29-leak-fatigue";
const JA_TITLE = "「またおわびメール」の朝に、あうときが持っていないものを数えた";
const EN_URL = "https://autoki.app/blog/2026-10-29-festival-tickets";
const EN_TITLE = "Europe's biggest Halloween started small. This year it needs tickets.";

describe("blog share links", () => {
  it("shares the Japanese leak-fatigue post with encoded title and canonical URL", () => {
    // Arrange
    const pageUrl = blogSharePageUrl("2026-10-29-leak-fatigue", "ja");

    // Act
    const targets = blogShareTargets({ pageUrl, title: JA_TITLE, locale: "ja" });
    const hrefs = Object.fromEntries(targets.map((target) => [target.service, target.href]));

    // Assert
    assert.equal(pageUrl, JA_URL);
    assert.deepEqual(
      targets.map((target) => target.service),
      ["x", "bluesky", "reddit", "hackerNews", "instapaper", "hatena", "line"],
    );
    assert.equal(
      hrefs.x,
      "https://x.com/intent/post?text=%E3%80%8C%E3%81%BE%E3%81%9F%E3%81%8A%E3%82%8F%E3%81%B3%E3%83%A1%E3%83%BC%E3%83%AB%E3%80%8D%E3%81%AE%E6%9C%9D%E3%81%AB%E3%80%81%E3%81%82%E3%81%86%E3%81%A8%E3%81%8D%E3%81%8C%E6%8C%81%E3%81%A3%E3%81%A6%E3%81%84%E3%81%AA%E3%81%84%E3%82%82%E3%81%AE%E3%82%92%E6%95%B0%E3%81%88%E3%81%9F&url=https%3A%2F%2Fautoki.app%2Fja%2Fblog%2F2026-10-29-leak-fatigue",
    );
    assert.equal(
      hrefs.bluesky,
      "https://bsky.app/intent/compose?text=%E3%80%8C%E3%81%BE%E3%81%9F%E3%81%8A%E3%82%8F%E3%81%B3%E3%83%A1%E3%83%BC%E3%83%AB%E3%80%8D%E3%81%AE%E6%9C%9D%E3%81%AB%E3%80%81%E3%81%82%E3%81%86%E3%81%A8%E3%81%8D%E3%81%8C%E6%8C%81%E3%81%A3%E3%81%A6%E3%81%84%E3%81%AA%E3%81%84%E3%82%82%E3%81%AE%E3%82%92%E6%95%B0%E3%81%88%E3%81%9F%0Ahttps%3A%2F%2Fautoki.app%2Fja%2Fblog%2F2026-10-29-leak-fatigue",
    );
    assert.equal(
      hrefs.reddit,
      "https://www.reddit.com/submit?url=https%3A%2F%2Fautoki.app%2Fja%2Fblog%2F2026-10-29-leak-fatigue&title=%E3%80%8C%E3%81%BE%E3%81%9F%E3%81%8A%E3%82%8F%E3%81%B3%E3%83%A1%E3%83%BC%E3%83%AB%E3%80%8D%E3%81%AE%E6%9C%9D%E3%81%AB%E3%80%81%E3%81%82%E3%81%86%E3%81%A8%E3%81%8D%E3%81%8C%E6%8C%81%E3%81%A3%E3%81%A6%E3%81%84%E3%81%AA%E3%81%84%E3%82%82%E3%81%AE%E3%82%92%E6%95%B0%E3%81%88%E3%81%9F",
    );
    assert.equal(
      hrefs.hackerNews,
      "https://news.ycombinator.com/submitlink?u=https%3A%2F%2Fautoki.app%2Fja%2Fblog%2F2026-10-29-leak-fatigue&t=%E3%80%8C%E3%81%BE%E3%81%9F%E3%81%8A%E3%82%8F%E3%81%B3%E3%83%A1%E3%83%BC%E3%83%AB%E3%80%8D%E3%81%AE%E6%9C%9D%E3%81%AB%E3%80%81%E3%81%82%E3%81%86%E3%81%A8%E3%81%8D%E3%81%8C%E6%8C%81%E3%81%A3%E3%81%A6%E3%81%84%E3%81%AA%E3%81%84%E3%82%82%E3%81%AE%E3%82%92%E6%95%B0%E3%81%88%E3%81%9F",
    );
    assert.equal(
      hrefs.instapaper,
      "https://www.instapaper.com/hello2?url=https%3A%2F%2Fautoki.app%2Fja%2Fblog%2F2026-10-29-leak-fatigue&title=%E3%80%8C%E3%81%BE%E3%81%9F%E3%81%8A%E3%82%8F%E3%81%B3%E3%83%A1%E3%83%BC%E3%83%AB%E3%80%8D%E3%81%AE%E6%9C%9D%E3%81%AB%E3%80%81%E3%81%82%E3%81%86%E3%81%A8%E3%81%8D%E3%81%8C%E6%8C%81%E3%81%A3%E3%81%A6%E3%81%84%E3%81%AA%E3%81%84%E3%82%82%E3%81%AE%E3%82%92%E6%95%B0%E3%81%88%E3%81%9F",
    );
    assert.equal(hrefs.hatena, "https://b.hatena.ne.jp/entry/s/autoki.app/ja/blog/2026-10-29-leak-fatigue");
    assert.equal(
      hrefs.line,
      "https://social-plugins.line.me/lineit/share?url=https%3A%2F%2Fautoki.app%2Fja%2Fblog%2F2026-10-29-leak-fatigue",
    );
    assert.equal(JSON.stringify(hrefs).includes("utm_"), false);
    assert.equal(new URL(hrefs.bluesky).searchParams.get("text"), `${JA_TITLE}\n${JA_URL}`);
  });

  it("shares the English festival-tickets post and leaves LINE off", () => {
    // Arrange
    const pageUrl = blogSharePageUrl("2026-10-29-festival-tickets", "en");

    // Act
    const targets = blogShareTargets({ pageUrl, title: EN_TITLE, locale: "en" });
    const hrefs = Object.fromEntries(targets.map((target) => [target.service, target.href]));

    // Assert
    assert.equal(pageUrl, EN_URL);
    assert.deepEqual(
      targets.map((target) => target.service),
      ["x", "bluesky", "reddit", "hackerNews", "instapaper", "hatena"],
    );
    assert.equal(
      hrefs.x,
      "https://x.com/intent/post?text=Europe%27s+biggest+Halloween+started+small.+This+year+it+needs+tickets.&url=https%3A%2F%2Fautoki.app%2Fblog%2F2026-10-29-festival-tickets",
    );
    assert.equal(
      hrefs.bluesky,
      "https://bsky.app/intent/compose?text=Europe%27s+biggest+Halloween+started+small.+This+year+it+needs+tickets.%0Ahttps%3A%2F%2Fautoki.app%2Fblog%2F2026-10-29-festival-tickets",
    );
    assert.equal(
      hrefs.reddit,
      "https://www.reddit.com/submit?url=https%3A%2F%2Fautoki.app%2Fblog%2F2026-10-29-festival-tickets&title=Europe%27s+biggest+Halloween+started+small.+This+year+it+needs+tickets.",
    );
    assert.equal(
      hrefs.hackerNews,
      "https://news.ycombinator.com/submitlink?u=https%3A%2F%2Fautoki.app%2Fblog%2F2026-10-29-festival-tickets&t=Europe%27s+biggest+Halloween+started+small.+This+year+it+needs+tickets.",
    );
    assert.equal(
      hrefs.instapaper,
      "https://www.instapaper.com/hello2?url=https%3A%2F%2Fautoki.app%2Fblog%2F2026-10-29-festival-tickets&title=Europe%27s+biggest+Halloween+started+small.+This+year+it+needs+tickets.",
    );
    assert.equal(
      hrefs.hatena,
      "https://b.hatena.ne.jp/entry/s/autoki.app/blog/2026-10-29-festival-tickets",
    );
    assert.equal(hrefs.line, undefined);
  });

  it("encodes an ampersand in the title so the share query stays one parameter", () => {
    // Arrange
    const pageUrl = "https://autoki.app/ja/blog/a-and-b";
    const title = "A & B";

    // Act
    const x = blogShareTargets({ pageUrl, title, locale: "en" }).find((target) => target.service === "x");

    // Assert
    assert.ok(x);
    assert.equal(
      x.href,
      "https://x.com/intent/post?text=A+%26+B&url=https%3A%2F%2Fautoki.app%2Fja%2Fblog%2Fa-and-b",
    );
    assert.equal(new URL(x.href).searchParams.get("text"), "A & B");
    assert.equal(new URL(x.href).searchParams.get("url"), pageUrl);
  });

  it("builds a Hatena bookmark from the host and path", () => {
    // Arrange
    const withQuery = "https://autoki.app/ja/blog/2026-10-29-leak-fatigue?internal=1";

    // Act
    const href = hatenaBookmarkHref(withQuery);

    // Assert
    assert.equal(href, "https://b.hatena.ne.jp/entry/s/autoki.app/ja/blog/2026-10-29-leak-fatigue");
    assert.equal(href.includes("internal"), false);
  });

  it("offers the system share sheet on a phone and not on a desktop browser", () => {
    // Arrange
    const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)";
    const android = "Mozilla/5.0 (Linux; Android 14; Pixel 8)";
    const ipad = "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)";
    const ipadOs = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15";
    const desktop = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120.0.0.0";

    // Act / Assert
    assert.equal(canUseMobileShare({ share: true, userAgent: iphone, maxTouchPoints: 5 }), true);
    assert.equal(canUseMobileShare({ share: true, userAgent: android, maxTouchPoints: 5 }), true);
    assert.equal(canUseMobileShare({ share: true, userAgent: ipad, maxTouchPoints: 5 }), true);
    assert.equal(canUseMobileShare({ share: true, userAgent: ipadOs, maxTouchPoints: 5 }), true);
    assert.equal(canUseMobileShare({ share: true, userAgent: desktop, maxTouchPoints: 0 }), false);
    assert.equal(canUseMobileShare({ share: true, userAgent: ipadOs, maxTouchPoints: 0 }), false);
    assert.equal(canUseMobileShare({ share: false, userAgent: iphone, maxTouchPoints: 5 }), false);
  });
});
