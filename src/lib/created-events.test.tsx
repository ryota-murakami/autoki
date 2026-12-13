import assert from "node:assert/strict";
import { describe, it, vi } from "vitest";
import { type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { CreateEventForm } from "@/app/[locale]/create/page";
import { CreateRecentCopy } from "@/components/create-recent-copy";
import {
  CREATED_EVENTS_STORAGE_KEY,
  formatCreatedEventDate,
  parseCreatedEvents,
  readCreatedEvents,
  recentCopyEntries,
  recentCopyHref,
  rememberCreatedEvent,
  resolveRecentCopyEvents,
  type CreatedEventRecord,
  type CreatedEventStorage,
} from "@/lib/created-events";
import { getMessages, type Locale } from "@/lib/i18n/messages";
import { I18nProvider } from "@/lib/i18n/provider";

const router = {
  back: () => undefined,
  forward: () => undefined,
  refresh: () => undefined,
  hmrRefresh: () => undefined,
  push: () => undefined,
  replace: () => undefined,
  prefetch: () => undefined,
};

function render(locale: Locale, node: ReactNode): string {
  return renderToStaticMarkup(
    <AppRouterContext.Provider value={router as never}>
      <I18nProvider locale={locale}>{node}</I18nProvider>
    </AppRouterContext.Provider>,
  );
}

function memoryStorage(initial?: string): CreatedEventStorage & { snapshot(): string | null } {
  let value = initial ?? null;
  return {
    getItem: (key) => (key === CREATED_EVENTS_STORAGE_KEY ? value : null),
    setItem: (key, next) => {
      if (key === CREATED_EVENTS_STORAGE_KEY) value = next;
    },
    snapshot: () => value,
  };
}

function row(id: string, title: string, createdAt: string): CreatedEventRecord {
  return { id, title, createdAt };
}

const TOKYO = "2026-11-26T03:00:00.000Z";

const savedEvents: CreatedEventRecord[] = [
  row("evtNew", "[test] 新しい定例", "2026-11-26T03:00:00.000Z"),
  row("evtMid", "[test] 中間", "2026-11-25T03:00:00.000Z"),
  row("evtOld", "[test] 古い", "2026-11-24T03:00:00.000Z"),
  row("evtDrop", "[test] 出さない", "2026-11-23T03:00:00.000Z"),
];

function openEvent(id: string): Response {
  return Response.json({
    title: `予定 ${id}`,
    organizerTimezone: "Asia/Tokyo",
    dateMode: "range",
    rangeStart: "2026-12-08",
    rangeEnd: "2026-12-10",
    timeStartMinutes: 600,
    timeEndMinutes: 1080,
    slotDurationMinutes: 60,
    organizerKey: "secret-key",
  });
}

describe("created event history", () => {
  it("saves the public id, title, and created time and leaves the organizer key out", () => {
    // Arrange
    const storage = memoryStorage(
      JSON.stringify([
        {
          id: "evtOld",
          title: "前の定例",
          createdAt: "2026-11-25T03:00:00.000Z",
          organizerKey: "secret-key",
          key: "secret-key",
        },
      ]),
    );

    // Act
    const saved = rememberCreatedEvent(
      {
        id: "evtNew",
        title: "定例\n続き",
        createdAt: TOKYO,
        organizerKey: "secret-key",
      } as { id: string; title: string; createdAt: string },
      storage,
    );
    const read = readCreatedEvents(storage);

    // Assert — the secret never lands in storage or in the value the form reads back
    assert.deepEqual(
      saved.map((event) => event.title),
      ["定例 続き", "前の定例"],
    );
    assert.deepEqual(Object.keys(read[0] ?? {}).sort(), ["createdAt", "id", "title"]);
    assert.equal(read[0]?.id, "evtNew");
    assert.equal(read[0]?.createdAt, TOKYO);
    assert.equal(storage.snapshot()?.includes("secret"), false);
    assert.equal(storage.snapshot()?.includes("organizer"), false);
    assert.equal(JSON.stringify(read).includes("secret"), false);
  });

  it("keeps the ten newest events and drops the older one", () => {
    // Arrange
    const storage = memoryStorage();

    // Act
    let saved: CreatedEventRecord[] = [];
    for (let index = 0; index < 11; index += 1) {
      saved = rememberCreatedEvent(
        {
          id: `evt${index}`,
          title: `予定${index}`,
          createdAt: new Date(Date.UTC(2026, 10, 26, 12, 0, index)).toISOString(),
        },
        storage,
      );
    }

    // Assert
    assert.equal(saved.length, 10);
    assert.equal(saved[0]?.id, "evt10");
    assert.equal(saved[9]?.id, "evt1");
    assert.equal(saved.some((event) => event.id === "evt0"), false);
    assert.equal(readCreatedEvents(storage).length, 10);
  });

  it("moves a repeated event to the front instead of storing it twice", () => {
    // Arrange
    const storage = memoryStorage();
    rememberCreatedEvent(
      { id: "evtA", title: "定例", createdAt: "2026-11-26T01:00:00.000Z" },
      storage,
    );
    rememberCreatedEvent(
      { id: "evtB", title: "飲み会", createdAt: "2026-11-26T02:00:00.000Z" },
      storage,
    );

    // Act
    const saved = rememberCreatedEvent(
      { id: "evtA", title: "定例の次", createdAt: "2026-11-26T03:00:00.000Z" },
      storage,
    );

    // Assert
    assert.deepEqual(
      saved.map((event) => [event.id, event.title]),
      [
        ["evtA", "定例の次"],
        ["evtB", "飲み会"],
      ],
    );
  });

  it("ignores a blank title, a bad id, broken storage, and a write that fails", () => {
    // Arrange
    let writes = 0;
    const refusing: CreatedEventStorage = {
      getItem: () => null,
      setItem: () => {
        writes += 1;
      },
    };
    const broken = memoryStorage("{");
    const full = memoryStorage(
      JSON.stringify([row("evtKeep", "残す", "2026-11-26T01:00:00.000Z")]),
    );
    const original = full.snapshot();
    const quota: CreatedEventStorage = {
      getItem: () => original,
      setItem: () => {
        throw new Error("quota");
      },
    };

    // Act
    const blank = rememberCreatedEvent(
      { id: "evtNew", title: " \n ", createdAt: TOKYO },
      refusing,
    );
    const badId = rememberCreatedEvent(
      { id: "../secret", title: "定例", createdAt: TOKYO },
      refusing,
    );
    const kept = rememberCreatedEvent(
      { id: "evtNew", title: "次", createdAt: TOKYO },
      quota,
    );

    // Assert
    assert.deepEqual(blank, []);
    assert.deepEqual(badId, []);
    assert.equal(writes, 0);
    assert.deepEqual(readCreatedEvents(broken), []);
    assert.deepEqual(parseCreatedEvents("{\"organizerKey\":\"secret-key\"}"), []);
    assert.equal(kept.length, 1);
    assert.equal(kept[0]?.id, "evtKeep");
    assert.equal(full.snapshot(), original);
    assert.equal(readCreatedEvents(null).length, 0);
    assert.deepEqual(rememberCreatedEvent({ id: "evtNew", title: "定例" }, null), []);
  });

  it("labels the created day in the device zone", () => {
    // Arrange / Act / Assert — 03:00Z is noon in Tokyo on the 26th, and 15:30Z is the next morning
    assert.equal(formatCreatedEventDate(TOKYO, "ja", "Asia/Tokyo"), "11月26日 (木)");
    assert.equal(formatCreatedEventDate(TOKYO, "en", "Asia/Tokyo"), "Nov 26 (Thu)");
    assert.equal(formatCreatedEventDate(TOKYO, "ko", "Asia/Tokyo"), "11월 26일 (목)");
    assert.equal(
      formatCreatedEventDate("2026-11-26T15:30:00.000Z", "ja", "Asia/Tokyo"),
      "11月27日 (金)",
    );
    assert.equal(formatCreatedEventDate("not-a-time", "ja", "Asia/Tokyo"), "");
  });
});

describe("recent copy on the create form", () => {
  it("shows nothing when this device has no earlier events", () => {
    // Arrange / Act
    const html = render("ja", <CreateEventForm search="" />);
    const empty = render("ja", <CreateEventForm search="" recentEvents={[]} />);

    // Assert — a first visit stays the blank form
    assert.equal(html.includes("前に作った予定から作る"), false);
    assert.equal(html.includes("data-create-recent-copy"), false);
    assert.equal(empty.includes("前に作った予定から作る"), false);
    assert.equal(empty.includes("data-create-recent-copy"), false);
  });

  it("shows nothing when create was opened with from", () => {
    // Arrange / Act
    const html = render(
      "ja",
      <CreateEventForm
        search="from=evtNew"
        seed={null}
        recentEvents={savedEvents}
        recentTimeZone="Asia/Tokyo"
      />,
    );

    // Assert — the form is already a copy, so the list stays hidden
    assert.equal(parseCreatedEvents(JSON.stringify(savedEvents)).length, 4);
    assert.deepEqual(
      recentCopyEntries({
        from: "evtNew",
        records: savedEvents,
        availableIds: new Set(savedEvents.map((event) => event.id)),
      }),
      [],
    );
    assert.equal(html.includes("data-create-recent-copy"), false);
    assert.equal(html.includes("前に作った予定から作る"), false);
    assert.equal(html.includes("[test] 新しい定例"), false);
  });

  it("skips a deleted event and a fetch that fails, and does not send an organizer key", async () => {
    // Arrange — the newest rows cannot be copied. Later rows fill the three slots.
    const records = [
      row("gone", "消えた", "2026-11-26T06:00:00.000Z"),
      row("bad", "壊れた", "2026-11-26T05:00:00.000Z"),
      row("offline", "届かない", "2026-11-26T04:00:00.000Z"),
      row("ok1", "一つ目", "2026-11-26T03:00:00.000Z"),
      row("ok2", "二つ目", "2026-11-26T02:00:00.000Z"),
      row("ok3", "三つ目", "2026-11-26T01:00:00.000Z"),
      row("ok4", "四つ目", "2026-11-25T03:00:00.000Z"),
    ];
    const calls: string[] = [];
    const fetchImpl: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      calls.push(url);
      const id = url.split("/").pop() ?? "";
      if (id === "gone") return new Response(JSON.stringify({ error: "not_found" }), { status: 404 });
      if (id === "bad") return Response.json({ title: "壊れた" });
      if (id === "offline") throw new Error("network");
      return openEvent(id);
    };

    // Act
    const visible = await resolveRecentCopyEvents(records, { locale: "ja", fetchImpl });
    const controller = new AbortController();
    controller.abort();
    let abortedCalls = 0;
    const aborted = await resolveRecentCopyEvents(records, {
      locale: "ja",
      signal: controller.signal,
      fetchImpl: async () => {
        abortedCalls += 1;
        return openEvent("ok1");
      },
    });

    // Assert
    assert.deepEqual(
      visible.map((event) => event.id),
      ["ok1", "ok2", "ok3"],
    );
    assert.deepEqual(calls, [
      "/api/events/gone",
      "/api/events/bad",
      "/api/events/offline",
      "/api/events/ok1",
      "/api/events/ok2",
      "/api/events/ok3",
    ]);
    assert.equal(calls.some((url) => url.includes("secret") || url.includes("key=") || url.includes("organizer")), false);
    assert.equal(JSON.stringify(visible).includes("secret"), false);
    assert.deepEqual(aborted, []);
    assert.equal(abortedCalls, 0);
    assert.deepEqual(
      recentCopyEntries({
        from: null,
        records,
        availableIds: new Set(["ok1", "ok2", "ok3", "ok4"]),
      }).map((event) => event.id),
      ["ok1", "ok2", "ok3"],
    );
  });

  it("drops the event named by the hour-old notice and keeps the next three", async () => {
    // Arrange — the newest open event is the one the notice already shows
    const records = [
      row("ok1", "一つ目", "2026-11-26T03:00:00.000Z"),
      row("ok2", "二つ目", "2026-11-26T02:00:00.000Z"),
      row("ok3", "三つ目", "2026-11-26T01:00:00.000Z"),
      row("ok4", "四つ目", "2026-11-25T03:00:00.000Z"),
    ];
    const fetchImpl: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      return openEvent(url.split("/").pop() ?? "");
    };

    // Act
    const listed = recentCopyEntries({
      from: null,
      records,
      availableIds: new Set(records.map((event) => event.id)),
      excludeId: "ok1",
    });
    const resolved = await resolveRecentCopyEvents(records, {
      locale: "ja",
      excludeId: "ok1",
      fetchImpl,
    });

    // Assert — the notice's event is gone, and the fourth row fills the list
    assert.deepEqual(
      listed.map((event) => event.id),
      ["ok2", "ok3", "ok4"],
    );
    assert.deepEqual(
      resolved.map((event) => event.id),
      ["ok2", "ok3", "ok4"],
    );
  });

  it("offers the three newest events above the form, with the day they were created", () => {
    // Arrange
    const edit = {
      title: "漫才Lovers#3",
      organizerTimezone: "Asia/Tokyo",
      dateMode: "range" as const,
      rangeStart: "2099-06-01",
      rangeEnd: "2099-06-03",
      specificDays: [] as string[],
      specificDatetimes: [] as string[],
      fixedBlocks: [] as { date: string; startMinutes: number; endMinutes: number }[],
      timeStartMinutes: 18 * 60,
      timeEndMinutes: 21 * 60,
      slotDurationMinutes: 60,
      answerCount: 0,
      answerMarks: [] as string[][],
      confirmedSlot: null,
      slotKeys: [] as string[],
      allowMaybe: true,
      hasMaybeAnswer: false,
      eventId: "evtPublic1",
      organizerKey: "organizer-secret-key",
      current: {
        organizerTimezone: "Asia/Tokyo",
        dateMode: "range" as const,
        rangeStart: "2099-06-01",
        rangeEnd: "2099-06-03",
        timeStart: 18,
        timeEnd: 21,
        timeStartMinutes: 18 * 60,
        timeEndMinutes: 21 * 60,
        slotDurationMinutes: 60,
      },
    };

    // Act
    const html = render(
      "ja",
      <CreateEventForm search="" recentEvents={savedEvents} recentTimeZone="Asia/Tokyo" />,
    );
    const editing = render(
      "ja",
      <CreateEventForm edit={edit} recentEvents={savedEvents} recentTimeZone="Asia/Tokyo" />,
    );
    const newest = savedEvents[0];
    assert.ok(newest);
    const english = render(
      "en",
      <CreateRecentCopy search="" events={[newest]} timeZone="Asia/Tokyo" />,
    );
    const korean = render(
      "ko",
      <CreateRecentCopy search="" events={[newest]} timeZone="Asia/Tokyo" />,
    );
    const recentAt = html.indexOf("data-create-recent-copy");
    const guideAt = html.indexOf("作成の流れ");
    const formAt = html.indexOf('id="create-event-form"');
    const block = html.slice(recentAt, guideAt);

    // Assert — three titles and days sit above the guide and the form, without a fourth or a secret
    assert.ok(recentAt >= 0 && recentAt < guideAt && guideAt < formAt);
    assert.match(block, /前に作った予定から作る/);
    assert.match(block, /\[test\] 新しい定例/);
    assert.match(block, /11月26日 \(木\)/);
    assert.match(block, /href="\/create\?from=evtNew"/);
    assert.match(block, /\[test\] 中間/);
    assert.match(block, /11月25日 \(水\)/);
    assert.match(block, /href="\/create\?from=evtMid"/);
    assert.match(block, /\[test\] 古い/);
    assert.match(block, /11月24日 \(火\)/);
    assert.match(block, /data-cta-placement="create_recent_copy"/);
    assert.equal(block.includes("[test] 出さない"), false);
    assert.equal(block.includes("utm_"), false);
    assert.equal(block.includes("organizer"), false);
    assert.equal(block.includes("key="), false);
    assert.equal(editing.includes("前に作った予定から作る"), false);
    assert.equal(editing.includes("data-create-recent-copy"), false);
    assert.match(english, /Create from a previous event/);
    assert.match(english, /Nov 26 \(Thu\)/);
    assert.match(english, /href="\/en\/create\?from=evtNew"/);
    assert.match(korean, /전에 만든 일정으로 만들기/);
    assert.match(korean, /11월 26일 \(목\)/);
    assert.match(korean, /href="\/ko\/create\?from=evtNew"/);
    assert.equal(getMessages("ja").growth.recentCopy, "前に作った予定から作る");
    assert.equal(getMessages("en").growth.recentCopy, "Create from a previous event");
    assert.equal(getMessages("ko").growth.recentCopy, "전에 만든 일정으로 만들기");
    assert.equal(recentCopyHref("ja", "evtNew"), "/create?from=evtNew");
    assert.equal(recentCopyHref("en", "evtNew"), "/en/create?from=evtNew");
    assert.equal(recentCopyHref("ko", "evtNew"), "/ko/create?from=evtNew");
    assert.equal(recentCopyHref("ja", "../secret"), null);
  });
});

describe("browser history and device zone", () => {
  it("reads an empty history when there is no window", () => {
    // Arrange
    const previous = (globalThis as { window?: unknown }).window;
    const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, "window");
    delete (globalThis as { window?: unknown }).window;

    try {
      // Act / Assert
      assert.deepEqual(readCreatedEvents(), []);
    } finally {
      if (hadWindow) {
        Object.defineProperty(globalThis, "window", { configurable: true, value: previous });
      }
    }
  });

  it("reads and writes window.localStorage when storage is omitted", () => {
    // Arrange
    const store = new Map<string, string>();
    const localStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    };
    vi.useFakeTimers();
    vi.setSystemTime(new Date(TOKYO));
    const previous = (globalThis as { window?: unknown }).window;
    const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, "window");
    Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage } });

    try {
      // Act
      const written = rememberCreatedEvent({ id: "evtBrowser1", title: "ブラウザ" });
      const read = readCreatedEvents();

      // Assert
      assert.deepEqual(written, [
        { id: "evtBrowser1", title: "ブラウザ", createdAt: "2026-11-26T03:00:00.000Z" },
      ]);
      assert.deepEqual(read, written);
      assert.equal(store.get(CREATED_EVENTS_STORAGE_KEY)?.includes("evtBrowser1"), true);
    } finally {
      vi.useRealTimers();
      if (hadWindow) {
        Object.defineProperty(globalThis, "window", { configurable: true, value: previous });
      } else {
        delete (globalThis as { window?: unknown }).window;
      }
    }
  });

  it("treats a throwing localStorage as empty history", () => {
    // Arrange
    const previous = (globalThis as { window?: unknown }).window;
    const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, "window");
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        get localStorage() {
          throw new Error("blocked");
        },
      },
    });

    try {
      // Act / Assert
      assert.deepEqual(readCreatedEvents(), []);
      assert.deepEqual(rememberCreatedEvent({ id: "evtBlocked1", title: "止まる" }), []);
    } finally {
      if (hadWindow) {
        Object.defineProperty(globalThis, "window", { configurable: true, value: previous });
      } else {
        delete (globalThis as { window?: unknown }).window;
      }
    }
  });

  it("keeps the newer stamp and skips junk rows", () => {
    // Arrange
    const raw = JSON.stringify([
      { id: "evtDup1", title: "新しい", createdAt: "2026-11-26T03:00:00.000Z" },
      null,
      { id: "evtDup1", title: "古い", createdAt: "2026-11-24T00:00:00.000Z" },
      { id: "bad id", title: "だめ", createdAt: "2026-11-26T03:00:00.000Z" },
      { id: "evtBlank1", title: "   ", createdAt: "2026-11-26T03:00:00.000Z" },
      { id: "evtNum1", title: 1, createdAt: "2026-11-26T03:00:00.000Z" },
      { id: "evtBadTime", title: "時刻", createdAt: "not-a-date" },
      { id: "evtLong1", title: "長い", createdAt: "x".repeat(41) },
      ["evtArr"],
    ]);

    // Act
    const rows = parseCreatedEvents(raw);

    // Assert
    assert.deepEqual(rows, [
      { id: "evtDup1", title: "新しい", createdAt: "2026-11-26T03:00:00.000Z" },
    ]);
  });

  it("uses a Date, now, and a throwing read", () => {
    // Arrange
    vi.useFakeTimers();
    vi.setSystemTime(new Date(TOKYO));
    const storage = memoryStorage();
    const throwing = {
      getItem() {
        throw new Error("denied");
      },
      setItem() {},
    };

    try {
      // Act
      const dated = rememberCreatedEvent(
        { id: "evtDate1", title: "日付", createdAt: new Date("2026-11-25T00:00:00.000Z") },
        storage,
      );
      const now = rememberCreatedEvent({ id: "evtNow1", title: "今" }, storage);
      const text = rememberCreatedEvent(
        { id: "evtStr1", title: "文字", createdAt: "2026-11-24T00:00:00.000Z" },
        storage,
      );
      const recovered = rememberCreatedEvent(
        { id: "evtThrow1", title: "落ちる", createdAt: "2026-11-26T03:00:00.000Z" },
        throwing,
      );

      // Assert
      assert.equal(dated[0]?.createdAt, "2026-11-25T00:00:00.000Z");
      assert.equal(now.find((item) => item.id === "evtNow1")?.createdAt, "2026-11-26T03:00:00.000Z");
      assert.equal(text.find((item) => item.id === "evtStr1")?.createdAt, "2026-11-24T00:00:00.000Z");
      assert.deepEqual(recovered, [
        { id: "evtThrow1", title: "落ちる", createdAt: "2026-11-26T03:00:00.000Z" },
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("aborts a batch when the default fetch throws AbortError", async () => {
    // Arrange
    const previous = globalThis.fetch;
    globalThis.fetch = async () => {
      throw Object.assign(new Error("aborted"), { name: "AbortError" });
    };

    try {
      // Act
      const result = await resolveRecentCopyEvents([row("evtAbort1", "中止", TOKYO)], { locale: "ja" });

      // Assert
      assert.deepEqual(result, []);
    } finally {
      globalThis.fetch = previous;
    }
  });

  it("skips a non-public id without calling fetch", async () => {
    // Arrange
    let called = false;
    const fetchImpl: typeof fetch = async () => {
      called = true;
      return new Response("{}", { status: 200 });
    };

    // Act
    const result = await resolveRecentCopyEvents([row("bad id", "だめ", TOKYO)], {
      locale: "ja",
      fetchImpl,
    });

    // Assert
    assert.equal(called, false);
    assert.deepEqual(result, []);
  });

  it("labels the day in the device zone when the timezone is omitted or blank", () => {
    // Arrange
    const Original = Intl.DateTimeFormat;
    assert.equal(formatCreatedEventDate(TOKYO, "ja"), "11月26日 (木)");
    assert.equal(formatCreatedEventDate(TOKYO, "en", "  "), "Nov 26 (Thu)");

    let thrown = false;
    function ThrowOnce(
      this: Intl.DateTimeFormat,
      locales?: Intl.LocalesArgument,
      options?: Intl.DateTimeFormatOptions,
    ) {
      if (!thrown && options === undefined) {
        thrown = true;
        throw new Error("no zone");
      }
      return new Original(locales, options);
    }
    ThrowOnce.prototype = Original.prototype;
    ThrowOnce.supportedLocalesOf = Original.supportedLocalesOf.bind(Original);

    function BlankZone(
      this: Intl.DateTimeFormat,
      locales?: Intl.LocalesArgument,
      options?: Intl.DateTimeFormatOptions,
    ) {
      const real = new Original(locales, options);
      if (options?.timeZone) return real;
      const resolved = real.resolvedOptions.bind(real);
      real.resolvedOptions = () => ({ ...resolved(), timeZone: "" });
      return real;
    }
    BlankZone.prototype = Original.prototype;
    BlankZone.supportedLocalesOf = Original.supportedLocalesOf.bind(Original);

    // Act / Assert — a thrown zone and a blank zone both fall back to UTC
    Intl.DateTimeFormat = ThrowOnce as typeof Intl.DateTimeFormat;
    try {
      assert.equal(formatCreatedEventDate(TOKYO, "ja"), "11月26日 (木)");
    } finally {
      Intl.DateTimeFormat = Original;
    }
    Intl.DateTimeFormat = BlankZone as typeof Intl.DateTimeFormat;
    try {
      assert.equal(formatCreatedEventDate(TOKYO, "ja"), "11月26日 (木)");
    } finally {
      Intl.DateTimeFormat = Original;
    }
  });
});
