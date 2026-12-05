import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, it } from "vitest";
import {
  EN_EVENT_OG_SUFFIX,
  JA_EVENT_OG_SUFFIX,
  KO_EVENT_OG_SUFFIX,
  eventIdFromSharePath,
  eventOgAlt,
  eventOgDates,
  eventOgImagePath,
  eventOgTitleLayout,
  eventOgVersion,
  eventPageOgImage,
  formatEventOgPeriod,
} from "@/lib/event-og";
import { renderEventOpenGraphImage, staticEventOgResponse } from "@/lib/event-og-image";

const require = createRequire(import.meta.url);
const { fillMetadataSegment } = require("next/dist/lib/metadata/get-metadata-route.js") as {
  fillMetadataSegment: (
    segment: string,
    params: { id: string },
    lastSegment: string,
    isStatic: boolean,
  ) => string;
};

const span = {
  title: "忘年会",
  organizerTimezone: "Asia/Tokyo",
  dateMode: "range" as const,
  rangeStart: "2026-11-20",
  rangeEnd: "2026-11-27",
  timeStart: 19,
  timeEnd: 22,
};

describe("event og card copy", () => {
  it("prints the candidate span as 11/20(金)〜11/27(金) and the English weekday form", () => {
    // Arrange
    const oneDay = {
      ...span,
      dateMode: "specific" as const,
      rangeStart: null,
      rangeEnd: null,
      specificDays: JSON.stringify(["2026-11-20"]),
    };

    // Act / Assert
    assert.equal(formatEventOgPeriod(span, "ja"), "11/20(金)〜11/27(金)");
    assert.equal(formatEventOgPeriod(span, "en"), "11/20 (Fri) – 11/27 (Fri)");
    assert.equal(formatEventOgPeriod(span, "ko"), "11/20(금)~11/27(금)");
    assert.equal(formatEventOgPeriod(oneDay, "ja"), "11/20(金)");
    assert.equal(formatEventOgPeriod({ title: "名前だけ" }, "ja"), null);
  });

  it("changes the image url when the title changes and leaves results on the common card", () => {
    // Arrange
    const first = eventPageOgImage(span, "/ja/e/abc");
    const renamed = eventPageOgImage({ ...span, title: "新年会" }, "/ja/e/abc");

    // Act / Assert
    assert.notEqual(eventOgVersion(span), eventOgVersion({ ...span, title: "新年会" }));
    assert.match(first.url, /^\/e\/abc\/opengraph-image-1qystc\?v=/);
    assert.notEqual(first.url, renamed.url);
    assert.equal(eventPageOgImage(null, "/ja/e/abc").url, "/autoki-og-1200x630.png");
    assert.equal(eventPageOgImage(null, "/e/abc").url, "/autoki-og-en-1200x630.png");
    assert.equal(eventOgTitleLayout("あ".repeat(60), "ja").text.endsWith("…"), true);
    assert.equal(eventOgTitleLayout("忘年会", "ja").text, "忘年会");
  });

  it("uses the same opengraph-image path Next emits for the route group", () => {
    // Arrange / Act
    const ja = fillMetadataSegment("/(ja)/e/[id]", { id: "vwzcZ8LpMw" }, "opengraph-image", false);
    const en = fillMetadataSegment("/(en)/en/e/[id]", { id: "vwzcZ8LpMw" }, "opengraph-image", false);
    const ko = fillMetadataSegment("/(ko)/ko/e/[id]", { id: "vwzcZ8LpMw" }, "opengraph-image", false);

    // Assert
    assert.equal(ja, eventOgImagePath("vwzcZ8LpMw", "ja"));
    assert.equal(en, eventOgImagePath("vwzcZ8LpMw", "en"));
    assert.equal(ko, eventOgImagePath("vwzcZ8LpMw", "ko"));
    assert.equal(JA_EVENT_OG_SUFFIX, "1qystc");
    assert.equal(EN_EVENT_OG_SUFFIX, "1mfkpi");
    assert.equal(KO_EVENT_OG_SUFFIX, "11fy2y");
  });
});

describe("event og image file", () => {
  it("renders a Japanese and an English share card as a 1200x630 PNG", async () => {
    // Arrange
    const jaPeriod = formatEventOgPeriod(span, "ja");
    const enPeriod = formatEventOgPeriod({ ...span, title: "Dinner" }, "en");

    // Act
    const ja = Buffer.from(await renderEventOpenGraphImage("ja", span, jaPeriod));
    const en = Buffer.from(
      await renderEventOpenGraphImage("en", { ...span, title: "Dinner" }, enPeriod),
    );
    const ko = Buffer.from(
      await renderEventOpenGraphImage("ko", { ...span, title: "송년회" }, formatEventOgPeriod(span, "ko")),
    );

    // Assert
    assert.equal(ja.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    assert.equal(en.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    assert.equal(ja.readUInt32BE(16), 1200);
    assert.equal(ja.readUInt32BE(20), 630);
    assert.equal(en.readUInt32BE(16), 1200);
    assert.equal(en.readUInt32BE(20), 630);
    assert.equal(ko.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    assert.equal(ko.readUInt32BE(16), 1200);
    assert.equal(ko.readUInt32BE(20), 630);
    assert.ok(ja.length > 10_000);
    assert.ok(en.length > 10_000);
    assert.ok(ko.length > 10_000);
    assert.notEqual(ja.equals(en), true);
    assert.notEqual(ko.equals(ja), true);
  });

  it("returns the common PNG when the event cannot be drawn", async () => {
    // Arrange
    const expected = await readFile(join(process.cwd(), "public/autoki-og-1200x630.png"));

    // Act
    const response = await staticEventOgResponse("ja");
    const body = Buffer.from(await response.arrayBuffer());

    // Assert
    assert.equal(response.headers.get("content-type"), "image/png");
    assert.equal(body.equals(expected), true);
    const korean = await staticEventOgResponse("ko");
    const koreanBody = Buffer.from(await korean.arrayBuffer());
    const koreanFile = await readFile(join(process.cwd(), "public/autoki-og-ko-1200x630.png"));
    assert.equal(korean.headers.get("content-type"), "image/png");
    assert.equal(koreanBody.equals(koreanFile), true);
  });
});

describe("event card edges", () => {
  it("shrinks a medium title, drops an empty title, and reads a hash on the share path", () => {
    // Arrange
    const medium = "あ".repeat(20);
    const longer = "あ".repeat(40);

    // Act / Assert
    assert.deepEqual(eventOgTitleLayout(medium, "ja"), { text: medium, fontSize: 52 });
    assert.deepEqual(eventOgTitleLayout(longer, "ja"), { text: longer, fontSize: 44 });
    assert.deepEqual(eventOgTitleLayout("", "ja"), { text: "あうとき", fontSize: 68 });
    assert.deepEqual(eventOgTitleLayout("🎉", "en"), { text: "Autoki", fontSize: 68 });
    assert.deepEqual(eventOgTitleLayout(null, "ko"), { text: "Autoki", fontSize: 68 });
    assert.equal(eventOgAlt("  ", null, "ja"), "あうとき — 空いている時間をタップで回答");
    assert.equal(eventOgAlt("Dinner", null, "en"), "Dinner — Tap the times you're free");
    assert.equal(
      eventOgAlt("Dinner", "11/20 (Fri) – 11/27 (Fri)", "en"),
      "Dinner — 11/20 (Fri) – 11/27 (Fri). Tap the times you're free",
    );
    assert.equal(
      eventOgAlt("저녁", "11/20(금)~11/27(금)", "ko"),
      "저녁 — 11/20(금)~11/27(금). 되는 시간을 눌러 답해 주세요",
    );
    assert.equal(eventOgVersion({ title: null }), "3t0v");
    assert.equal(eventIdFromSharePath("/ja/e/abc#top"), "abc");
    assert.equal(eventIdFromSharePath("/e/abc#top"), "abc");
    assert.equal(eventIdFromSharePath("/en/e/abc?utm=1"), "abc");
    assert.deepEqual(
      eventOgDates({ dateMode: "specific", specificDays: "{", organizerTimezone: "" }),
      [],
    );
    assert.deepEqual(
      eventOgDates({
        dateMode: "range",
        rangeStart: "2026-11-02",
        rangeEnd: "2026-11-02",
        organizerTimezone: "Asia/Tokyo",
      }),
      ["2026-11-02"],
    );
    assert.deepEqual(eventPageOgImage(null, "/en/e/abc"), {
      url: "/autoki-og-en-1200x630.png",
      width: 1200,
      height: 630,
      alt: "Autoki — Collect everyone's free times and pick a date fast",
    });
    assert.deepEqual(eventPageOgImage(null, "/ko/e/abc"), {
      url: "/autoki-og-ko-1200x630.png",
      width: 1200,
      height: 630,
      alt: "Autoki — 모두의 빈 시간을 모아 바로 날짜를 정하세요",
    });
    assert.equal(eventPageOgImage(span, "/ja/e/abc/results").url, "/autoki-og-1200x630.png");
    assert.equal(eventPageOgImage(span, "/e/abc/results").url, "/autoki-og-en-1200x630.png");
    assert.equal(
      eventPageOgImage(span, "/ja/e/vwzcZ8LpMw").url,
      "/e/vwzcZ8LpMw/opengraph-image-1qystc?v=1hokjhh",
    );
    assert.equal(
      eventPageOgImage(span, "/e/vwzcZ8LpMw").url,
      "/en/e/vwzcZ8LpMw/opengraph-image-1mfkpi?v=1hokjhh",
    );
  });
});
