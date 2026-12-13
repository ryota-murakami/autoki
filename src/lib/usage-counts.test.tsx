import assert from "node:assert/strict";
import { afterEach, describe, it, vi } from "vitest";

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

const usageCache = vi.hoisted(() => ({
  mode: "ok" as "ok" | "missing" | "string" | "error",
  store: new Map<string, unknown>(),
}));

vi.mock("next/cache", () => ({
  unstable_cache: (
    fn: () => Promise<unknown>,
    keyParts: string[],
    options: { revalidate?: number },
  ) => {
    const key = `${keyParts.join(",")}:${options.revalidate ?? ""}`;
    return async () => {
      // The real helper throws this outside a Next.js render.
      if (usageCache.mode === "missing") {
        throw new Error("Invariant: incrementalCache missing in unstable_cache");
      }
      if (usageCache.mode === "string") throw "cache boom";
      if (usageCache.mode === "error") throw new Error("cache boom");
      const hit = usageCache.store.get(key);
      if (hit) return hit;
      const value = await fn();
      usageCache.store.set(key, value);
      return value;
    };
  },
}));

import { createClient } from "@libsql/client";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nProvider } from "@/lib/i18n/provider";
import { ensureDb, resetDbForTests, setDbClientForTests } from "@/lib/db";
import { analyticsEvents, availabilities, events } from "@/lib/db/schema";
import { revalidate as homeRevalidate } from "@/app/[locale]/page";
import { revalidate as createRevalidate } from "@/app/[locale]/create/layout";
import JapaneseHome from "@/app/_pages/ja/page";
import EnglishHome, { revalidate as englishRevalidate } from "@/app/_pages/en/page";
import KoreanHome from "@/app/_pages/ko/page";
import CreateLayout from "@/app/[locale]/create/layout";
import JaShare from "@/app/_pages/ja/e/share";
import {
  formatUsageCount,
  getPublicUsageCounts,
  homeUsageClause,
  PUBLIC_USAGE_REVALIDATE_SECONDS,
  usageProof,
  publicUsageSentence,
  readPublicUsageCounts,
} from "@/lib/usage-counts";

type EventRow = {
  id: string;
  title: string;
  organizerTimezone: string;
  dateMode: "range";
  rangeStart: string;
  rangeEnd: string;
  timeStart: number;
  timeEnd: number;
  organizerKey: string;
  createdAt: string;
};

/**
 * One schedulable row. The title is the only field the tally reads.
 *
 * @param id - Public id.
 * @param title - Stored title.
 * @returns Columns {@link events} requires.
 */
function eventRow(id: string, title: string): EventRow {
  return {
    id,
    title,
    organizerTimezone: "Asia/Tokyo",
    dateMode: "range",
    rangeStart: "2026-12-20",
    rangeEnd: "2026-12-20",
    timeStart: 9,
    timeEnd: 18,
    organizerKey: "organizer-secret",
    createdAt: "2026-12-01T00:00:00.000Z",
  };
}

describe("public usage counts", () => {
  afterEach(() => {
    usageCache.mode = "ok";
    usageCache.store.clear();
    resetDbForTests();
  });

  it("prints 198 and 445 exactly, groups thousands, and hides an empty total", () => {
    // Arrange / Act / Assert
    assert.equal(PUBLIC_USAGE_REVALIDATE_SECONDS, 600);
    assert.equal(homeRevalidate, 600);
    assert.equal(createRevalidate, 600);
    assert.equal(englishRevalidate, 600);
    assert.equal(formatUsageCount("ja", 198), "198");
    assert.equal(formatUsageCount("ja", 1234), "1,234");
    assert.equal(formatUsageCount("en", 1234), "1,234");
    assert.equal(formatUsageCount("ko", 1234), "1,234");
    assert.equal(formatUsageCount("ja", 9), "9");
    assert.equal(formatUsageCount("ja", 0), null);
    assert.equal(formatUsageCount("en", Number.NaN), null);
    assert.equal(
      publicUsageSentence("ja", "events", 198),
      "これまでに198件の予定づくりに使われています",
    );
    assert.equal(
      publicUsageSentence("ja", "answers", 445),
      "これまでに445人が回答しています",
    );
    assert.equal(
      publicUsageSentence("ja", "events", 1234),
      "これまでに1,234件の予定づくりに使われています",
    );
    assert.equal(publicUsageSentence("en", "events", 198), "Used to plan 198 events so far.");
    assert.equal(
      publicUsageSentence("en", "answers", 445),
      "445 people have answered so far.",
    );
    assert.equal(
      publicUsageSentence("ko", "events", 198),
      "지금까지 198건의 일정 잡기에 사용되었습니다",
    );
    assert.equal(publicUsageSentence("ko", "answers", 445), "지금까지 445명이 답변했습니다");
    assert.equal(
      publicUsageSentence("ja", "events", 9),
      "これまでに9件の予定づくりに使われています",
    );
    assert.equal(publicUsageSentence("en", "answers", 0), null);
  });

  it("drops test titles, internal creates, and their answers from the public totals", async () => {
    // Arrange
    const client = createClient({ url: ":memory:" });
    setDbClientForTests(client);
    const db = await ensureDb();
    await db.insert(events).values([
      eventRow("realEvent1", "忘年会"),
      eventRow("bracketed1", "[test] 週次"),
      eventRow("midMarker1", "定例 [TEST] メモ"),
      eventRow("contest001", "contest night"),
      eventRow("katakana01", "テスト会議"),
      eventRow("internal01", "社内確認"),
      eventRow("loopback01", "ローカル確認"),
      eventRow("weekly0001", "週次確認"),
      eventRow("latest0001", "latest sync"),
    ]);
    await db.insert(availabilities).values([
      {
        id: "ansReal0001",
        eventId: "realEvent1",
        displayName: "佐藤",
        slots: "{}",
        createdAt: "2026-12-01T00:00:00.000Z",
      },
      {
        id: "ansTest0001",
        eventId: "bracketed1",
        displayName: "テスト",
        slots: "{}",
        createdAt: "2026-12-01T00:00:00.000Z",
      },
      {
        id: "ansHide0001",
        eventId: "internal01",
        displayName: "運営",
        slots: "{}",
        createdAt: "2026-12-01T00:00:00.000Z",
      },
      {
        id: "ansLoop0001",
        eventId: "loopback01",
        displayName: "開発",
        slots: "{}",
        createdAt: "2026-12-01T00:00:00.000Z",
      },
    ]);
    await db.insert(analyticsEvents).values([
      {
        id: "analytics01",
        type: "create_event",
        metadata: JSON.stringify({ eventId: "internal01" }),
        internal: 1,
        createdAt: "2026-12-01T00:00:00.000Z",
      },
      {
        id: "analytics02",
        type: "create_event",
        metadata: JSON.stringify({ eventId: "loopback01" }),
        internal: 0,
        referrerHost: "[::1]",
        createdAt: "2026-12-01T00:00:00.000Z",
      },
      {
        id: "analytics03",
        type: "create_event",
        metadata: JSON.stringify({ eventId: "realEvent1" }),
        internal: 0,
        referrerHost: "google.com",
        createdAt: "2026-12-01T00:00:00.000Z",
      },
      {
        id: "analytics04",
        type: "page_view",
        metadata: JSON.stringify({ eventId: "realEvent1" }),
        internal: 1,
        createdAt: "2026-12-01T00:00:00.000Z",
      },
    ]);

    // Act
    const counts = await readPublicUsageCounts();

    // Assert — 忘年会 and 週次確認 stay. `latest` contains `test`. A page view does not drop an event.
    assert.deepEqual(counts, { events: 2, answers: 1 });
  });

  it("shows 198件 and 445人 on the home, create, and answer pages", async () => {
    // Arrange
    const client = createClient({ url: ":memory:" });
    setDbClientForTests(client);
    const db = await ensureDb();
    const eventRows = Array.from({ length: 198 }, (_, index) =>
      eventRow(`real${index.toString().padStart(4, "0")}`, "忘年会"),
    );
    await db.insert(events).values(eventRows);
    const answerRows = Array.from({ length: 445 }, (_, index) => ({
      id: `ans${index.toString().padStart(4, "0")}`,
      eventId: "real0000",
      displayName: "佐藤",
      slots: "{}",
      createdAt: "2026-12-01T00:00:00.000Z",
    }));
    await db.insert(availabilities).values(answerRows);

    // Act
    const counts = await getPublicUsageCounts();
    const ja = renderToStaticMarkup(
      <I18nProvider locale="ja">{await JapaneseHome()}</I18nProvider>,
    );
    const en = renderToStaticMarkup(
      <I18nProvider locale="en">{await EnglishHome()}</I18nProvider>,
    );
    const ko = renderToStaticMarkup(
      <I18nProvider locale="ko">{await KoreanHome()}</I18nProvider>,
    );
    const create = await CreateLayout({
      children: "form",
      params: Promise.resolve({ locale: "ja" }),
    });
    const createEn = await CreateLayout({
      children: "form",
      params: Promise.resolve({ locale: "en" }),
    });
    const createKo = await CreateLayout({
      children: "form",
      params: Promise.resolve({ locale: "ko" }),
    });
    const createBare = await CreateLayout({
      children: "form",
      params: Promise.resolve({}),
    });
    const share = await JaShare({ params: Promise.resolve({ id: "real0000" }) });

    // Assert
    assert.deepEqual(counts, { events: 198, answers: 445 });
    assert.match(ja, /ログイン不要・無料・海外メンバーもOK/);
    assert.match(ja, /これまでに198件・445人が利用/);
    assert.match(ja, /data-usage="home"/);
    assert.match(ja, /<span data-usage="home" class="whitespace-nowrap">/);
    assert.equal(ja.includes("これまでに198件の予定づくりに使われています"), false);
    // The pathname mock is `/`, so the client catalog stays Japanese.
    // The clause is built on the server for that page's locale.
    assert.match(en, /198 events · 445 answers so far/);
    assert.match(ko, /지금까지 198건 · 445명이 이용/);
    assert.match(renderToStaticMarkup(create), /これまでに198件の予定づくりに使われています/);
    assert.match(renderToStaticMarkup(create), /form/);
    assert.match(renderToStaticMarkup(createEn), /Used to plan 198 events so far\./);
    assert.match(renderToStaticMarkup(createKo), /지금까지 198건의 일정 잡기에 사용되었습니다/);
    assert.match(renderToStaticMarkup(createBare), /これまでに198件の予定づくりに使われています/);
    assert.equal(share.props.eventId, "real0000");
    const shareHtml = renderToStaticMarkup(<I18nProvider locale="ja">{share}</I18nProvider>);
    assert.match(shareHtml, /これまでに445人が回答しています/);
    assert.match(shareHtml, /読み込み中/);
  });

  it("keeps the cached total when another event is created during the ten-minute window", async () => {
    // Arrange
    const client = createClient({ url: ":memory:" });
    setDbClientForTests(client);
    const db = await ensureDb();
    await db.insert(events).values(
      Array.from({ length: 12 }, (_, index) =>
        eventRow(`keep${index.toString().padStart(4, "0")}`, "忘年会"),
      ),
    );
    // Act
    const first = await getPublicUsageCounts();
    await db.insert(events).values(eventRow("keepExtra1", "忘年会"));
    const second = await getPublicUsageCounts();
    usageCache.store.clear();
    const third = await getPublicUsageCounts();
    const clause = await homeUsageClause("ja");

    // Assert — a filled cache ignores the new row. Clearing it counts 13.
    // Answers are still zero, so the home line stays off.
    assert.equal(clause, null);
    assert.deepEqual(first, { events: 12, answers: 0 });
    assert.deepEqual(second, { events: 12, answers: 0 });
    assert.deepEqual(third, { events: 13, answers: 0 });
  });

  it("omits the line when the cache or the database read fails, and the home page still renders", async () => {
    // Arrange — the cache rejects before the database is asked
    const client = createClient({ url: ":memory:" });
    setDbClientForTests(client);
    await ensureDb();
    usageCache.mode = "string";
    const errors: unknown[] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => {
      errors.push(args[0]);
    };

    // Act
    let failedCache: Awaited<ReturnType<typeof getPublicUsageCounts>> = { events: 1, answers: 1 };
    let failedQuery: Awaited<ReturnType<typeof getPublicUsageCounts>> = { events: 1, answers: 1 };
    let home = "";
    try {
      failedCache = await getPublicUsageCounts();
      usageCache.mode = "error";
      const failedCacheError = await getPublicUsageCounts();
      assert.equal(failedCacheError, null);
      assert.equal(await usageProof("ja", "events", "note"), null);
      usageCache.mode = "missing";
      client.close();
      failedQuery = await getPublicUsageCounts();
      home = renderToStaticMarkup(
        <I18nProvider locale="ja">{await JapaneseHome()}</I18nProvider>,
      );
    } finally {
      console.error = original;
    }

    // Assert
    assert.equal(failedCache, null);
    assert.equal(failedQuery, null);
    assert.equal(errors.includes("public usage counts failed"), true);
    assert.match(home, /みんなの空き時間を集める/);
    assert.doesNotMatch(home, /これまでに/);
  });
});
