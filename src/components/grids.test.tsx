import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { createElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AvailabilityGrid } from "@/components/availability-grid";
import { ResultsHeatmap } from "@/components/results-heatmap";
import { ResultsPersonTable } from "@/components/results-person-table";
import type { SlotOverlap, DisplaySlot } from "@/lib/slots";

const labels = { yes: "参加", maybe: "たぶん", no: "不可", unanswered: "未回答" };

function slot(day: string, time: string, key = `${day}T${time}`): DisplaySlot {
  return {
    slotKey: key,
    organizerLabel: `${day} ${time}`,
    viewerLabel: `${day} ${time}`,
    viewerDate: day,
    viewerTime: time,
  };
}

function overlap(partial: Partial<SlotOverlap> & Pick<SlotOverlap, "slotKey">): SlotOverlap {
  return {
    score: 0,
    count: 0,
    yesCount: 0,
    maybeCount: 0,
    noCount: 0,
    unansweredCount: 0,
    yesNames: [],
    maybeNames: [],
    noNames: [],
    unansweredNames: [],
    names: [],
    everyoneCanAttend: false,
    everyoneYes: false,
    organizerLabel: partial.slotKey,
    ...partial,
  };
}

function buttons(
  node: ReactNode,
  found: Array<{ label: string; click: () => void }> = [],
): Array<{ label: string; click: () => void }> {
  if (node == null || typeof node === "boolean" || typeof node === "string" || typeof node === "number") {
    return found;
  }
  if (Array.isArray(node)) {
    for (const child of node) buttons(child, found);
    return found;
  }
  if (typeof node === "object" && "props" in node) {
    const props = (node as ReactElement<{ onClick?: () => void; "aria-label"?: string; children?: ReactNode }>).props;
    if (typeof props.onClick === "function") {
      found.push({ label: props["aria-label"] ?? "", click: props.onClick });
    }
    buttons(props.children, found);
  }
  return found;
}

describe("answer and results grids", () => {
  it("cycles yes, maybe, and no, and leaves a hole where that day has no time", () => {
    // Arrange — two days that do not share a clock, so one cell is empty
    const seen: string[] = [];
    const days = ["2026-10-28", "2026-10-29", "2026-10-30", "2026-10-31", "2026-11-01"];
    const displaySlots = [
      slot(days[0], "10:00"),
      slot(days[1], "11:00"),
      slot(days[2], "10:00"),
      slot(days[3], "10:00"),
      slot(days[4], "10:00"),
    ];
    const element = AvailabilityGrid({
      displaySlots,
      answers: {
        [`${days[0]}T10:00`]: "yes",
        [`${days[2]}T10:00`]: "maybe",
        [`${days[3]}T10:00`]: "no",
      },
      locale: "ja",
      labels,
      scrollHint: "横にスクロール",
      durationMinutes: 60,
      onChange: (next) => {
        seen.push(next[`${days[4]}T10:00`] ?? "missing");
      },
    });

    // Act
    const markup = renderToStaticMarkup(element);
    const clicks = buttons(element);
    clicks.find((button) => button.label.includes("2026-11-01"))?.click();

    // Assert
    assert.match(markup, /参加/);
    assert.match(markup, /たぶん/);
    assert.match(markup, /不可/);
    assert.match(markup, /×/);
    assert.match(markup, /bg-rose-100/);
    assert.match(markup, /dark:bg-rose-950\/90/);
    assert.match(markup, /dark:hover:bg-rose-900/);
    assert.match(markup, /bg-slate-50/);
    assert.match(markup, /10:00/);
    assert.deepEqual(seen, ["yes"]);
  });

  it("shows an all-yes outline, a maybe mix, and a dash where nobody answered", () => {
    // Arrange
    const displaySlots = [
      slot("2026-10-28", "10:00"),
      slot("2026-10-29", "11:00"),
      slot("2026-10-30", "12:00"),
      slot("2026-10-28", "13:00"),
      slot("2026-10-29", "13:00"),
    ];
    const overlaps = [
      overlap({
        slotKey: "2026-10-28T10:00",
        score: 2,
        count: 2,
        yesCount: 2,
        yesNames: ["田中", "佐藤"],
        everyoneCanAttend: true,
        everyoneYes: true,
      }),
      overlap({
        slotKey: "2026-10-29T11:00",
        score: 1.5,
        count: 2,
        yesCount: 1,
        maybeCount: 1,
        yesNames: ["田中"],
        maybeNames: ["佐藤"],
        everyoneCanAttend: true,
        everyoneYes: false,
      }),
      overlap({
        slotKey: "2026-10-30T12:00",
        score: 0,
        count: 1,
        noCount: 1,
        everyoneCanAttend: false,
        everyoneYes: false,
      }),
      overlap({
        slotKey: "2026-10-28T13:00",
        score: 1,
        count: 2,
        yesCount: 1,
        yesNames: ["田中"],
        everyoneCanAttend: false,
        everyoneYes: false,
      }),
    ];

    // Act
    const markup = renderToStaticMarkup(
      createElement(ResultsHeatmap, {
        displaySlots,
        overlaps,
        locale: "ja",
        durationMinutes: 0,
        everyoneYesLabel: "全員参加",
        everyoneMaybeLabel: "たぶん含む",
        scrollHint: "横にスクロール",
      }),
    );

    // Assert
    assert.match(markup, /全員参加/);
    assert.match(markup, /たぶん含む/);
    assert.match(markup, /田中, 佐藤/);
    assert.match(markup, /—/);
    assert.match(markup, /data-heatmap-unanswered=""/);
    assert.match(markup, /border-dashed/);
    assert.match(markup, /data-heatmap-attendance=""/);
    assert.match(markup, /min-h-\[4\.75rem\]/);
    assert.match(markup, />0</);
    assert.match(markup, /bg-slate-100/);
    assert.match(markup, /dark:bg-emerald-900\/80/);
  });

  it("marks yes, maybe, no, and a slot added after the person answered", () => {
    // Arrange
    const early = slot("2026-10-28", "10:00");
    const added = slot("2026-10-28", "11:00");
    const people = [
      {
        id: "p1",
        displayName: "田中",
        createdAt: "2026-10-20T00:00:00.000Z",
        answers: { [early.slotKey]: "yes" as const },
      },
      {
        displayName: "佐藤",
        answers: { [early.slotKey]: "maybe" as const, [added.slotKey]: "no" as const },
      },
    ];

    // Act
    const wide = renderToStaticMarkup(
      createElement(ResultsPersonTable, {
        people,
        displaySlots: [early, added, slot("2026-10-29", "10:00"), slot("2026-10-30", "10:00"), slot("2026-10-31", "10:00"), slot("2026-11-01", "10:00"), slot("2026-11-02", "10:00")],
        overlaps: [
          overlap({ slotKey: early.slotKey, everyoneCanAttend: true, everyoneYes: true }),
          overlap({ slotKey: added.slotKey, everyoneCanAttend: true, everyoneYes: false }),
        ],
        locale: "ja",
        durationMinutes: 30,
        addedAtBySlot: { [added.slotKey]: "2026-10-21T00:00:00.000Z" },
        scrollHint: "横にスクロール",
      }),
    );

    // Assert — the clock range stays one string, and a 7-column table can scroll
    assert.match(wide, /○/);
    assert.match(wide, /△/);
    assert.match(wide, /×/);
    assert.match(wide, /—/);
    assert.match(wide, /田中/);
    assert.match(wide, /10:00–10:30/);
    assert.match(wide, /data-slot-heading/);
    assert.match(wide, /sm:flex-row/);
    assert.match(wide, /whitespace-nowrap/);
    assert.match(wide, /overflow-x-auto/);
    assert.match(wide, /table-auto/);
    assert.equal(wide.includes("--slot-col"), false);
    assert.doesNotMatch(wide, />–10:30</);
  });

  it("scrolls a wide heatmap and skips a clock the range cannot split", () => {
    // Arrange — five days no longer fit, so the time column scrolls
    const days = ["2026-10-28", "2026-10-29", "2026-10-30", "2026-10-31", "2026-11-01"];
    const displaySlots = [
      slot(days[0], "10:00"),
      slot(days[1], "10:00"),
      slot(days[2], "10:00"),
      slot(days[3], "10:00"),
      slot(days[4], "朝"),
    ];

    // Act
    const heatmap = renderToStaticMarkup(
      createElement(ResultsHeatmap, {
        displaySlots,
        overlaps: [overlap({ slotKey: `${days[0]}T10:00`, yesCount: 1, yesNames: ["田中"] })],
        locale: "ja",
        durationMinutes: 60,
        everyoneYesLabel: "全員参加",
        everyoneMaybeLabel: "たぶん含む",
        scrollHint: "横にスクロール",
      }),
    );
    const bare = slot(days[0], "");
    bare.organizerLabel = "時刻なし";
    bare.viewerTime = "";
    const grid = renderToStaticMarkup(
      AvailabilityGrid({
        displaySlots: [bare, { ...slot(days[1], "朝"), organizerLabel: "朝だけ" }],
        answers: {},
        locale: "ja",
        labels,
        scrollHint: "横にスクロール",
        durationMinutes: 60,
        onChange: () => undefined,
      }),
    );
    const people = renderToStaticMarkup(
      createElement(ResultsPersonTable, {
        people: [{ displayName: "田中", answers: {} }],
        displaySlots: [slot(days[0], "朝"), slot(days[1], "10:00")],
        overlaps: [],
        locale: "ja",
        durationMinutes: 60,
        scrollHint: "横にスクロール",
      }),
    );
    const undivided = renderToStaticMarkup(
      createElement(ResultsPersonTable, {
        people: [{ displayName: "田中", answers: {} }],
        displaySlots: [slot(days[0], "10:00")],
        overlaps: [],
        locale: "ja",
        durationMinutes: 0,
        scrollHint: "横にスクロール",
      }),
    );

    // Assert — heatmap and person headers keep the range intact
    assert.match(heatmap, /w-max/);
    assert.match(heatmap, /min-w-\[7rem\]/);
    assert.match(heatmap, /min-w-\[6rem\]/);
    assert.match(heatmap, /text-sm/);
    assert.match(heatmap, /overflow-wrap:normal/);
    assert.match(heatmap, /朝/);
    assert.match(heatmap, /10:00–11:00/);
    assert.match(heatmap, /data-heatmap-clock/);
    assert.match(heatmap, /whitespace-nowrap/);
    assert.doesNotMatch(heatmap, />–11:00</);
    assert.match(grid, /朝/);
    assert.match(grid, /data-answer-clock/);
    assert.match(grid, /whitespace-nowrap/);
    assert.doesNotMatch(grid, />–<\/span>/);
    assert.match(people, /朝/);
    assert.match(people, /10:00–11:00/);
    assert.match(people, /overflow-x-auto/);
    assert.match(people, /sm:flex-row/);
    assert.doesNotMatch(people, />–11:00</);
    assert.match(undivided, /10:00/);
    assert.doesNotMatch(undivided, /–/);
  });

  it("keeps 20:00–21:00 on one 14px line under the dash", () => {
    // Arrange — the phone cell used to paint 20:00 and –21:00 as two 10px lines
    const markup = renderToStaticMarkup(
      createElement(AvailabilityGrid, {
        displaySlots: [slot("2026-12-20", "20:00")],
        answers: {},
        locale: "ja",
        labels,
        scrollHint: "横にスクロール",
        durationMinutes: 60,
        onChange: () => undefined,
      }),
    );

    // Act — the unanswered cell is the dash plus one clock string
    const clock = markup.match(/data-answer-clock=""[^>]*>([^<]*)</g) ?? [];

    // Assert
    assert.ok(clock.length >= 1);
    for (const node of clock) assert.match(node, /20:00–21:00/);
    assert.doesNotMatch(markup, />–21:00</);
    assert.match(markup, /whitespace-nowrap/);
    assert.match(markup, /text-sm/);
    assert.match(markup, /\[overflow-wrap:normal\]/);
    assert.match(markup, /—/);
  });
});
