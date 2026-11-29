import assert from "node:assert/strict";
import { afterEach, describe, it } from "vitest";
import { createClient } from "@libsql/client";
import { blogArticleMetadata } from "@/lib/blog/metadata";
import { ensureDb, resetDbForTests, setDbClientForTests } from "@/lib/db";
import { events } from "@/lib/db/schema";
import { getCreatedPageSeed } from "@/lib/events";
import { DEFAULT_SITE_URL, getSiteUrl } from "@/lib/site";

describe("site origin", () => {
  afterEach(() => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    delete process.env.SITE_URL;
  });

  it("prefers the public site URL, then SITE_URL, then the production origin", () => {
    // Arrange
    process.env.NEXT_PUBLIC_SITE_URL = "https://preview.example/";
    process.env.SITE_URL = "https://ignored.example";

    // Act
    const preview = getSiteUrl();
    delete process.env.NEXT_PUBLIC_SITE_URL;
    const site = getSiteUrl();
    delete process.env.SITE_URL;
    const fallback = getSiteUrl();

    // Assert
    assert.equal(preview, "https://preview.example");
    assert.equal(site, "https://ignored.example");
    assert.equal(fallback, DEFAULT_SITE_URL);
  });
});

describe("diary article metadata", () => {
  it("names the English article for US unfurls and the Japanese article for JP", () => {
    // Arrange / Act
    const en = blogArticleMetadata("2026-10-22-hello", "en");
    const ja = blogArticleMetadata("2026-10-22-hello", "ja");

    // Assert
    assert.equal(en.openGraph?.locale, "en_US");
    assert.deepEqual(en.openGraph?.alternateLocale, ["ja_JP"]);
    assert.equal(ja.openGraph?.locale, "ja_JP");
    assert.deepEqual(ja.openGraph?.alternateLocale, ["en_US"]);
  });
});

describe("created page seed", () => {
  afterEach(() => {
    resetDbForTests();
  });

  it("trims the stored title and falls back when the database is closed", async () => {
    // Arrange
    const client = createClient({ url: ":memory:" });
    setDbClientForTests(client);
    const db = await ensureDb();
    await db.insert(events).values({
      id: "evtSeed0001",
      title: "  定例  ",
      organizerTimezone: "Asia/Tokyo",
      dateMode: "range",
      rangeStart: "2026-12-14",
      rangeEnd: "2026-12-14",
      timeStart: 9,
      timeEnd: 18,
      organizerKey: "organizer-secret",
      createdAt: "2026-10-20T00:00:00.000Z",
    });

    // Act
    const named = await getCreatedPageSeed("evtSeed0001");
    const missing = await getCreatedPageSeed("missingid");
    client.close();
    const failed = await getCreatedPageSeed("evtSeed0001");

    // Assert
    assert.deepEqual(named, { title: "定例", intent: "schedule" });
    assert.deepEqual(missing, { title: "", intent: "schedule" });
    assert.deepEqual(failed, { title: "", intent: "schedule" });
  });
});
