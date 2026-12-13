import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { CreateEventForm } from "@/app/[locale]/create/page";
import { RecreateConfirmDialog, RecreateHint } from "@/components/recreate-hint";
import { CREATED_EVENTS_STORAGE_KEY, type CreatedEventRecord } from "@/lib/created-events";
import { getMessages, type Locale } from "@/lib/i18n/messages";
import { I18nProvider } from "@/lib/i18n/provider";
import {
  ORGANIZER_KEYS_STORAGE_KEY,
  RECREATE_HINT_DISMISS_KEY,
  RECREATE_WINDOW_MS,
  dismissRecreateHint,
  isWithinRecreateWindow,
  newestRecreateEvent,
  normalizeEventTitle,
  readDismissedRecreateId,
  readOrganizerKey,
  readOrganizerKeys,
  recreateEditHref,
  recreateHintEvent,
  recreateMatchByTitle,
  rememberOrganizerKey,
  type RecreateStorage,
} from "@/lib/recreate-hint";

const NOW = new Date("2026-12-12T11:00:00.000Z");
const INSIDE = "2026-12-12T10:30:00.000Z";
const NEWER = "2026-12-12T10:50:00.000Z";
const EDGE = "2026-12-12T10:00:00.000Z";
const OLD = "2026-12-12T09:59:59.999Z";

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

function memoryStorage(initial?: Record<string, string>): RecreateStorage & {
  snapshot(): Record<string, string>;
} {
  const values = { ...initial };
  return {
    getItem: (key) => values[key] ?? null,
    setItem: (key, next) => {
      values[key] = next;
    },
    snapshot: () => ({ ...values }),
  };
}

function row(id: string, title: string, createdAt: string): CreatedEventRecord {
  return { id, title, createdAt };
}

describe("recreate window", () => {
  it("keeps an event from the last hour, including the 60 minute mark", () => {
    // Arrange / Act / Assert
    assert.equal(RECREATE_WINDOW_MS, 60 * 60 * 1000);
    assert.equal(isWithinRecreateWindow(EDGE, NOW), true);
    assert.equal(isWithinRecreateWindow(INSIDE, NOW), true);
    assert.equal(isWithinRecreateWindow(NOW.toISOString(), NOW), true);
    assert.equal(isWithinRecreateWindow(OLD, NOW), false);
    assert.equal(isWithinRecreateWindow("2026-12-12T11:00:00.001Z", NOW), false);
    assert.equal(isWithinRecreateWindow("not-a-time", NOW), false);
  });

  it("shows only the newest event from the last hour", () => {
    // Arrange
    const records = [
      row("evtOld1", "古い", OLD),
      row("evtMid1", "途中", INSIDE),
      row("evtNew1", "予備審査", NEWER),
      row("evtBad1", "壊れた", "not-a-time"),
    ];
    const tied = [
      row("evtFirst", "先", INSIDE),
      row("evtSame1", "同じ時刻", INSIDE),
    ];

    // Act / Assert
    assert.equal(newestRecreateEvent([], NOW), null);
    assert.equal(newestRecreateEvent(records, NOW)?.id, "evtNew1");
    assert.equal(newestRecreateEvent(tied, NOW)?.id, "evtFirst");
    assert.equal(recreateHintEvent(records, NOW, null)?.title, "予備審査");
    assert.equal(recreateHintEvent(records, NOW, "evtNew1"), null);
    assert.equal(recreateHintEvent(records, NOW, "evtMid1")?.id, "evtNew1");
    assert.equal(recreateHintEvent([row("evtOld1", "古い", OLD)], NOW, null), null);
  });

  it("matches the same title after trimming and keeps the newer one", () => {
    // Arrange
    const records = [
      row("evtOld1", "予備審査", INSIDE),
      row("evtNew1", "予備審査", NEWER),
      row("evtOther", "別件", NEWER),
      row("evtAged1", "予備審査", OLD),
    ];

    // Act / Assert
    assert.equal(normalizeEventTitle("  予備審査\n"), "予備審査");
    assert.equal(normalizeEventTitle(`a\u0001b`), "ab");
    assert.equal(normalizeEventTitle("あ".repeat(250)).length, 200);
    assert.equal(recreateMatchByTitle(records, "   ", NOW), null);
    assert.equal(recreateMatchByTitle(records, "別の名前", NOW), null);
    assert.equal(recreateMatchByTitle(records, "  予備審査\n", NOW)?.id, "evtNew1");
    assert.equal(recreateMatchByTitle(records, "別件", NOW)?.id, "evtOther");
    assert.equal(
      recreateMatchByTitle(
        [row("evtFirst", "予備審査", INSIDE), row("evtSame1", "予備審査", INSIDE)],
        "予備審査",
        NOW,
      )?.id,
      "evtFirst",
    );
    assert.equal(
      recreateMatchByTitle([row("evtAged1", "予備審査", OLD)], "予備審査", NOW),
      null,
    );
  });
});

describe("organizer key storage", () => {
  it("stores the secret apart from the public history and drops junk", () => {
    // Arrange
    const storage = memoryStorage({
      [ORGANIZER_KEYS_STORAGE_KEY]: JSON.stringify([
        { id: "evtKeep1", key: "old-secret" },
        { id: "evtKeep1", key: "older-secret" },
        { id: "evtOther", key: "other-secret" },
        null,
        1,
        ["evtArr"],
        { id: 1, key: "nope" },
        { id: "bad id", key: "nope" },
        { id: "evtNum1", key: 1 },
        { id: "evtEmpty", key: "" },
        { id: "evtLong1", key: "a".repeat(257) },
        { id: "evtSpace", key: "a b" },
        { id: "evtCtrl1", key: "a\u0001b" },
      ]),
      [CREATED_EVENTS_STORAGE_KEY]: "[public]",
    });

    // Act
    rememberOrganizerKey("evtKeep1", "new-secret", storage);
    rememberOrganizerKey("bad id", "secret", storage);
    rememberOrganizerKey("evtBadKey", "", storage);
    rememberOrganizerKey("evtBadKey", "a".repeat(257), storage);

    // Assert — the public history blob is untouched, and the first duplicate wins until updated
    const saved = readOrganizerKeys(storage);
    assert.equal(saved.evtKeep1, "new-secret");
    assert.equal(saved.evtOther, "other-secret");
    assert.equal(readOrganizerKey("evtKeep1", storage), "new-secret");
    assert.equal(readOrganizerKey("evtMissing", storage), null);
    assert.equal(storage.snapshot()[CREATED_EVENTS_STORAGE_KEY], "[public]");
    assert.equal(storage.snapshot()[ORGANIZER_KEYS_STORAGE_KEY]?.includes("older-secret"), false);
    assert.equal(storage.snapshot()[ORGANIZER_KEYS_STORAGE_KEY]?.includes("a b"), false);
  });

  it("ignores a broken, huge, or non-array blob and caps the map at ten", () => {
    // Arrange
    const broken = memoryStorage({ [ORGANIZER_KEYS_STORAGE_KEY]: "{" });
    const objectBlob = memoryStorage({ [ORGANIZER_KEYS_STORAGE_KEY]: "{}" });
    const empty = memoryStorage({ [ORGANIZER_KEYS_STORAGE_KEY]: "" });
    const huge = memoryStorage({
      [ORGANIZER_KEYS_STORAGE_KEY]: "x".repeat(20_001),
    });
    const capped = memoryStorage();

    // Act
    for (let index = 0; index < 11; index += 1) {
      rememberOrganizerKey(`evt${index}`, `secret-${index}`, capped);
    }

    // Assert
    assert.deepEqual(readOrganizerKeys(broken), {});
    assert.deepEqual(readOrganizerKeys(objectBlob), {});
    assert.deepEqual(readOrganizerKeys(empty), {});
    assert.deepEqual(readOrganizerKeys(huge), {});
    assert.equal(readOrganizerKey("evt0", capped), null);
    assert.equal(readOrganizerKey("evt10", capped), "secret-10");
    assert.equal(Object.keys(readOrganizerKeys(capped)).length, 10);
  });

  it("keeps going when storage throws or is missing", () => {
    // Arrange
    const written: [string, string][] = [];
    const throwingRead = {
      getItem() {
        throw new Error("denied");
      },
      setItem(key: string, value: string) {
        written.push([key, value]);
      },
    };
    const throwingWrite = {
      getItem: () => null,
      setItem() {
        throw new Error("full");
      },
    };

    // Act / Assert
    assert.deepEqual(readOrganizerKeys(null), {});
    assert.equal(readOrganizerKey("evt1", null), null);
    rememberOrganizerKey("evt1", "secret", null);
    assert.deepEqual(readOrganizerKeys(throwingRead), {});
    rememberOrganizerKey("evtThrow1", "secret", throwingRead);
    assert.equal(written[0]?.[0], ORGANIZER_KEYS_STORAGE_KEY);
    assert.equal(written[0]?.[1].includes("evtThrow1"), true);
    rememberOrganizerKey("evtFull1", "secret", throwingWrite);
    assert.equal(readOrganizerKey("evtFull1", throwingWrite), null);
    assert.equal(readDismissedRecreateId(null), null);
    dismissRecreateHint("evt1", null);
    dismissRecreateHint("../no", throwingWrite);
    dismissRecreateHint("evt1", throwingWrite);
    assert.equal(readDismissedRecreateId(throwingRead), null);
  });

  it("remembers which notice was closed, and ignores an unsafe id", () => {
    // Arrange
    const storage = memoryStorage();
    const unsafe = memoryStorage({ [RECREATE_HINT_DISMISS_KEY]: "../secret" });
    const blank = memoryStorage({ [RECREATE_HINT_DISMISS_KEY]: "" });

    // Act
    dismissRecreateHint("evtDismiss1", storage);
    dismissRecreateHint("bad id", storage);

    // Assert
    assert.equal(readDismissedRecreateId(storage), "evtDismiss1");
    assert.equal(readDismissedRecreateId(unsafe), null);
    assert.equal(readDismissedRecreateId(blank), null);
    assert.equal(storage.snapshot()[RECREATE_HINT_DISMISS_KEY], "evtDismiss1");
  });
});

describe("edit link", () => {
  it("adds the key on the locale edit path and omits an unsafe key", () => {
    // Arrange / Act / Assert
    assert.equal(recreateEditHref("ja", "evt1", "a+b"), "/e/evt1/edit?key=a%2Bb");
    assert.equal(recreateEditHref("en", "evt1", "secret"), "/en/e/evt1/edit?key=secret");
    assert.equal(recreateEditHref("ko", "evt1", "secret"), "/ko/e/evt1/edit?key=secret");
    assert.equal(recreateEditHref("ja", "evt1", null), "/e/evt1/edit");
    assert.equal(recreateEditHref("ja", "evt1", undefined), "/e/evt1/edit");
    assert.equal(recreateEditHref("ja", "evt1", "a b"), "/e/evt1/edit");
    assert.equal(recreateEditHref("ja", "bad id", "secret"), null);
  });
});

describe("browser storage", () => {
  it("reads an empty map when there is no window", () => {
    // Arrange
    const previous = (globalThis as { window?: unknown }).window;
    const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, "window");
    delete (globalThis as { window?: unknown }).window;

    try {
      // Act / Assert
      assert.deepEqual(readOrganizerKeys(), {});
      assert.equal(readDismissedRecreateId(), null);
      rememberOrganizerKey("evt1", "secret");
      dismissRecreateHint("evt1");
    } finally {
      if (hadWindow) {
        Object.defineProperty(globalThis, "window", { configurable: true, value: previous });
      }
    }
  });

  it("uses window.localStorage and window.sessionStorage when storage is omitted", () => {
    // Arrange
    const local = new Map<string, string>();
    const session = new Map<string, string>();
    const previous = (globalThis as { window?: unknown }).window;
    const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, "window");
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        localStorage: {
          getItem: (key: string) => local.get(key) ?? null,
          setItem: (key: string, value: string) => {
            local.set(key, value);
          },
        },
        sessionStorage: {
          getItem: (key: string) => session.get(key) ?? null,
          setItem: (key: string, value: string) => {
            session.set(key, value);
          },
        },
      },
    });

    try {
      // Act
      rememberOrganizerKey("evtBrowser1", "browser-secret");
      dismissRecreateHint("evtBrowser1");

      // Assert
      assert.equal(readOrganizerKey("evtBrowser1"), "browser-secret");
      assert.equal(readDismissedRecreateId(), "evtBrowser1");
      assert.equal(local.has(ORGANIZER_KEYS_STORAGE_KEY), true);
      assert.equal(session.get(RECREATE_HINT_DISMISS_KEY), "evtBrowser1");
      assert.equal(local.has(CREATED_EVENTS_STORAGE_KEY), false);
    } finally {
      if (hadWindow) {
        Object.defineProperty(globalThis, "window", { configurable: true, value: previous });
      } else {
        delete (globalThis as { window?: unknown }).window;
      }
    }
  });

  it("treats a throwing browser storage as empty", () => {
    // Arrange
    const previous = (globalThis as { window?: unknown }).window;
    const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, "window");
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        get localStorage() {
          throw new Error("blocked");
        },
        get sessionStorage() {
          throw new Error("blocked");
        },
      },
    });

    try {
      // Act / Assert
      assert.deepEqual(readOrganizerKeys(), {});
      rememberOrganizerKey("evtBlocked1", "secret");
      assert.equal(readDismissedRecreateId(), null);
      dismissRecreateHint("evtBlocked1");
    } finally {
      if (hadWindow) {
        Object.defineProperty(globalThis, "window", { configurable: true, value: previous });
      } else {
        delete (globalThis as { window?: unknown }).window;
      }
    }
  });
});

describe("recreate notice on the create form", () => {
  const now = new Date("2026-11-20T03:00:00.000Z");
  const fresh: CreatedEventRecord = {
    id: "evtFresh1",
    title: "予備審査",
    createdAt: "2026-11-20T02:30:00.000Z",
  };
  const older: CreatedEventRecord = {
    id: "evtOlder1",
    title: "古い方",
    createdAt: "2026-11-20T02:00:00.000Z",
  };

  it("shows nothing on a first visit and nothing for an event older than an hour", () => {
    // Arrange / Act
    const first = render("ja", <CreateEventForm search="" />);
    const empty = render("ja", <CreateEventForm search="" recentEvents={[]} />);
    const aged = render(
      "ja",
      <CreateEventForm
        search=""
        now={new Date("2026-12-13T00:00:00.000Z")}
        recentEvents={[row("evtOld1", "古い", "2026-12-12T22:00:00.000Z")]}
      />,
    );

    // Assert
    assert.equal(first.includes("data-recreate-hint"), false);
    assert.equal(empty.includes("data-recreate-hint"), false);
    assert.equal(aged.includes("data-recreate-hint"), false);
    assert.equal(aged.includes("作り直さなくても"), false);
  });

  it("puts the newest hour-old event above the form, with the edit key only on that link", () => {
    // Arrange / Act
    const html = render(
      "ja",
      <CreateEventForm
        search=""
        now={now}
        recentEvents={[older, fresh]}
        recentOrganizerKeys={{ evtFresh1: "organizer-secret" }}
        recentTimeZone="Asia/Tokyo"
      />,
    );
    const hintAt = html.indexOf("data-recreate-hint");
    const recentAt = html.indexOf("data-create-recent-copy");
    const formAt = html.indexOf('id="create-event-form"');
    const hint = html.slice(hintAt, recentAt);
    const recent = html.slice(recentAt);

    // Assert
    assert.ok(hintAt >= 0 && hintAt < recentAt && recentAt < formAt);
    assert.match(hint, /さっき作った『予備審査』は、作り直さなくても直せます/);
    assert.match(hint, /共有したURLはそのままです/);
    assert.match(hint, />直す</);
    assert.match(hint, />閉じる</);
    assert.match(hint, /href="\/e\/evtFresh1\/edit\?key=organizer-secret"/);
    assert.equal(hint.includes("古い方"), false);
    assert.equal(recent.includes("organizer-secret"), false);
    assert.equal(recent.includes('href="/create?from=evtFresh1"'), false);
    assert.match(recent, /href="\/create\?from=evtOlder1"/);
  });

  it("hides the notice after it was closed, and hides it while editing", () => {
    // Arrange
    const edit = {
      title: "予備審査",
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
      eventId: "evtFresh1",
      organizerKey: "organizer-secret",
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
    const closed = render(
      "ja",
      <RecreateHint records={[fresh]} now={now} dismissedId="evtFresh1" />,
    );
    const editing = render(
      "ja",
      <CreateEventForm edit={edit} now={now} recentEvents={[fresh]} />,
    );

    // Assert
    assert.equal(closed.includes("data-recreate-hint"), false);
    assert.equal(editing.includes("data-recreate-hint"), false);
    assert.match(editing, /設定を直す/);
  });

  it("still fills a template when a recent event is also on this device", () => {
    // Arrange / Act
    const filled = render(
      "ja",
      <CreateEventForm
        search="template=bonenkai"
        now={now}
        recentEvents={[fresh]}
        recentOrganizerKeys={{ evtFresh1: "organizer-secret" }}
      />,
    );
    const blank = render("ja", <CreateEventForm search="template=bonenkai" now={now} />);

    // Assert — the template title stays, and a first visit still has no notice
    assert.match(filled, /value="忘年会"/);
    assert.match(filled, /data-recreate-hint/);
    assert.equal(filled.includes("template_chip_create"), false);
    assert.match(blank, /value="忘年会"/);
    assert.equal(blank.includes("data-recreate-hint"), false);
  });

  it("uses the English and Korean sentences on the notice and the confirm", () => {
    // Arrange / Act
    const english = render(
      "en",
      <>
        <RecreateHint records={[fresh]} now={now} organizerKeys={{ evtFresh1: "secret" }} />
        <RecreateConfirmDialog title="予備審査" onEdit={() => undefined} onCreateNew={() => undefined} />
      </>,
    );
    const korean = render(
      "ko",
      <>
        <RecreateHint records={[fresh]} now={now} />
        <RecreateConfirmDialog title="予備審査" onEdit={() => undefined} onCreateNew={() => undefined} />
      </>,
    );
    const japanese = render(
      "ja",
      <RecreateConfirmDialog title="予備審査" onEdit={() => undefined} onCreateNew={() => undefined} />,
    );

    // Assert
    assert.match(english, /You made “予備審査” a moment ago/);
    assert.match(english, /href="\/en\/e\/evtFresh1\/edit\?key=secret"/);
    assert.match(english, />Fix it</);
    assert.match(english, />Close</);
    assert.match(english, /Fix the previous event/);
    assert.match(english, /Create a new one/);
    assert.match(korean, /방금 만든 『予備審査』은 다시 만들지 않아도 고칠 수 있어요/);
    assert.match(korean, /href="\/ko\/e\/evtFresh1\/edit"/);
    assert.match(korean, />고치기</);
    assert.match(korean, />닫기</);
    assert.match(korean, /이전 이벤트 고치기/);
    assert.match(korean, /새로 만들기/);
    assert.match(japanese, /data-recreate-confirm/);
    assert.match(japanese, /前のイベントを直す/);
    assert.match(japanese, /新しく作る/);
    assert.equal(japanese.includes("key="), false);
    assert.equal(
      getMessages("ja").growth.recreateHint,
      "さっき作った『{title}』は、作り直さなくても直せます。共有したURLはそのままです。",
    );
    assert.equal(
      getMessages("en").growth.recreateHintEdit,
      "Fix it",
    );
    assert.equal(getMessages("ko").growth.recreateConfirmNew, "새로 만들기");
  });
});
