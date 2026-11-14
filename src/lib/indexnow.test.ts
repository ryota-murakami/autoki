import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  INDEXNOW_KEY,
  INDEXNOW_KEY_FILENAME,
  buildIndexNowPayload,
  chunkIndexNowUrls,
  filterIndexNowUrls,
  parseSitemapLocs,
} from "./indexnow";

describe("IndexNow URL list", () => {
  it("keeps each public https://autoki.app URL once and drops event, API, and other hosts", () => {
    // Arrange
    const urls = [
      "https://autoki.app",
      "https://autoki.app/",
      "https://autoki.app/blog/2026-11-13-shichigosan",
      "https://autoki.app/en/blog/2026-11-13-friday-13th",
      "https://autoki.app/en/use-cases/holiday-party",
      "https://autoki.app/events",
      "https://autoki.app/blog/2026-11-13-shichigosan",
      "https://autoki.app/e/abc",
      "https://autoki.app/e/abc/results",
      "https://autoki.app/en/e/abc",
      "https://autoki.app/en/e",
      "https://autoki.app/api/events",
      "https://autoki.app/api/analytics/summary",
      "http://autoki.app/blog",
      "https://www.autoki.app/blog",
      "https://autoki-git-main.vercel.app/blog",
      "https://autoki.app.evil.example/blog",
      "not a url",
    ];

    // Act
    const kept = filterIndexNowUrls(urls);

    // Assert
    assert.deepEqual(kept, [
      "https://autoki.app/",
      "https://autoki.app/blog/2026-11-13-shichigosan",
      "https://autoki.app/en/blog/2026-11-13-friday-13th",
      "https://autoki.app/en/use-cases/holiday-party",
      "https://autoki.app/events",
    ]);
  });

  it("builds an IndexNow body with host, key, keyLocation, and only the public URLs", () => {
    // Arrange
    const urls = filterIndexNowUrls([
      "https://autoki.app/blog/2026-11-13-shichigosan",
      "https://autoki.app/en/blog/2026-11-13-friday-13th",
      "https://autoki.app/e/secret",
      "https://autoki.app/en/e/secret",
      "https://autoki.app/api/events",
    ]);

    // Act
    const payload = buildIndexNowPayload(urls);

    // Assert
    assert.deepEqual(payload, {
      host: "autoki.app",
      key: "712c5dbe3b3410c0d7ebe29c138db828",
      keyLocation: "https://autoki.app/712c5dbe3b3410c0d7ebe29c138db828.txt",
      urlList: [
        "https://autoki.app/blog/2026-11-13-shichigosan",
        "https://autoki.app/en/blog/2026-11-13-friday-13th",
      ],
    });
    assert.equal(payload.key, INDEXNOW_KEY);
    assert.equal(payload.urlList.some((url) => url.includes("/e/")), false);
    assert.equal(payload.urlList.some((url) => url.includes("/api/")), false);
  });

  it("splits a submission after 10,000 URLs", () => {
    // Arrange
    const urls = Array.from(
      { length: 10_001 },
      (_, index) => `https://autoki.app/p/${index}`,
    );

    // Act
    const chunks = chunkIndexNowUrls(urls);
    const first = buildIndexNowPayload(chunks[0]);
    const second = buildIndexNowPayload(chunks[1]);

    // Assert
    assert.equal(chunks.length, 2);
    assert.equal(first.urlList.length, 10_000);
    assert.deepEqual(second.urlList, ["https://autoki.app/p/10000"]);
    assert.equal(first.host, "autoki.app");
    assert.equal(first.keyLocation, "https://autoki.app/712c5dbe3b3410c0d7ebe29c138db828.txt");
  });

  it("reads sitemap loc entries and skips alternate links", () => {
    // Arrange
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset>
<url>
<loc>https://autoki.app/blog?x=1&amp;y=2</loc>
<xhtml:link rel="alternate" href="https://autoki.app/en/blog" />
</url>
<url>
<loc>https://autoki.app/e/private</loc>
</url>
</urlset>`;

    // Act
    const locs = parseSitemapLocs(xml);

    // Assert
    assert.deepEqual(locs, [
      "https://autoki.app/blog?x=1&y=2",
      "https://autoki.app/e/private",
    ]);
    assert.deepEqual(filterIndexNowUrls(locs), ["https://autoki.app/blog?x=1&y=2"]);
  });

  it("serves the IndexNow key as the exact body of /<key>.txt", () => {
    // Arrange
    const keyFile = resolve(
      dirname(fileURLToPath(import.meta.url)),
      "../../public",
      INDEXNOW_KEY_FILENAME,
    );

    // Act
    const body = readFileSync(keyFile);

    // Assert
    assert.equal(body.toString("utf8"), "712c5dbe3b3410c0d7ebe29c138db828");
    assert.equal(body.length, 32);
  });
});
