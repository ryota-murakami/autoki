import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AlternativeIndexView } from "@/components/alternative-index-view";
import { AlternativePageView } from "@/components/alternative-page-view";
import { OccasionPageView } from "@/components/occasion-page-view";
import { TimeDiffArticle } from "@/components/time-diff-article";
import { TimeDiffIndexView } from "@/components/time-diff-index-view";
import { TimeDiffPairView } from "@/components/time-diff-pair-view";
import { renderEventOpenGraphImage } from "@/lib/event-og-image";
import { pairCopy } from "@/lib/time-diff/copy";
import { computePairFacts } from "@/lib/time-diff/compute";
import { getPair } from "@/lib/time-diff/pairs";

describe("server views that only some locales reach", () => {
  it("paints a share card with no date line", async () => {
    // Act
    const png = await renderEventOpenGraphImage("en", { title: "定例" }, null);

    // Assert
    assert.ok(png.byteLength > 32);
  });

  it("marks a shared working hour and lists the city pairs", () => {
    // Arrange
    const pair = getPair("tokyo-seoul");
    assert.ok(pair);
    const facts = computePairFacts(pair, new Date("2026-11-15T00:00:00.000Z"));
    const copy = pairCopy(facts, "ja");

    // Act
    const article = renderToStaticMarkup(
      createElement(TimeDiffArticle, { copy, facts, related: [], locale: "ja" }),
    );
    const index = renderToStaticMarkup(createElement(TimeDiffIndexView, { locale: "ja" }));
    const comparisons = renderToStaticMarkup(
      createElement(AlternativeIndexView, { locale: "ja" }),
    );
    const doodle = renderToStaticMarkup(
      createElement(AlternativePageView, { slug: "doodle", locale: "en" }),
    );
    const meeting = renderToStaticMarkup(
      createElement(OccasionPageView, { slug: "meeting", locale: "ja" }),
    );
    const hanil = renderToStaticMarkup(
      createElement(OccasionPageView, { slug: "hanil", locale: "ko" }),
    );

    // Assert
    assert.match(article, /bg-emerald-50/);
    assert.match(article, /2026年11月15日/);
    assert.match(article, /日本（東京）と韓国（ソウル）の時差は今ありません/);
    assert.match(article, /時差早見表/);
    const h1At = article.indexOf("<h1");
    const answerAt = article.indexOf("時差は今ありません");
    const clocksAt = article.indexOf("live-clocks");
    assert.equal(h1At < answerAt && answerAt < clocksAt, true);

    const singapore = renderToStaticMarkup(
      createElement(TimeDiffPairView, { slug: "tokyo-singapore", locale: "ja" }),
    );
    assert.match(singapore, /日本（東京）とシンガポールの時差は今1時間/);
    assert.equal(singapore.includes("シンガポール（シンガポール）"), false);
    assert.match(singapore, /"name":"日本（東京）とシンガポールの時差は今1時間・時差早見表"/);
    assert.match(index, /東京/);
    assert.match(comparisons, /調整さん/);
    assert.match(doodle, /Doodle/);
    assert.match(meeting, /ほかのツールと比べる/);
    assert.match(hanil, /한일 모임/);
  });
});
