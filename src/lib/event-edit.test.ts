import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { buildCandidatePreview } from "./candidate-preview";
import { slotIntervalUtc } from "./calendar";
import { isTitleOnlyEdit, readEventDraft } from "./event-draft";
import {
  buildEventEditView,
  editedSlotConfig,
  eventSettingsSignature,
  hiddenAnswerImpact,
  markedAnswerKeys,
  planEventEdit,
  slotsAddedByEdit,
} from "./event-edit";
import { planAddSlotKeys, slotKeysForDays } from "./slot-edits";
import { addedAtForSlots, generateSlotKeys, hydrateStoredAnswers, type EventSlotConfig } from "./slots";

const NOW = new Date("2026-10-28T00:00:00.000Z");

const rangeBody = {
  title: "火曜の打ち合わせ",
  organizerTimezone: "Asia/Tokyo",
  dateMode: "range" as const,
  rangeStart: "2026-11-02",
  rangeEnd: "2026-11-06",
  timeStartMinutes: 10 * 60,
  timeEndMinutes: 12 * 60,
  slotDurationMinutes: 30,
};

function rangeEvent(overrides: Partial<EventSlotConfig> = {}): EventSlotConfig {
  return {
    organizerTimezone: "Asia/Tokyo",
    dateMode: "range",
    rangeStart: "2026-11-02",
    rangeEnd: "2026-11-06",
    specificDays: null,
    specificDatetimes: null,
    timeStart: 10,
    timeEnd: 12,
    slotDurationMinutes: 30,
    timeStartMinutes: 10 * 60,
    timeEndMinutes: 12 * 60,
    addedSlots: null,
    removedSlots: null,
    ...overrides,
  };
}

describe("organizer edit", () => {
  it("keeps the same grid when only the maybe switch changes after answers exist", () => {
    // Arrange
    const current = rangeEvent();
    const read = readEventDraft({ ...rangeBody, allowMaybe: false }, NOW);
    assert.equal(read.ok, true);
    if (!read.ok) return;

    // Act
    const plan = planEventEdit({
      current,
      draft: read.draft,
      answerCount: 4,
      confirmedSlot: "2026-11-02T10:00",
    });

    // Assert — たぶん is not part of the candidate grid, so answers do not block it
    assert.equal(plan.ok, true);
    if (!plan.ok) return;
    assert.equal(plan.plan.structural, false);
    assert.equal(plan.plan.draft.allowMaybe, false);
    const kept = readEventDraft(rangeBody, NOW);
    assert.equal(kept.ok, true);
    if (!kept.ok) return;
    assert.equal(kept.draft.allowMaybe, true);
  });

  it("keeps the same grid when the title changes after answers exist", () => {
    // Arrange
    const current = rangeEvent();
    const read = readEventDraft({ ...rangeBody, title: "水曜に変更" }, NOW);
    assert.equal(read.ok, true);
    if (!read.ok) return;

    // Act
    const plan = planEventEdit({
      current,
      draft: read.draft,
      answerCount: 14,
      confirmedSlot: "2026-11-02T10:00",
    });

    // Assert
    assert.equal(plan.ok, true);
    if (!plan.ok) return;
    assert.equal(plan.plan.structural, false);
    assert.equal(plan.plan.title, "水曜に変更");
    assert.equal(plan.plan.confirmedCleared, false);
    assert.equal(plan.plan.confirmedSlot, "2026-11-02T10:00");
    assert.equal(plan.plan.slotKeys.includes("2026-11-02T10:00"), true);
  });

  it("keeps answered clocks when the date range grows after answers exist", () => {
    // Arrange
    const current = rangeEvent();
    const read = readEventDraft({ ...rangeBody, rangeEnd: "2026-11-13" }, NOW);
    assert.equal(read.ok, true);
    if (!read.ok) return;

    // Act
    const plan = planEventEdit({
      current,
      draft: read.draft,
      answerCount: 1,
      confirmedSlot: null,
    });
    const impact = hiddenAnswerImpact({
      marks: [["2026-11-02T10:00"]],
      currentKeys: generateSlotKeys(current),
      nextKeys: plan.ok ? plan.plan.slotKeys : [],
    });

    // Assert — the original morning stays, and the new Friday is added
    assert.equal(plan.ok, true);
    if (!plan.ok) return;
    assert.equal(plan.plan.structural, true);
    assert.equal(plan.plan.slotKeys.includes("2026-11-02T10:00"), true);
    assert.equal(plan.plan.slotKeys.includes("2026-11-13T10:00"), true);
    assert.deepEqual(impact, { people: 0, slots: 0 });
  });

  it("hides only the clocks that leave a shorter window and keeps the rest", () => {
    // Arrange
    const current = rangeEvent();
    const read = readEventDraft({ ...rangeBody, timeStartMinutes: 11 * 60 }, NOW);
    assert.equal(read.ok, true);
    if (!read.ok) return;

    // Act
    const plan = planEventEdit({
      current,
      draft: read.draft,
      answerCount: 2,
      confirmedSlot: "2026-11-02T10:00",
    });
    const impact = hiddenAnswerImpact({
      marks: [
        ["2026-11-02T10:00", "2026-11-02T11:00"],
        ["2026-11-02T10:30"],
      ],
      currentKeys: generateSlotKeys(current),
      nextKeys: plan.ok ? plan.plan.slotKeys : [],
    });

    // Assert — 10:00 and 10:30 leave; 11:00 stays, so the confirmation is cleared
    assert.equal(plan.ok, true);
    if (!plan.ok) return;
    assert.equal(plan.plan.slotKeys.includes("2026-11-02T10:00"), false);
    assert.equal(plan.plan.slotKeys.includes("2026-11-02T10:30"), false);
    assert.equal(plan.plan.slotKeys.includes("2026-11-02T11:00"), true);
    assert.equal(plan.plan.confirmedCleared, true);
    assert.equal(plan.plan.confirmedSlot, null);
    assert.deepEqual(impact, { people: 2, slots: 2 });
  });

  it("replaces the date range on the same event when nobody has answered", () => {
    // Arrange
    const current = rangeEvent();
    const read = readEventDraft(
      { ...rangeBody, rangeEnd: "2026-11-13", slotDurationMinutes: 60 },
      NOW,
    );
    assert.equal(read.ok, true);
    if (!read.ok) return;

    // Act
    const plan = planEventEdit({
      current,
      draft: read.draft,
      answerCount: 0,
      confirmedSlot: null,
    });

    // Assert
    assert.equal(plan.ok, true);
    if (!plan.ok) return;
    assert.equal(plan.plan.structural, true);
    assert.equal(plan.plan.draft.rangeEnd, "2026-11-13");
    assert.equal(plan.plan.draft.slotDurationMinutes, 60);
    assert.equal(plan.plan.slotKeys.includes("2026-11-13T10:00"), true);
    assert.equal(plan.plan.slotKeys.includes("2026-11-02T10:30"), false);
  });

  it("switches a range into specific days before any answers", () => {
    // Arrange
    const current = rangeEvent();
    const read = readEventDraft(
      {
        title: "火曜の打ち合わせ",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "specific",
        specificDays: ["2026-11-04", "2026-11-06"],
        timeStartMinutes: 10 * 60,
        timeEndMinutes: 12 * 60,
        slotDurationMinutes: 30,
      },
      NOW,
    );
    assert.equal(read.ok, true);
    if (!read.ok) return;

    // Act
    const plan = planEventEdit({
      current,
      draft: read.draft,
      answerCount: 0,
      confirmedSlot: null,
    });

    // Assert
    assert.equal(plan.ok, true);
    if (!plan.ok) return;
    assert.equal(plan.plan.structural, true);
    assert.equal(plan.plan.draft.dateMode, "specific");
    assert.equal(plan.plan.slotKeys.includes("2026-11-03T10:00"), false);
    assert.equal(plan.plan.slotKeys.includes("2026-11-04T10:00"), true);
  });

  it("drops a confirmation that the new dates no longer include", () => {
    // Arrange
    const current = rangeEvent();
    const read = readEventDraft({ ...rangeBody, rangeStart: "2026-11-04", rangeEnd: "2026-11-06" }, NOW);
    assert.equal(read.ok, true);
    if (!read.ok) return;

    // Act
    const plan = planEventEdit({
      current,
      draft: read.draft,
      answerCount: 0,
      confirmedSlot: "2026-11-02T10:00",
    });

    // Assert
    assert.equal(plan.ok, true);
    if (!plan.ok) return;
    assert.equal(plan.plan.confirmedCleared, true);
    assert.equal(plan.plan.confirmedSlot, null);
  });

  it("keeps a legacy hourly key when the window stays on the hour after answers exist", () => {
    // Arrange — pre-migration rows store T10 keys and null minute columns.
    const current = rangeEvent({
      slotDurationMinutes: null,
      timeStartMinutes: null,
      timeEndMinutes: null,
      timeStart: 10,
      timeEnd: 12,
    });
    const read = readEventDraft(
      { ...rangeBody, timeStartMinutes: 11 * 60, timeEndMinutes: 13 * 60, slotDurationMinutes: 60 },
      NOW,
    );
    assert.equal(read.ok, true);
    if (!read.ok) return;

    // Act
    const plan = planEventEdit({
      current,
      draft: read.draft,
      answerCount: 2,
      confirmedSlot: "2026-11-02T11",
    });

    // Assert — 11:00 stays `T11`, so the stored yes still matches without a rewrite
    assert.equal(plan.ok, true);
    if (!plan.ok) return;
    assert.equal(plan.plan.slotKeys.includes("2026-11-02T11"), true);
    assert.equal(plan.plan.slotKeys.includes("2026-11-02T12"), true);
    assert.equal(plan.plan.slotKeys.includes("2026-11-02T10"), false);
    assert.equal(plan.plan.slotKeys.some((key) => key.includes(":")), false);
    assert.equal(plan.plan.confirmedCleared, false);
    assert.equal(plan.plan.confirmedSlot, "2026-11-02T11");
  });

  it("points a legacy confirmation at the minute key when the slot length changes", () => {
    // Arrange
    const current = rangeEvent({
      slotDurationMinutes: null,
      timeStartMinutes: null,
      timeEndMinutes: null,
      timeStart: 10,
      timeEnd: 12,
    });
    const read = readEventDraft(rangeBody, NOW);
    assert.equal(read.ok, true);
    if (!read.ok) return;

    // Act
    const plan = planEventEdit({
      current,
      draft: read.draft,
      answerCount: 2,
      confirmedSlot: "2026-11-02T10",
    });
    const impact = hiddenAnswerImpact({
      marks: [["2026-11-02T10"]],
      currentKeys: generateSlotKeys(current),
      nextKeys: plan.ok ? plan.plan.slotKeys : [],
    });

    // Assert — 10:00 is still on the grid, so the yes is not a hidden answer
    assert.equal(plan.ok, true);
    if (!plan.ok) return;
    assert.equal(plan.plan.confirmedCleared, false);
    assert.equal(plan.plan.confirmedSlot, "2026-11-02T10:00");
    assert.equal(plan.plan.slotKeys.includes("2026-11-02T10:00"), true);
    assert.equal(plan.plan.slotKeys.includes("2026-11-02T10:30"), true);
    assert.deepEqual(impact, { people: 0, slots: 0 });
  });

  it("reopens a saved range as the same settings the form would send back", () => {
    // Arrange
    const stored = {
      ...rangeEvent(),
      title: "火曜の打ち合わせ",
      confirmedSlot: null,
    };
    const view = buildEventEditView(stored, 0);
    const read = readEventDraft(
      {
        title: view.title,
        organizerTimezone: view.organizerTimezone,
        dateMode: view.dateMode,
        rangeStart: view.rangeStart ?? undefined,
        rangeEnd: view.rangeEnd ?? undefined,
        timeStartMinutes: view.timeStartMinutes ?? undefined,
        timeEndMinutes: view.timeEndMinutes ?? undefined,
        slotDurationMinutes: view.slotDurationMinutes ?? undefined,
      },
      NOW,
    );
    assert.equal(read.ok, true);
    if (!read.ok) return;

    // Act
    const plan = planEventEdit({
      current: stored,
      draft: { ...read.draft, title: "名前だけ" },
      answerCount: 3,
      confirmedSlot: null,
    });

    // Assert
    assert.equal(plan.ok, true);
    if (!plan.ok) return;
    assert.equal(plan.plan.structural, false);
    assert.equal(plan.plan.title, "名前だけ");
    assert.deepEqual(view.slotKeys, read.slotKeys);
  });

  it("drops a left-out day from the grid and warns when that day was answered", () => {
    // Arrange
    const current = rangeEvent({ excludedDays: null });
    const read = readEventDraft({ ...rangeBody, excludedDays: ["2026-11-04", "2026-11-04"] }, NOW);
    assert.equal(read.ok, true);
    if (!read.ok) return;
    const stored = editedSlotConfig(current, read.draft);

    // Act
    const plan = planEventEdit({
      current,
      draft: read.draft,
      answerCount: 1,
      confirmedSlot: "2026-11-04T10:00",
    });
    const impact = hiddenAnswerImpact({
      marks: [["2026-11-04T10:00", "2026-11-02T10:00"]],
      currentKeys: generateSlotKeys(current),
      nextKeys: plan.ok ? plan.plan.slotKeys : [],
    });
    const view = buildEventEditView(
      {
        ...rangeEvent({ excludedDays: '{"not json' }),
        title: "火曜の打ち合わせ",
      },
      1,
      false,
      [["2026-11-04T10:00"]],
    );
    const parsed = buildEventEditView(
      {
        ...rangeEvent({ excludedDays: '["2026-11-04","2026-12-01"]' }),
        title: "火曜の打ち合わせ",
      },
      0,
    );

    // Assert — 11/4 is gone, the Tuesday answer stays, and a broken column keeps the range
    assert.equal(read.draft.excludedDays, '["2026-11-04"]');
    assert.equal(stored.excludedDays, '["2026-11-04"]');
    assert.equal(plan.ok, true);
    if (!plan.ok) return;
    assert.equal(plan.plan.structural, true);
    assert.equal(plan.plan.confirmedCleared, true);
    assert.equal(plan.plan.slotKeys.some((key) => key.startsWith("2026-11-04")), false);
    assert.equal(plan.plan.slotKeys.includes("2026-11-02T10:00"), true);
    assert.equal(plan.plan.slotKeys.includes("2026-11-06T10:00"), true);
    assert.deepEqual(impact, { people: 1, slots: 1 });
    assert.deepEqual(view.excludedDays, []);
    assert.equal(view.current.excludedDays, '{"not json');
    assert.deepEqual(parsed.excludedDays, ["2026-11-04"]);
    assert.equal(parsed.current.excludedDays, '["2026-11-04","2026-12-01"]');
    assert.equal(parsed.slotKeys.some((key) => key.startsWith("2026-11-04")), false);
  });

  it("keeps New York answers on the same UTC instant when a day is added across the fall-back", () => {
    // Arrange — 2026-11-01 is the US fall-back. Oct 30 is still EDT.
    const current = rangeEvent({
      organizerTimezone: "America/New_York",
      dateMode: "specific",
      rangeStart: null,
      rangeEnd: null,
      specificDays: JSON.stringify(["2026-10-30"]),
      timeStart: 9,
      timeEnd: 11,
      timeStartMinutes: 9 * 60,
      timeEndMinutes: 11 * 60,
      slotDurationMinutes: 60,
    });
    const before = generateSlotKeys(current);
    const beforeStart = slotIntervalUtc("2026-10-30T09:00", "America/New_York", 60).start.toISOString();
    const read = readEventDraft(
      {
        title: "火曜の打ち合わせ",
        organizerTimezone: "America/New_York",
        dateMode: "specific",
        specificDays: ["2026-10-30", "2026-11-02"],
        timeStartMinutes: 9 * 60,
        timeEndMinutes: 11 * 60,
        slotDurationMinutes: 60,
      },
      NOW,
    );
    assert.equal(read.ok, true);
    if (!read.ok) return;

    // Act
    const plan = planEventEdit({
      current,
      draft: read.draft,
      answerCount: 0,
      confirmedSlot: null,
    });

    // Assert — the October key is unchanged, and it is still 13:00 UTC (EDT)
    assert.equal(plan.ok, true);
    if (!plan.ok) return;
    assert.deepEqual(before, ["2026-10-30T09:00", "2026-10-30T10:00"]);
    assert.equal(plan.plan.slotKeys.includes("2026-10-30T09:00"), true);
    assert.equal(plan.plan.slotKeys.includes("2026-10-30T10:00"), true);
    assert.equal(plan.plan.slotKeys.includes("2026-11-02T09:00"), true);
    assert.equal(
      slotIntervalUtc("2026-10-30T09:00", "America/New_York", 60).start.toISOString(),
      beforeStart,
    );
    assert.equal(beforeStart, "2026-10-30T13:00:00.000Z");
    assert.equal(
      slotIntervalUtc("2026-11-02T09:00", "America/New_York", 60).start.toISOString(),
      "2026-11-02T14:00:00.000Z",
    );
  });

  it("adds a specific day after answers exist and keeps the original day", () => {
    // Arrange
    const current = rangeEvent({
      dateMode: "specific",
      rangeStart: null,
      rangeEnd: null,
      specificDays: JSON.stringify(["2026-11-02"]),
    });
    const read = readEventDraft(
      {
        title: "火曜の打ち合わせ",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "specific",
        specificDays: ["2026-11-02", "2026-11-04"],
        timeStartMinutes: 10 * 60,
        timeEndMinutes: 12 * 60,
        slotDurationMinutes: 30,
      },
      NOW,
    );
    assert.equal(read.ok, true);
    if (!read.ok) return;

    // Act
    const plan = planEventEdit({
      current,
      draft: read.draft,
      answerCount: 2,
      confirmedSlot: null,
    });

    // Assert — stored answers stay on the original keys, and Wednesday is new
    assert.equal(plan.ok, true);
    if (!plan.ok) return;
    assert.equal(plan.plan.slotKeys.includes("2026-11-02T10:00"), true);
    assert.equal(plan.plan.slotKeys.includes("2026-11-04T10:00"), true);
    assert.equal(plan.plan.slotKeys.includes("2026-11-03T10:00"), false);
  });
});

describe("answers that would leave the grid", () => {
  it("counts people and slots that leave, and treats T17 and T17:00 as one clock", () => {
    // Arrange / Act
    const impact = hiddenAnswerImpact({
      marks: [
        ["2026-11-02T17:00", "2026-11-02T18:00"],
        ["2026-11-02T17"],
        ["2026-11-01T17:00"],
        [],
      ],
      currentKeys: ["2026-11-02T17:00", "2026-11-02T18:00"],
      nextKeys: ["2026-11-02T18:00"],
    });
    const odd = hiddenAnswerImpact({
      marks: [["2026-11-02Tx"]],
      currentKeys: ["2026-11-02Tx"],
      nextKeys: [],
    });
    const marks = markedAnswerKeys(
      '{"2026-11-02T10:00":"yes","2026-11-02T11:00":"unanswered","2026-11-02T12:00":"no"}',
    );

    // Assert — two people lose 17:00; the day that is already hidden does not count
    assert.deepEqual(impact, { people: 2, slots: 1 });
    assert.deepEqual(odd, { people: 1, slots: 1 });
    assert.deepEqual(marks, ["2026-11-02T10:00", "2026-11-02T12:00"]);
    assert.deepEqual(
      slotsAddedByEdit(
        ["2026-11-02T17", "2026-11-02T18:00"],
        ["2026-11-02T17:00", "2026-11-02T19:00"],
        "2026-12-07T00:00:00.000Z",
      ),
      [{ slotKey: "2026-11-02T19:00", addedAt: "2026-12-07T00:00:00.000Z" }],
    );
    assert.deepEqual(
      slotsAddedByEdit(["2026-11-02T10:00"], ["2026-11-02T10:00"], "2026-12-07T00:00:00.000Z"),
      [],
    );
  });

  it("keeps a whole-hour legacy grid and reads hour columns when minutes are absent", () => {
    // Arrange — a pre-migration row, a 60-minute hour window, and a datetime draft
    const legacy = rangeEvent({
      slotDurationMinutes: null,
      timeStartMinutes: null,
      timeEndMinutes: null,
    });
    const hourly = readEventDraft(
      {
        ...rangeBody,
        slotDurationMinutes: 60,
        timeStartMinutes: 10 * 60,
        timeEndMinutes: 12 * 60,
      },
      NOW,
    );
    const clocks = readEventDraft(
      {
        title: "日時",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "datetimes",
        specificDatetimes: ["2026-11-02T10:00"],
        slotDurationMinutes: 60,
      },
      NOW,
    );
    assert.equal(hourly.ok, true);
    assert.equal(clocks.ok, true);
    if (!hourly.ok || !clocks.ok) return;

    // Act
    const kept = editedSlotConfig(legacy, hourly.draft);
    const fromHours = editedSlotConfig(legacy, clocks.draft);

    // Assert — hour-aligned 60 minutes stay on THH; a datetime draft has no minute columns
    assert.equal(kept.slotDurationMinutes, null);
    assert.equal(kept.timeStartMinutes, null);
    assert.equal(kept.timeEndMinutes, null);
    assert.equal(kept.timeStart, 10);
    assert.equal(kept.timeEnd, 12);
    assert.equal(fromHours.timeStartMinutes, null);
    assert.equal(fromHours.timeEndMinutes, null);
    assert.equal(fromHours.rangeStart, null);
  });

  it("reopens the edit form with the marks the warning needs", () => {
    // Arrange / Act
    const view = buildEventEditView(
      { ...rangeEvent(), title: "火曜の打ち合わせ" },
      1,
      false,
      [["2026-11-02T10:00"]],
    );

    // Assert
    assert.deepEqual(view.answerMarks, [["2026-11-02T10:00"]]);
    assert.equal(view.answerCount, 1);
  });
});

describe("create body limits", () => {
  it("rejects a title longer than 200 characters", () => {
    // Arrange / Act
    const read = readEventDraft({ ...rangeBody, title: "あ".repeat(201) }, NOW);

    // Assert
    assert.deepEqual(read, { ok: false, error: "title_too_long" });
  });

  it("rejects a multi-year range before building every slot", () => {
    // Arrange / Act
    const read = readEventDraft(
      { ...rangeBody, rangeStart: "2020-01-01", rangeEnd: "2026-12-31" },
      NOW,
    );

    // Assert
    assert.deepEqual(read, { ok: false, error: "too_many" });
  });

  it("rejects a timezone that is not an IANA zone", () => {
    // Arrange / Act
    const read = readEventDraft({ ...rangeBody, organizerTimezone: "Not/AZone" }, NOW);

    // Assert
    assert.deepEqual(read, { ok: false, error: "timezone_invalid" });
  });
});

describe("title-only edit", () => {
  it("treats a title payload as not a grid change", () => {
    // Arrange / Act / Assert
    assert.equal(isTitleOnlyEdit({ title: "Dinner" }), true);
    assert.equal(isTitleOnlyEdit({ title: "Dinner", dateMode: "range" }), false);
  });

  it("rejects an empty title before any columns change", () => {
    // Arrange / Act
    const read = readEventDraft({ ...rangeBody, title: "   " }, NOW);

    // Assert
    assert.deepEqual(read, { ok: false, error: "title_required" });
  });
});

describe("candidate preview", () => {
  it("shows the first days and clocks and keeps the full count", () => {
    // Arrange
    const read = readEventDraft(
      { ...rangeBody, rangeEnd: "2026-11-13", slotDurationMinutes: 30 },
      NOW,
    );
    assert.equal(read.ok, true);
    if (!read.ok) return;

    // Act
    const preview = buildCandidatePreview(read.slotKeys, { maxDays: 2, maxTimes: 3 });

    // Assert — 11/02–11/13 is 12 days, 10:00–12:00 at 30 minutes is 4 clocks a day.
    assert.equal(preview.dayCount, 12);
    assert.equal(preview.slotCount, 48);
    assert.equal(preview.hiddenDays, 10);
    assert.equal(preview.days[0]?.date, "2026-11-02");
    assert.deepEqual(preview.days[0]?.times, ["10:00", "10:30", "11:00"]);
    assert.equal(preview.days[0]?.hiddenTimes, 1);
  });

  it("prints an attendance block as a range when only the start is stored", () => {
    // Arrange / Act
    const preview = buildCandidatePreview(["2026-11-02T09:00"], {
      durationByKey: { "2026-11-02T09:00": 120 },
    });

    // Assert — 09:00 alone hid a 09:00–11:00 block
    assert.deepEqual(preview.days[0]?.times, ["09:00–11:00"]);
    assert.equal(preview.slotCount, 1);
  });

  it("prints a schedule slot as a range when every block has the same length", () => {
    // Arrange / Act
    const preview = buildCandidatePreview(["2026-11-02T10:00"], { durationMinutes: 120 });

    // Assert
    assert.deepEqual(preview.days[0]?.times, ["10:00–12:00"]);
  });

  it("labels a legacy hourly key as a clock with minutes", () => {
    // Arrange / Act
    const preview = buildCandidatePreview(["2026-11-02T10", "2026-11-02T11"]);

    // Assert
    assert.deepEqual(preview.days[0]?.times, ["10:00", "11:00"]);
    assert.equal(preview.slotCount, 2);
  });
});

describe("answers across a daylight-saving edit", () => {
  function assertAnswersStayPut(input: {
    zone: string;
    beforeDay: string;
    afterDay: string;
    now: Date;
    beforeInstant: string;
    afterInstant: string;
  }) {
    // Arrange — someone already answered the day before the clock change
    const yesKey = `${input.beforeDay}T09:00`;
    const maybeKey = `${input.beforeDay}T10:00`;
    const current = rangeEvent({
      organizerTimezone: input.zone,
      dateMode: "specific",
      rangeStart: null,
      rangeEnd: null,
      specificDays: JSON.stringify([input.beforeDay]),
      timeStart: 9,
      timeEnd: 11,
      timeStartMinutes: 9 * 60,
      timeEndMinutes: 11 * 60,
      slotDurationMinutes: 60,
    });
    const stored = { [yesKey]: "yes" as const, [maybeKey]: "maybe" as const };
    const yesInstant = slotIntervalUtc(yesKey, input.zone, 60).start.toISOString();
    const read = readEventDraft(
      {
        title: "火曜の打ち合わせ",
        organizerTimezone: input.zone,
        dateMode: "specific",
        specificDays: [input.beforeDay, input.afterDay],
        timeStartMinutes: 9 * 60,
        timeEndMinutes: 11 * 60,
        slotDurationMinutes: 60,
      },
      input.now,
    );
    assert.equal(read.ok, true);
    if (!read.ok) return;

    // Act — a full settings save must not rebuild answers, and adding the far day must not move them
    const planned = planEventEdit({
      current,
      draft: read.draft,
      answerCount: 2,
      confirmedSlot: null,
    });
    const extra = slotKeysForDays(current, [input.afterDay]);
    assert.ok(extra);
    const added = planAddSlotKeys(current, extra!, input.now.toISOString());
    assert.equal(added.ok, true);
    if (!added.ok) return;
    const next = {
      ...current,
      addedSlots: JSON.stringify(added.plan.added),
      removedSlots: JSON.stringify(added.plan.removed),
    };
    const keys = generateSlotKeys(next);
    const hydrated = hydrateStoredAnswers(
      stored,
      keys,
      "2026-01-01T00:00:00.000Z",
      addedAtForSlots(next, keys),
    );

    // Assert — the yes stays on its original instant, not the next hour or the new day
    assert.equal(planned.ok, true);
    if (!planned.ok) return;
    assert.equal(planned.plan.slotKeys.includes(yesKey), true);
    assert.equal(planned.plan.slotKeys.includes(`${input.afterDay}T09:00`), true);
    assert.equal(hydrated[yesKey], "yes");
    assert.equal(hydrated[maybeKey], "maybe");
    assert.equal(hydrated[`${input.afterDay}T09:00`], "unanswered");
    assert.equal(hydrated[`${input.beforeDay}T10:00`], "maybe");
    assert.equal(yesInstant, input.beforeInstant);
    assert.equal(slotIntervalUtc(yesKey, input.zone, 60).start.toISOString(), yesInstant);
    assert.equal(
      slotIntervalUtc(`${input.afterDay}T09:00`, input.zone, 60).start.toISOString(),
      input.afterInstant,
    );
    assert.equal(keys.includes(yesKey), true);
    assert.equal(keys.includes(`${input.afterDay}T09:00`), true);
    assert.equal(keys.includes(`${input.afterDay}T10:00`), true);
    // Rebuilding the base grid across the boundary still emits the original wall-clock key.
    const rebuilt = generateSlotKeys({
      ...current,
      specificDays: JSON.stringify([input.beforeDay, input.afterDay]),
    });
    assert.equal(rebuilt.includes(yesKey), true);
    assert.equal(slotIntervalUtc(yesKey, input.zone, 60).start.toISOString(), input.beforeInstant);
  }

  it("keeps Berlin answers on the same instant when a day is added across the spring-forward", () => {
    assertAnswersStayPut({
      zone: "Europe/Berlin",
      beforeDay: "2026-03-28",
      afterDay: "2026-03-30",
      now: new Date("2026-03-01T00:00:00.000Z"),
      beforeInstant: "2026-03-28T08:00:00.000Z",
      afterInstant: "2026-03-30T07:00:00.000Z",
    });
  });

  it("keeps Berlin answers on the same instant when a day is added across the fall-back", () => {
    assertAnswersStayPut({
      zone: "Europe/Berlin",
      beforeDay: "2026-10-24",
      afterDay: "2026-10-26",
      now: new Date("2026-10-01T00:00:00.000Z"),
      beforeInstant: "2026-10-24T07:00:00.000Z",
      afterInstant: "2026-10-26T08:00:00.000Z",
    });
  });

  it("keeps New York answers on the same instant when a day is added across the spring-forward", () => {
    assertAnswersStayPut({
      zone: "America/New_York",
      beforeDay: "2026-03-07",
      afterDay: "2026-03-09",
      now: new Date("2026-03-01T00:00:00.000Z"),
      beforeInstant: "2026-03-07T14:00:00.000Z",
      afterInstant: "2026-03-09T13:00:00.000Z",
    });
  });

  it("keeps New York answers on the same instant when a day is added across the fall-back", () => {
    assertAnswersStayPut({
      zone: "America/New_York",
      beforeDay: "2026-10-30",
      afterDay: "2026-11-02",
      now: new Date("2026-10-28T00:00:00.000Z"),
      beforeInstant: "2026-10-30T13:00:00.000Z",
      afterInstant: "2026-11-02T14:00:00.000Z",
    });
  });
});

describe("datetime and fixed edits", () => {
  it("reopens datetime and fixed events and clears a confirmation that left the grid", () => {
    // Arrange
    const unknown = buildEventEditView(
      {
        ...rangeEvent(),
        title: "週次",
        dateMode: "weekly" as "range",
        specificDays: "{",
        timeStartMinutes: null,
        timeEndMinutes: null,
        timeStart: 9,
        timeEnd: 18,
        slotDurationMinutes: null,
      },
      0,
    );
    const datetimes = buildEventEditView(
      {
        ...rangeEvent(),
        title: "時刻",
        dateMode: "datetimes",
        rangeStart: null,
        rangeEnd: null,
        specificDays: null,
        specificDatetimes: '["2026-11-02T10:00", 3]',
        timeStartMinutes: 0,
        timeEndMinutes: 24 * 60,
      },
      0,
    );
    const objectList = buildEventEditView(
      {
        ...rangeEvent(),
        title: "時刻",
        dateMode: "datetimes",
        specificDays: '{"a":1}',
        specificDatetimes: '{"a":1}',
      },
      0,
    );
    const fixed = buildEventEditView(
      {
        ...rangeEvent(),
        title: "固定",
        dateMode: "fixed",
        specificDatetimes: JSON.stringify(["2026-11-02T09:00/11:00"]),
      },
      0,
    );
    const current = rangeEvent({
      dateMode: "datetimes",
      rangeStart: null,
      rangeEnd: null,
      specificDatetimes: null,
      timeStartMinutes: null,
      timeEndMinutes: null,
    });
    const read = readEventDraft(
      {
        title: "固定",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "fixed",
        fixedBlocks: [{ date: "2026-11-02", startMinutes: 9 * 60, endMinutes: 11 * 60 }],
      },
      NOW,
    );
    assert.equal(read.ok, true);
    if (!read.ok) return;

    // Act
    const plan = planEventEdit({
      current,
      draft: read.draft,
      answerCount: 0,
      confirmedSlot: "2026-11-02T10:00",
    });

    // Assert
    assert.equal(unknown.dateMode, "range");
    assert.deepEqual(unknown.specificDays, []);
    assert.equal(unknown.timeStartMinutes, 540);
    assert.equal(unknown.timeEndMinutes, 1080);
    assert.equal(unknown.slotDurationMinutes, null);
    assert.match(eventSettingsSignature(current), /"detail":null/);
    assert.match(
      eventSettingsSignature({ ...current, specificDatetimes: '["2026-11-02T10:00"]' }),
      /2026-11-02T10:00/,
    );
    assert.equal(datetimes.timeStartMinutes, null);
    assert.equal(datetimes.timeEndMinutes, null);
    assert.deepEqual(datetimes.specificDatetimes, ["2026-11-02T10:00"]);
    assert.deepEqual(datetimes.fixedBlocks, []);
    assert.deepEqual(objectList.specificDays, []);
    assert.deepEqual(objectList.specificDatetimes, []);
    assert.deepEqual(fixed.fixedBlocks, [{ date: "2026-11-02", startMinutes: 540, endMinutes: 660 }]);
    assert.equal(plan.ok, true);
    if (!plan.ok) return;
    assert.equal(plan.plan.structural, true);
    assert.equal(plan.plan.confirmedCleared, true);
    assert.equal(plan.plan.confirmedSlot, null);
  });
});
