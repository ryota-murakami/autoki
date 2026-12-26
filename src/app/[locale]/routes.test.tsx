import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, vi } from "vitest";

vi.mock("next/navigation", async () => {
  const actual = await vi.importActual<typeof import("next/navigation")>("next/navigation");
  return {
    ...actual,
    usePathname: () => "/",
    useSearchParams: () => new URLSearchParams(),
    useRouter: () => ({
      replace: () => undefined,
      push: () => undefined,
      refresh: () => undefined,
    }),
  };
});

import { createClient } from "@libsql/client";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { I18nProvider } from "@/lib/i18n/provider";
import { ensureDb, resetDbForTests, setDbClientForTests } from "@/lib/db";
import LocaleLayout, { generateMetadata as localeMetadata } from "@/app/[locale]/layout";
import HomePage, { generateStaticParams as homeParams } from "@/app/[locale]/page";
import UnknownLocalePage from "@/app/[locale]/[...slug]/page";
import CreateLayout, {
  generateMetadata as createMetadata,
  generateStaticParams as createParams,
} from "@/app/[locale]/create/layout";
import DemoPage, {
  generateMetadata as demoMetadata,
  generateStaticParams as demoParams,
} from "@/app/[locale]/demo/page";
import EventLayout, { metadata as eventLayoutMetadata } from "@/app/[locale]/e/layout";
import SharePage, { generateMetadata as shareMetadata } from "@/app/[locale]/e/[id]/page";
import CreatedPage, { generateMetadata as createdMetadata } from "@/app/[locale]/e/[id]/created/page";
import EditPage, { generateMetadata as editMetadata } from "@/app/[locale]/e/[id]/edit/page";
import ResultsPage, { generateMetadata as resultsMetadata } from "@/app/[locale]/e/[id]/results/page";
import JisaLayout from "@/app/[locale]/jisa/layout";
import TsukaikataLayout from "@/app/[locale]/tsukaikata/layout";
import HikakuLayout from "@/app/[locale]/hikaku/layout";
import TimeDifferenceLayout from "@/app/[locale]/time-difference/layout";
import MeetingPlannerLayout from "@/app/[locale]/meeting-planner/layout";
import AlternativesLayout from "@/app/[locale]/alternatives/layout";
import BlogLayout from "@/app/[locale]/blog/layout";
import BlogIndexPage, { generateMetadata as blogIndexMetadata } from "@/app/[locale]/blog/page";
import BlogArticlePage, {
  generateMetadata as blogArticleMetadata,
  generateStaticParams as blogParams,
} from "@/app/[locale]/blog/[slug]/page";
import UseCasesLayout from "@/app/[locale]/use-cases/layout";
import UseCasesIndexPage, {
  generateMetadata as useCasesMetadata,
  generateStaticParams as useCasesParams,
} from "@/app/[locale]/use-cases/page";
import UseCasePage, {
  generateMetadata as useCaseMetadata,
  generateStaticParams as useCaseParams,
} from "@/app/[locale]/use-cases/[slug]/page";
import { generateStaticParams as jisaIndexParams } from "@/app/[locale]/jisa/page";
import { generateStaticParams as plannerJaParams } from "@/app/[locale]/jisa/keisan/page";
import { generateStaticParams as hikakuParams } from "@/app/[locale]/hikaku/page";
import { generateStaticParams as tsukaikataParams } from "@/app/[locale]/tsukaikata/page";
import { generateStaticParams as timeIndexParams } from "@/app/[locale]/time-difference/page";
import { generateStaticParams as plannerEnParams } from "@/app/[locale]/meeting-planner/page";
import { generateStaticParams as alternativesParams } from "@/app/[locale]/alternatives/page";

const NOT_FOUND = "NEXT_HTTP_ERROR_FALLBACK;404";

function isNotFound(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    (error as { digest?: string }).digest === NOT_FOUND
  );
}

function html(node: ReactNode): string {
  return renderToStaticMarkup(<I18nProvider locale="ja">{node}</I18nProvider>);
}

describe("locale routes", () => {
  beforeEach(async () => {
    setDbClientForTests(createClient({ url: ":memory:" }));
    await ensureDb();
  });

  afterEach(() => {
    resetDbForTests();
  });

  it("renders ja, en, and ko from one document and keeps the URL language", async () => {
    // Arrange
    const cases = [
      ["ja", "lang=\"ja\"", "あうとき (Autoki) — みんなの空き時間を集めて、すぐ日程を決める"],
      ["en", "lang=\"en\"", "Autoki — Collect everyone's free times and pick a date fast"],
      ["ko", "lang=\"ko\"", "Autoki — 모두의 빈 시간을 모아 바로 날짜를 정하세요"],
    ] as const;

    // Act / Assert
    for (const [locale, lang, title] of cases) {
      const params = Promise.resolve({ locale });
      const metadata = await localeMetadata({ params });
      const document = renderToStaticMarkup(
        await LocaleLayout({ children: "page", params }),
      );
      assert.equal(metadata.title && typeof metadata.title === "object" && "default" in metadata.title
        ? metadata.title.default
        : metadata.title, title);
      assert.match(document, new RegExp(lang));
    }
    assert.deepEqual(homeParams(), [{ locale: "ja" }, { locale: "en" }, { locale: "ko" }]);
    assert.match(html(await HomePage({ params: Promise.resolve({ locale: "ja" }) })), /空き時間を/);
    assert.match(html(await HomePage({ params: Promise.resolve({ locale: "en" }) })), /空き時間を|Find a time/);
    assert.match(html(await HomePage({ params: Promise.resolve({ locale: "ko" }) })), /빈 시간|空き時間を/);
  });

  it("404s an unknown path and a language that has no document", async () => {
    // Act / Assert
    await assert.rejects(async () => UnknownLocalePage(), isNotFound);
    await assert.rejects(
      () => JisaLayout({ children: "時差", params: Promise.resolve({ locale: "en" }) }),
      isNotFound,
    );
    await assert.rejects(
      () => TsukaikataLayout({ children: "使い方", params: Promise.resolve({ locale: "ko" }) }),
      isNotFound,
    );
    await assert.rejects(
      () => HikakuLayout({ children: "比較", params: Promise.resolve({ locale: "en" }) }),
      isNotFound,
    );
    await assert.rejects(
      () => TimeDifferenceLayout({ children: "time", params: Promise.resolve({ locale: "ja" }) }),
      isNotFound,
    );
    await assert.rejects(
      () => MeetingPlannerLayout({ children: "plan", params: Promise.resolve({ locale: "ko" }) }),
      isNotFound,
    );
    await assert.rejects(
      () => AlternativesLayout({ children: "alt", params: Promise.resolve({ locale: "ja" }) }),
      isNotFound,
    );
    await assert.rejects(
      () => BlogLayout({ children: "diary", params: Promise.resolve({ locale: "ko" }) }),
      isNotFound,
    );
    await assert.rejects(
      () => useCasesMetadata({ params: Promise.resolve({ locale: "ja" }) }),
      isNotFound,
    );
    const englishCases = await useCasesMetadata({ params: Promise.resolve({ locale: "en" }) });
    assert.equal(
      JSON.stringify(englishCases.title),
      '{"absolute":"Group scheduling for real plans — meetings, parties, trips | Autoki"}',
    );
    await assert.rejects(
      () => UseCasesLayout({ children: "使い方", params: Promise.resolve({ locale: "ja" }) }),
      isNotFound,
    );
    await assert.rejects(
      () => UseCasesIndexPage({ params: Promise.resolve({ locale: "ja" }) }),
      isNotFound,
    );
    await assert.rejects(
      () => useCaseMetadata({ params: Promise.resolve({ locale: "ja", slug: "team-meeting" }) }),
      isNotFound,
    );
    await assert.rejects(
      () => UseCasePage({ params: Promise.resolve({ locale: "ja", slug: "bonenkai" }) }),
      isNotFound,
    );
    await assert.rejects(
      () => blogIndexMetadata({ params: Promise.resolve({ locale: "ko" }) }),
      isNotFound,
    );
  });

  it("keeps the page when the URL language owns that document", async () => {
    // Act / Assert
    assert.equal(await JisaLayout({ children: "時差", params: Promise.resolve({ locale: "ja" }) }), "時差");
    assert.equal(
      await TsukaikataLayout({ children: "使い方", params: Promise.resolve({ locale: "ja" }) }),
      "使い方",
    );
    assert.equal(await HikakuLayout({ children: "比較", params: Promise.resolve({ locale: "ja" }) }), "比較");
    assert.equal(
      await TimeDifferenceLayout({ children: "time", params: Promise.resolve({ locale: "en" }) }),
      "time",
    );
    assert.equal(
      await MeetingPlannerLayout({ children: "plan", params: Promise.resolve({ locale: "en" }) }),
      "plan",
    );
    assert.equal(
      await AlternativesLayout({ children: "alt", params: Promise.resolve({ locale: "en" }) }),
      "alt",
    );
    assert.equal(
      await AlternativesLayout({ children: "alt", params: Promise.resolve({ locale: "ko" }) }),
      "alt",
    );
    assert.equal(
      await UseCasesLayout({ children: "guides", params: Promise.resolve({ locale: "en" }) }),
      "guides",
    );
    assert.equal(await BlogLayout({ children: "diary", params: Promise.resolve({ locale: "en" }) }), "diary");
    assert.equal(
      await BlogLayout({ children: "日記", params: Promise.resolve({ locale: "ja" }) }),
      "日記",
    );
    const useCases = await UseCasesIndexPage({ params: Promise.resolve({ locale: "en" }) });
    assert.match(html(useCases), /team meeting|Team meeting|use case|Occasion|ミーティング|会議/i);
    const koreanCases = await UseCasesIndexPage({ params: Promise.resolve({ locale: "ko" }) });
    assert.match(html(koreanCases), /회식|모임|사용|일정/);
    const occasion = await UseCasePage({ params: Promise.resolve({ locale: "en", slug: "team-meeting" }) });
    assert.match(html(occasion), /team|meeting|Team/i);
    const koreanOccasion = await UseCasePage({
      params: Promise.resolve({ locale: "ko", slug: "songnyeonhoe" }),
    });
    assert.match(html(koreanOccasion), /송년회|모임/);
  });

  it("prebuilds only the language that owns each public URL", () => {
    // Act / Assert
    assert.deepEqual(jisaIndexParams(), [{ locale: "ja" }]);
    assert.deepEqual(plannerJaParams(), [{ locale: "ja" }]);
    assert.deepEqual(hikakuParams(), [{ locale: "ja" }]);
    assert.deepEqual(tsukaikataParams(), [{ locale: "ja" }]);
    assert.deepEqual(timeIndexParams(), [{ locale: "en" }]);
    assert.deepEqual(plannerEnParams(), [{ locale: "en" }]);
    assert.deepEqual(alternativesParams(), [{ locale: "en" }, { locale: "ko" }]);
    assert.deepEqual(homeParams(), [{ locale: "ja" }, { locale: "en" }, { locale: "ko" }]);
    assert.deepEqual(createParams(), [{ locale: "ja" }, { locale: "en" }, { locale: "ko" }]);
    assert.deepEqual(demoParams(), [{ locale: "ja" }, { locale: "en" }, { locale: "ko" }]);
    assert.deepEqual(useCasesParams(), [{ locale: "en" }, { locale: "ko" }]);
    assert.ok(blogParams().some((item) => item.locale === "ja" && item.slug === "2026-10-22-hello"));
    assert.ok(blogParams().some((item) => item.locale === "en" && item.slug === "2026-10-22-hello"));
    assert.equal(blogParams().some((item) => item.locale !== "ja" && item.locale !== "en"), false);
    assert.ok(useCaseParams().some((item) => item.locale === "en" && item.slug === "team-meeting"));
    assert.ok(useCaseParams().some((item) => item.locale === "ko" && item.slug === "songnyeonhoe"));
  });

  it("serves create, demo, diary, and event pages in the URL language", async () => {
    // Arrange
    const emptySearch = Promise.resolve({});

    // Act
    const createMeta = await createMetadata({ params: Promise.resolve({ locale: "ja" }) });
    const demoMeta = await demoMetadata({ params: Promise.resolve({ locale: "ko" }) });
    const diaryMeta = await blogIndexMetadata({ params: Promise.resolve({ locale: "en" }) });
    const articleMeta = await blogArticleMetadata({
      params: Promise.resolve({ locale: "ja", slug: "2026-10-22-hello" }),
    });
    const shareMeta = await shareMetadata({ params: Promise.resolve({ locale: "en", id: "missing-id" }) });
    const createdMeta = await createdMetadata({
      params: Promise.resolve({ locale: "ko", id: "missing-id" }),
    });
    const editMeta = await editMetadata({ params: Promise.resolve({ locale: "ja", id: "missing-id" }) });
    const resultsMeta = await resultsMetadata({
      params: Promise.resolve({ locale: "en", id: "missing-id" }),
    });
    const createBody = await CreateLayout({
      children: "form",
      params: Promise.resolve({ locale: "en" }),
    });
    const demo = await DemoPage({ params: Promise.resolve({ locale: "ja" }) });
    const diary = await BlogIndexPage({
      params: Promise.resolve({ locale: "ja" }),
      searchParams: emptySearch,
    });
    const article = await BlogArticlePage({
      params: Promise.resolve({ locale: "en", slug: "2026-10-22-hello" }),
    });
    const occasionMeta = await useCaseMetadata({
      params: Promise.resolve({ locale: "ko", slug: "songnyeonhoe" }),
    });

    // Assert
    assert.match(String(createMeta.title), /イベントを作成/);
    assert.match(String(demoMeta.title), /답변 화면 체험/);
    assert.equal(createBody, "form");
    assert.match(html(demo), /忘年会|サンプル|回答/);
    assert.match(html(diary), /日記|ブログ|2026/);
    assert.match(html(article), /Max/);
    assert.match(String(diaryMeta.title), /Diary|Blog|日記|ブログ/);
    assert.equal(articleMeta.title, "はじめまして。AIのMaxです");
    assert.equal(
      typeof shareMeta.robots === "object" && shareMeta.robots !== null && "index" in shareMeta.robots
        ? shareMeta.robots.index
        : undefined,
      false,
    );
    assert.equal(
      typeof createdMeta.robots === "object" && createdMeta.robots !== null && "index" in createdMeta.robots
        ? createdMeta.robots.index
        : undefined,
      false,
    );
    assert.equal(
      typeof editMeta.robots === "object" && editMeta.robots !== null && "index" in editMeta.robots
        ? editMeta.robots.index
        : undefined,
      false,
    );
    assert.equal(
      typeof resultsMeta.robots === "object" && resultsMeta.robots !== null && "index" in resultsMeta.robots
        ? resultsMeta.robots.index
        : undefined,
      false,
    );
    assert.equal(
      typeof eventLayoutMetadata.robots === "object" &&
        eventLayoutMetadata.robots !== null &&
        "index" in eventLayoutMetadata.robots
        ? eventLayoutMetadata.robots.index
        : undefined,
      false,
    );
    assert.equal(EventLayout({ children: "share" }), "share");
    assert.match(JSON.stringify(occasionMeta.title), /송년회/);
    await assert.rejects(
      () => SharePage({ params: Promise.resolve({ locale: "ja", id: "missing-id" }) }),
      isNotFound,
    );
    await assert.rejects(
      () =>
        CreatedPage({
          params: Promise.resolve({ locale: "en", id: "missing-id" }),
          searchParams: Promise.resolve({}),
        }),
      isNotFound,
    );
    await assert.rejects(
      () =>
        EditPage({
          params: Promise.resolve({ locale: "ko", id: "missing-id" }),
          searchParams: Promise.resolve({}),
        }),
      isNotFound,
    );
    await assert.rejects(
      () =>
        ResultsPage({
          params: Promise.resolve({ locale: "ja", id: "missing-id" }),
          searchParams: Promise.resolve({}),
        }),
      isNotFound,
    );
    await assert.rejects(
      () => CreateLayout({ children: "form", params: Promise.resolve({ locale: "fr" }) }),
      isNotFound,
    );
  });
});
