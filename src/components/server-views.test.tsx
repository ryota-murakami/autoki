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
    const koreanIndex = renderToStaticMarkup(
      createElement(AlternativeIndexView, { locale: "ko" }),
    );
    const koreanWhen = renderToStaticMarkup(
      createElement(AlternativePageView, { slug: "when2meet", locale: "ko" }),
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
    assert.match(article, /ソウルと東京の現在時刻/);
    assert.match(article, /data-testid="local-now"/);
    assert.match(article, /2026年11月15日（日）/);
    assert.match(article, /09:00/);
    assert.match(article, /ソウルは今何時？/);
    const h1At = article.indexOf("<h1");
    const answerAt = article.indexOf("時差は今ありません");
    const clocksAt = article.indexOf("live-clocks");
    const offsetAt = article.indexOf("いまの時差");
    const localNowAt = article.indexOf("ソウルと東京の現在時刻");
    assert.equal(h1At < answerAt && answerAt < clocksAt, true);
    assert.equal(offsetAt < localNowAt, true);

    const singapore = renderToStaticMarkup(
      createElement(TimeDiffPairView, { slug: "tokyo-singapore", locale: "ja" }),
    );
    assert.match(singapore, /日本（東京）とシンガポールの時差は今1時間/);
    assert.equal(singapore.includes("シンガポール（シンガポール）"), false);
    assert.match(singapore, /"name":"日本（東京）とシンガポールの時差は今1時間・時差早見表"/);
    assert.match(singapore, /シンガポールは今何時？/);
    assert.match(singapore, /シンガポールの現在時刻/);
    assert.match(index, /東京/);
    assert.match(comparisons, /調整さん/);
    assert.match(comparisons, /LINEスケジュール/);
    assert.match(comparisons, /TimeTree/);
    assert.match(comparisons, /Google フォーム/);
    assert.match(comparisons, /href="\/hikaku\/google-forms"/);
    assert.match(doodle, /Doodle/);
    assert.match(koreanIndex, /그룹 일정 도구 비교/);
    assert.match(koreanWhen, /When2meet\(웬투밋\)과 Autoki/);
    assert.equal(koreanWhen.includes("다른 비교"), false);
    assert.match(meeting, /ほかのツールと比べる/);
    assert.match(hanil, /한일 모임/);
  });

  it("matches the time-difference legend to the dark highlight rows", () => {
    // Arrange — Tokyo and New York have no 9:00–18:00 overlap on this date.
    const pair = getPair("tokyo-new-york");
    assert.ok(pair);
    const facts = computePairFacts(pair, new Date("2026-11-15T00:00:00.000Z"));
    const ja = pairCopy(facts, "ja");
    const en = pairCopy(facts, "en");

    // Act
    const article = renderToStaticMarkup(
      createElement(TimeDiffArticle, { copy: ja, facts, related: [], locale: "ja" }),
    );
    const english = renderToStaticMarkup(
      createElement(TimeDiffArticle, { copy: en, facts, related: [], locale: "en" }),
    );

    // Assert — light swatches stay bright. Dark swatches use the row fill.
    assert.match(article, /bg-emerald-50 dark:bg-emerald-950\/40|bg-emerald-200 dark:bg-emerald-950\/40/);
    assert.match(article, /inline-block h-3 w-3 rounded-sm bg-emerald-200 dark:bg-emerald-950\/40/);
    assert.match(article, /bg-amber-50 dark:bg-amber-950\/30/);
    assert.match(article, /inline-block h-3 w-3 rounded-sm bg-amber-200 dark:bg-amber-950\/30/);
    assert.match(article, /scheme-light-copy">[^<]*表の黄色い行が妥協枠です。/);
    assert.match(article, /scheme-dark-copy">[^<]*表の暗い琥珀色の行が妥協枠です。/);
    assert.match(article, /scheme-light-copy">[^<]*、黄は 7:00–22:00/);
    assert.match(article, /scheme-dark-copy">[^<]*、暗い琥珀色は 7:00–22:00/);
    assert.match(english, /scheme-light-copy">[^<]*Amber rows are the compromise\./);
    assert.match(english, /scheme-dark-copy">[^<]*Dark amber rows are the compromise\./);
    assert.match(english, /scheme-light-copy">[^<]*Amber is the 07:00–22:00 compromise\./);
    assert.match(english, /scheme-dark-copy">[^<]*Dark amber is the 07:00–22:00 compromise\./);
  });
});
