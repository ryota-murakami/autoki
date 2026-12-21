import assert from "node:assert/strict";
import { describe, it, vi } from "vitest";
import {
  CREATE_DRAFT_MAX_AGE_MS,
  CREATE_DRAFT_STORAGE_KEY,
  clearCreateDraft,
  createDraftIsMeaningful,
  hasExplicitCreatePrefill,
  parseCreateDraft,
  readCreateDraft,
  writeCreateDraft,
  type CreateDraftFields,
  type CreateDraftStorage,
} from "@/lib/create-draft";
import { parseCreatePrefill } from "@/lib/create-prefill";

const NOW = new Date("2026-12-21T03:00:00.000Z");

function blank(overrides: Partial<CreateDraftFields> = {}): CreateDraftFields {
  return {
    title: "",
    intent: "schedule",
    dateMode: "range",
    rangeStart: "2026-12-21",
    rangeEnd: "2026-12-27",
    excludedDays: [],
    specificDays: [],
    specificDatetimes: [],
    newDate: "2026-12-21",
    newTimeMinutes: 10 * 60,
    timeStartMinutes: 9 * 60,
    timeEndMinutes: 10 * 60,
    slotDurationMinutes: 60,
    timezone: "Asia/Tokyo",
    timezoneForcedOpen: false,
    allowMaybe: true,
    fixedBlocks: [{ date: "2026-12-21", startMinutes: 9 * 60, endMinutes: 11 * 60 }],
    ...overrides,
  };
}

function memoryStorage(initial?: string | null): CreateDraftStorage & { snapshot(): string | null } {
  let value = initial ?? null;
  return {
    getItem: (key) => (key === CREATE_DRAFT_STORAGE_KEY ? value : null),
    setItem: (key, next) => {
      if (key === CREATE_DRAFT_STORAGE_KEY) value = next;
    },
    removeItem: (key) => {
      if (key === CREATE_DRAFT_STORAGE_KEY) value = null;
    },
    snapshot: () => value,
  };
}

function stored(fields: CreateDraftFields, savedAt = NOW.toISOString()): string {
  return JSON.stringify({ v: 1, savedAt, ...fields, organizerKey: "secret-should-drop" });
}

describe("create draft storage", () => {
  it("treats template, from, title, and timezone queries as explicit prefill", () => {
    // Arrange / Act / Assert
    assert.equal(hasExplicitCreatePrefill(parseCreatePrefill("")), false);
    assert.equal(hasExplicitCreatePrefill(parseCreatePrefill("internal=1")), false);
    assert.equal(hasExplicitCreatePrefill(parseCreatePrefill("template=bonenkai")), true);
    assert.equal(hasExplicitCreatePrefill(parseCreatePrefill("from=e2eFixEvt01")), true);
    assert.equal(hasExplicitCreatePrefill(parseCreatePrefill("title=Tokyo")), true);
    assert.equal(hasExplicitCreatePrefill(parseCreatePrefill("tz=Asia/Tokyo")), true);
    assert.equal(hasExplicitCreatePrefill(parseCreatePrefill("with=America/New_York")), true);
  });

  it("saves a titled draft and leaves the organizer key out", () => {
    // Arrange
    const storage = memoryStorage();
    const fields = blank({ title: "入力途中の定例" });

    // Act
    const written = writeCreateDraft(fields, blank(), NOW, storage);
    const read = readCreateDraft(NOW, storage);

    // Assert
    assert.equal(written?.title, "入力途中の定例");
    assert.deepEqual(read, written);
    assert.equal(storage.snapshot()?.includes("secret-should-drop"), false);
    assert.equal(storage.snapshot()?.includes("organizerKey"), false);
  });

  it("does not keep a draft that still matches the blank form", () => {
    // Arrange
    const storage = memoryStorage(stored(blank({ title: "古い下書き" })));

    // Act
    const written = writeCreateDraft(blank(), blank(), NOW, storage);

    // Assert
    assert.equal(written, null);
    assert.equal(storage.snapshot(), null);
    assert.equal(createDraftIsMeaningful(blank(), blank()), false);
    assert.equal(createDraftIsMeaningful(blank({ title: "あり" }), blank()), true);
  });

  it("restores a draft saved within seven days", () => {
    // Arrange
    const fields = blank({
      title: "昨日の入力",
      dateMode: "specific",
      specificDays: ["2026-12-22"],
      allowMaybe: false,
    });
    const storage = memoryStorage(stored(fields, "2026-12-20T03:00:00.000Z"));

    // Act
    const read = readCreateDraft(NOW, storage);

    // Assert
    assert.equal(read?.title, "昨日の入力");
    assert.equal(read?.dateMode, "specific");
    assert.deepEqual(read?.specificDays, ["2026-12-22"]);
    assert.equal(read?.allowMaybe, false);
  });

  it("drops a draft older than seven days", () => {
    // Arrange
    const savedAt = new Date(NOW.getTime() - CREATE_DRAFT_MAX_AGE_MS - 1).toISOString();
    const storage = memoryStorage(stored(blank({ title: "期限切れ" }), savedAt));

    // Act
    const read = readCreateDraft(NOW, storage);

    // Assert
    assert.equal(read, null);
    assert.equal(storage.snapshot(), null);
    assert.equal(parseCreateDraft(stored(blank({ title: "期限切れ" }), savedAt), NOW), null);
  });

  it("ignores broken JSON and values that are not a draft", () => {
    // Arrange / Act / Assert
    assert.equal(parseCreateDraft(null, NOW), null);
    assert.equal(parseCreateDraft("{", NOW), null);
    assert.equal(parseCreateDraft("[]", NOW), null);
    assert.equal(parseCreateDraft(JSON.stringify({ v: 2, savedAt: NOW.toISOString() }), NOW), null);
    assert.equal(parseCreateDraft("x".repeat(20_001), NOW), null);
    const storage = memoryStorage("{not json");
    assert.equal(readCreateDraft(NOW, storage), null);
    assert.equal(storage.snapshot(), null);
  });

  it("rejects a stored object whose fields the form cannot show", () => {
    // Arrange
    const base = { v: 1, savedAt: NOW.toISOString(), ...blank({ title: "ok" }) };

    // Act / Assert
    assert.equal(parseCreateDraft(JSON.stringify({ ...base, title: 1 }), NOW), null);
    assert.equal(parseCreateDraft(JSON.stringify({ ...base, intent: "other" }), NOW), null);
    assert.equal(parseCreateDraft(JSON.stringify({ ...base, dateMode: "week" }), NOW), null);
    assert.equal(parseCreateDraft(JSON.stringify({ ...base, rangeStart: "2026-02-31" }), NOW), null);
    assert.equal(parseCreateDraft(JSON.stringify({ ...base, excludedDays: ["nope"] }), NOW), null);
    assert.equal(parseCreateDraft(JSON.stringify({ ...base, specificDays: "2026-12-22" }), NOW), null);
    assert.equal(
      parseCreateDraft(JSON.stringify({ ...base, specificDatetimes: ["2026-12-22T10:15"] }), NOW),
      null,
    );
    assert.equal(parseCreateDraft(JSON.stringify({ ...base, newDate: "bad" }), NOW), null);
    assert.equal(parseCreateDraft(JSON.stringify({ ...base, newTimeMinutes: 10 }), NOW), null);
    assert.equal(parseCreateDraft(JSON.stringify({ ...base, timeStartMinutes: 9 * 60 + 15 }), NOW), null);
    assert.equal(parseCreateDraft(JSON.stringify({ ...base, timeEndMinutes: 25 * 60 }), NOW), null);
    assert.equal(parseCreateDraft(JSON.stringify({ ...base, slotDurationMinutes: 45 }), NOW), null);
    assert.equal(parseCreateDraft(JSON.stringify({ ...base, timezone: "Not/AZone" }), NOW), null);
    assert.equal(parseCreateDraft(JSON.stringify({ ...base, timezoneForcedOpen: "yes" }), NOW), null);
    assert.equal(parseCreateDraft(JSON.stringify({ ...base, allowMaybe: 1 }), NOW), null);
    assert.equal(parseCreateDraft(JSON.stringify({ ...base, fixedBlocks: [] }), NOW), null);
    assert.equal(parseCreateDraft(JSON.stringify({ ...base, savedAt: "nope" }), NOW), null);
    assert.equal(parseCreateDraft(JSON.stringify({ ...base, savedAt: 1 }), NOW), null);
    assert.equal(parseCreateDraft(JSON.stringify({ ...base, savedAt: `${NOW.toISOString()}${"x".repeat(20)}` }), NOW), null);
    assert.equal(parseCreateDraft(JSON.stringify({ ...base, specificDatetimes: "2026-12-22T10:00" }), NOW), null);
    assert.equal(
      parseCreateDraft(
        JSON.stringify({
          ...base,
          fixedBlocks: [{ date: "2026-12-21", startMinutes: 600, endMinutes: 540 }],
        }),
        NOW,
      ),
      null,
    );
    assert.equal(parseCreateDraft(JSON.stringify({ ...base, newTimeMinutes: "600" }), NOW), null);
    assert.equal(parseCreateDraft(JSON.stringify({ ...base, newTimeMinutes: 600.5 }), NOW), null);
    assert.equal(parseCreateDraft(JSON.stringify({ ...base, timeStartMinutes: -30 }), NOW), null);
    assert.equal(parseCreateDraft(JSON.stringify({ ...base, timeStartMinutes: 24 * 60 }), NOW), null);
    assert.equal(
      parseCreateDraft(JSON.stringify({ ...base, specificDays: ["2026-12-22", "2026-12-22"] }), NOW)?.specificDays.join(),
      "2026-12-22",
    );
  });

  it("clears the draft after a successful create", () => {
    // Arrange
    const storage = memoryStorage(stored(blank({ title: "作成前" })));

    // Act
    clearCreateDraft(storage);

    // Assert
    assert.equal(storage.snapshot(), null);
    assert.equal(readCreateDraft(NOW, storage), null);
  });

  it("keeps a draft whose clock is slightly ahead and accepts nullable days", () => {
    // Arrange
    const fields = blank({
      title: "先の時計",
      rangeStart: null,
      rangeEnd: null,
      newDate: null,
      intent: "fixed",
      dateMode: "fixed",
      timeEndMinutes: 24 * 60,
    });
    const savedAt = new Date(NOW.getTime() + 60_000).toISOString();

    // Act
    const parsed = parseCreateDraft(stored(fields, savedAt), NOW);

    // Assert
    assert.equal(parsed?.title, "先の時計");
    assert.equal(parsed?.rangeStart, null);
    assert.equal(parsed?.intent, "fixed");
    assert.equal(parsed?.timeEndMinutes, 24 * 60);
  });

  it("returns null when there is no browser storage", () => {
    // Arrange
    const previous = (globalThis as { window?: unknown }).window;
    const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, "window");
    delete (globalThis as { window?: unknown }).window;

    try {
      // Act / Assert
      assert.equal(readCreateDraft(NOW), null);
      assert.equal(writeCreateDraft(blank({ title: "なし" }), blank(), NOW), null);
      clearCreateDraft();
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
      removeItem: (key: string) => {
        store.delete(key);
      },
    };
    const previous = (globalThis as { window?: unknown }).window;
    const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, "window");
    Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage } });

    try {
      // Act
      const written = writeCreateDraft(blank({ title: "ブラウザ" }), blank(), NOW);
      const read = readCreateDraft(NOW);
      clearCreateDraft();

      // Assert
      assert.equal(written?.title, "ブラウザ");
      assert.equal(read?.title, "ブラウザ");
      assert.equal(store.has(CREATE_DRAFT_STORAGE_KEY), false);
    } finally {
      if (hadWindow) {
        Object.defineProperty(globalThis, "window", { configurable: true, value: previous });
      } else {
        delete (globalThis as { window?: unknown }).window;
      }
    }
  });

  it("treats throwing localStorage as an empty draft", () => {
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
      assert.equal(readCreateDraft(NOW), null);
      assert.equal(writeCreateDraft(blank({ title: "止まる" }), blank(), NOW), null);
      clearCreateDraft();
    } finally {
      if (hadWindow) {
        Object.defineProperty(globalThis, "window", { configurable: true, value: previous });
      } else {
        delete (globalThis as { window?: unknown }).window;
      }
    }
  });

  it("returns null when getItem, setItem, or removeItem throws", () => {
    // Arrange
    const throwing: CreateDraftStorage = {
      getItem: () => {
        throw new Error("get");
      },
      setItem: () => {
        throw new Error("set");
      },
      removeItem: () => {
        throw new Error("remove");
      },
    };

    // Act / Assert
    assert.equal(readCreateDraft(NOW, throwing), null);
    assert.equal(writeCreateDraft(blank({ title: "失敗" }), blank(), NOW, throwing), null);
    clearCreateDraft(throwing);
    assert.equal(readCreateDraft(NOW, null), null);
    assert.equal(writeCreateDraft(blank({ title: "なし" }), blank(), NOW, null), null);
    clearCreateDraft(null);
  });

  it("does not write a draft whose fields fail validation", () => {
    // Arrange
    const storage = memoryStorage();
    const invalid = blank({ title: "不正", timezone: "Not/AZone" });
    assert.equal(writeCreateDraft(null as unknown as CreateDraftFields, blank(), NOW, storage), null);

    // Act
    const written = writeCreateDraft(invalid, blank(), NOW, storage);

    // Assert
    assert.equal(written, null);
    assert.equal(storage.snapshot(), null);
  });

  it("cleans a title and keeps a seven-day-old draft", () => {
    // Arrange
    const savedAt = new Date(NOW.getTime() - CREATE_DRAFT_MAX_AGE_MS).toISOString();
    const storage = memoryStorage();

    // Act
    const written = writeCreateDraft(blank({ title: "  改行\nあり  " }), blank(), NOW, storage);
    const edge = parseCreateDraft(stored(blank({ title: "ちょうど7日" }), savedAt), NOW);

    // Assert
    assert.equal(written?.title, "改行 あり");
    assert.equal(edge?.title, "ちょうど7日");
  });

  it("uses the current clock when now is omitted", () => {
    // Arrange
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const storage = memoryStorage();

    try {
      // Act
      writeCreateDraft(blank({ title: "いま" }), blank(), undefined, storage);
      const read = readCreateDraft(undefined, storage);

      // Assert
      assert.equal(read?.title, "いま");
    } finally {
      vi.useRealTimers();
    }
  });
});
