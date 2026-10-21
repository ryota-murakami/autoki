import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Metadata } from "next";
import { eventPageMetadata } from "@/lib/event-metadata";

describe("event page metadata", () => {
  it("drops share utm and the organizer key from canonical and stays noindex", () => {
    // Arrange
    const share = eventPageMetadata(
      { title: "忘年会" },
      "/e/abc?utm_source=line&utm_medium=share",
      "share",
    );
    const english = eventPageMetadata(
      { title: "Dinner" },
      "/en/e/abc?utm_source=x&utm_medium=share",
      "share",
    );
    const created = eventPageMetadata(
      null,
      "/e/abc/created?key=secret&utm_source=copy&utm_medium=share",
      "created",
    );

    // Act / Assert
    assert.equal(canonicalOf(share), "/e/abc");
    assert.equal(openGraphUrl(share), "/e/abc");
    assert.equal(robotsIndex(share), false);
    assert.equal(canonicalOf(english), "/en/e/abc");
    assert.equal(languageHref(english, "ja"), "/e/abc");
    assert.equal(languageHref(english, "en"), "/en/e/abc");
    assert.equal(canonicalOf(created), "/e/abc/created");
    assert.equal(String(canonicalOf(created)).includes("key="), false);
    assert.equal(String(canonicalOf(created)).includes("utm_"), false);
    assert.equal(robotsIndex(created), false);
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

function languageHref(meta: Metadata, lang: "ja" | "en"): string | undefined {
  const href = meta.alternates?.languages?.[lang];
  return typeof href === "string" ? href : undefined;
}
