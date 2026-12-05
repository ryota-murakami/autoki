import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { Metadata } from "next";
import { eventPageMetadata } from "@/lib/event-metadata";
import { EN_OG_IMAGE_PATH, KO_OG_IMAGE_PATH, OG_IMAGE_PATH } from "@/lib/site";

const dinner = {
  title: "忘年会",
  organizerTimezone: "Asia/Tokyo",
  dateMode: "range" as const,
  rangeStart: "2026-11-20",
  rangeEnd: "2026-11-27",
  timeStart: 19,
  timeEnd: 22,
};

describe("event page metadata", () => {
  it("drops share utm and the organizer key from canonical and stays noindex", () => {
    // Arrange
    const share = eventPageMetadata(
      { title: "忘年会" },
      "/ja/e/abc?utm_source=line&utm_medium=share",
      "share",
    );
    const english = eventPageMetadata(
      { title: "Dinner" },
      "/e/abc?utm_source=x&utm_medium=share",
      "share",
    );
    const created = eventPageMetadata(
      null,
      "/ja/e/abc/created?key=secret&utm_source=copy&utm_medium=share",
      "created",
    );

    // Act / Assert
    assert.equal(canonicalOf(share), "/ja/e/abc");
    assert.equal(openGraphUrl(share), "/ja/e/abc");
    assert.equal(robotsIndex(share), false);
    assert.equal(canonicalOf(english), "/e/abc");
    assert.equal(languageHref(english, "ja"), "/ja/e/abc");
    assert.equal(languageHref(english, "en"), "/e/abc");
    assert.equal(canonicalOf(created), "/ja/e/abc/created");
    assert.equal(String(canonicalOf(created)).includes("key="), false);
    assert.equal(String(canonicalOf(created)).includes("utm_"), false);
    assert.equal(robotsIndex(created), false);
  });

  it("points a share card at the event image and keeps the common card when the event is missing", () => {
    // Arrange
    const share = eventPageMetadata(dinner, "/ja/e/abc?utm_source=copy&utm_medium=share", "share");
    const english = eventPageMetadata(
      { ...dinner, title: "Dinner" },
      "/e/abc?utm_source=x&utm_medium=share",
      "share",
    );
    const missing = eventPageMetadata(null, "/ja/e/missing", "share");
    const missingEnglish = eventPageMetadata(null, "/e/missing", "share");
    const renamed = eventPageMetadata({ ...dinner, title: "新年会" }, "/ja/e/abc", "share");
    const results = eventPageMetadata(dinner, "/ja/e/abc/results", "results");

    // Act
    const shareImage = firstImage(share);
    const englishImage = firstImage(english);

    // Assert
    assert.equal(share.title, "忘年会");
    assert.match(shareImage.url, /^\/e\/abc\/opengraph-image-1qystc\?v=[a-z0-9]+$/);
    assert.equal(shareImage.alt, "忘年会 — 11/20(金)〜11/27(金)。空いている時間をタップで回答");
    assert.equal(shareImage.width, 1200);
    assert.equal(shareImage.height, 630);
    assert.equal(twitterCard(share), "summary_large_image");
    assert.equal(twitterImageUrl(share), shareImage.url);
    assert.match(englishImage.url, /^\/en\/e\/abc\/opengraph-image-1mfkpi\?v=[a-z0-9]+$/);
    assert.equal(englishImage.alt, "Dinner — 11/20 (Fri) – 11/27 (Fri). Tap the times you're free");
    assert.equal(twitterCard(english), "summary_large_image");
    assert.notEqual(shareImage.url, firstImage(renamed).url);
    assert.equal(firstImage(missing).url, OG_IMAGE_PATH);
    assert.equal(firstImage(missingEnglish).url, EN_OG_IMAGE_PATH);
    const korean = eventPageMetadata(dinner, "/ko/e/abc?utm_source=copy&utm_medium=share", "share");
    const koreanImage = firstImage(korean);
    assert.match(koreanImage.url, /^\/ko\/e\/abc\/opengraph-image-11fy2y\?v=[a-z0-9]+$/);
    assert.equal(
      koreanImage.alt,
      "忘年会 — 11/20(금)~11/27(금). 되는 시간을 눌러 답해 주세요",
    );
    assert.equal(korean.openGraph?.locale, "ko_KR");
    assert.equal(languageHref(korean, "ko"), "/ko/e/abc");
    assert.equal(languageHref(korean, "ja"), "/ja/e/abc");
    assert.equal(canonicalOf(korean), "/ko/e/abc");
    assert.equal(firstImage(eventPageMetadata(null, "/ko/e/missing", "share")).url, KO_OG_IMAGE_PATH);
    assert.equal(firstImage(results).url, OG_IMAGE_PATH);
    assert.equal(twitterCard(missing), "summary_large_image");
  });
});

function canonicalOf(meta: Metadata): string | undefined {
  const canonical = meta.alternates?.canonical;
  return typeof canonical === "string" ? canonical : undefined;
}

function openGraphUrl(meta: Metadata): string | undefined {
  const url = meta.openGraph?.url;
  return typeof url === "string" ? url : undefined;
}

function robotsIndex(meta: Metadata): boolean | undefined {
  const robots = meta.robots;
  if (!robots || typeof robots === "string") return undefined;
  return robots.index ?? undefined;
}

function languageHref(meta: Metadata, lang: "ja" | "en" | "ko"): string | undefined {
  const href = meta.alternates?.languages?.[lang];
  return typeof href === "string" ? href : undefined;
}

function firstImage(meta: Metadata): { url: string; alt?: string; width?: number; height?: number } {
  const images = meta.openGraph && "images" in meta.openGraph ? meta.openGraph.images : undefined;
  const image = Array.isArray(images) ? images[0] : images;
  assert.ok(image && typeof image === "object" && "url" in image);
  const url = image.url instanceof URL ? image.url.href : String(image.url);
  const width = typeof image.width === "number" ? image.width : undefined;
  const height = typeof image.height === "number" ? image.height : undefined;
  return { url, alt: image.alt, width, height };
}

function twitterCard(meta: Metadata): string | undefined {
  const twitter = meta.twitter;
  if (!twitter || !("card" in twitter)) return undefined;
  return twitter.card;
}

function twitterImageUrl(meta: Metadata): string | undefined {
  const twitter = meta.twitter;
  if (!twitter || !("images" in twitter) || !twitter.images) return undefined;
  const image = Array.isArray(twitter.images) ? twitter.images[0] : twitter.images;
  if (!image) return undefined;
  if (typeof image === "string") return image;
  if (image instanceof URL) return image.href;
  const url = image.url;
  return url instanceof URL ? url.href : String(url);
}
