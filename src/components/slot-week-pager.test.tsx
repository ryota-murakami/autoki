import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { createElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AvailabilityAnswerForm } from "@/components/availability-answer-form";
import { SlotWeekPager } from "@/components/slot-week-pager";
import { I18nProvider } from "@/lib/i18n/provider";
import { getMessages } from "@/lib/i18n/messages";
import type { DisplaySlot } from "@/lib/slots";
import { buildSlotWeekPages, type SlotWeekPage } from "@/lib/slot-weeks";

const labels = {
  prev: "前の週",
  next: "次の週",
  jump: "週を選ぶ",
  position: "{current} / {total}",
  hint: "1週間ずつ表示しています",
};

function pages(): SlotWeekPage[] {
  return buildSlotWeekPages([
    "2026-12-11",
    "2026-12-12",
    "2026-12-13",
    "2026-12-14",
    "2026-12-21",
  ]);
}

function controls(node: ReactNode): {
  prev?: () => void;
  next?: () => void;
  jump?: (value: string) => void;
} {
  const found: { prev?: () => void; next?: () => void; jump?: (value: string) => void } = {};
  const walk = (current: ReactNode) => {
    if (current == null || typeof current === "boolean" || typeof current === "string" || typeof current === "number") {
      return;
    }
    if (Array.isArray(current)) {
      for (const child of current) walk(child);
      return;
    }
    if (typeof current === "object" && "props" in current) {
      const props = (
        current as ReactElement<{
          onClick?: () => void;
          onChange?: (event: { target: { value: string } }) => void;
          children?: ReactNode;
          "data-week-prev"?: string;
          "data-week-next"?: string;
          "data-week-jump"?: string;
        }>
      ).props;
      if (props["data-week-prev"] !== undefined && props.onClick) found.prev = props.onClick;
      if (props["data-week-next"] !== undefined && props.onClick) found.next = props.onClick;
      if (props["data-week-jump"] !== undefined && props.onChange) {
        found.jump = (value: string) => props.onChange?.({ target: { value } });
      }
      walk(props.children);
    }
  };
  walk(node);
  return found;
}

describe("week pager", () => {
  it("renders nothing when there is no week", () => {
    // Arrange / Act
    const html = renderToStaticMarkup(
      createElement(SlotWeekPager, {
        pages: [],
        activeId: "2026-12-07",
        locale: "ja",
        labels,
        onSelect: () => undefined,
      }),
    );

    // Assert
    assert.equal(html, "");
  });

  it("disables the edges, labels a one-day week once, and ignores a bad jump", () => {
    // Arrange
    const oneDay = buildSlotWeekPages(["2026-12-14"]);
    const seen: string[] = [];
    const element = SlotWeekPager({
      pages: oneDay,
      activeId: "missing",
      locale: "ja",
      labels,
      onSelect: (id) => seen.push(id),
    });

    // Act
    const html = renderToStaticMarkup(element);
    const clicks = controls(element);
    clicks.prev?.();
    clicks.next?.();
    clicks.jump?.("nope");

    // Assert — unknown id shows the only week, and a one-day option is not repeated
    assert.match(html, /12\/14/);
    assert.equal(html.includes("–"), false);
    assert.match(html, /disabled=""/);
    assert.match(html, /1 \/ 1/);
    assert.deepEqual(seen, []);
  });

  it("moves to the next and previous week and jumps from the select", () => {
    // Arrange
    const list = pages();
    const seen: string[] = [];
    const element = SlotWeekPager({
      pages: list,
      activeId: "2026-12-14",
      locale: "en",
      labels,
      onSelect: (id) => seen.push(id),
    });

    // Act
    const html = renderToStaticMarkup(element);
    const clicks = controls(element);
    clicks.prev?.();
    clicks.next?.();
    clicks.jump?.("2026-12-07");
    clicks.jump?.("not-a-week");

    // Assert
    assert.match(html, /12\/14 \(Mon\)/);
    assert.match(html, /12\/11 \(Fri\) – 12\/13 \(Sun\)/);
    assert.match(html, /2 \/ 3/);
    assert.equal(html.includes('disabled=""'), false);
    assert.deepEqual(seen, ["2026-12-07", "2026-12-21", "2026-12-07"]);
  });

  it("uses the same week words in Japanese, English, and Korean", () => {
    // Arrange / Act / Assert
    assert.equal(getMessages("ja").weeks.prev, "前の週");
    assert.equal(getMessages("en").weeks.prev, "Previous week");
    assert.equal(getMessages("ko").weeks.prev, "이전 주");
    assert.equal(getMessages("ja").weeks.next, "次の週");
    assert.equal(getMessages("en").weeks.next, "Next week");
    assert.equal(getMessages("ko").weeks.next, "다음 주");
    assert.match(getMessages("ja").results.untouchedCandidatesCount, /\{count\}/);
    assert.match(getMessages("en").results.untouchedCandidatesCount, /\{count\}/);
    assert.match(getMessages("ko").results.untouchedCandidatesCount, /\{count\}/);
  });
});

function slot(day: string): DisplaySlot {
  return {
    slotKey: `${day}T10:00`,
    organizerLabel: `${day} 10:00`,
    viewerLabel: `${day} 10:00`,
    viewerDate: day,
    viewerTime: "10:00",
  };
}

function daysFrom(start: string, count: number): string[] {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(start);
  assert.ok(match);
  const origin = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(origin + index * 24 * 60 * 60 * 1000);
    const month = String(date.getUTCMonth() + 1).padStart(2, "0");
    const day = String(date.getUTCDate()).padStart(2, "0");
    return `${date.getUTCFullYear()}-${month}-${day}`;
  });
}

function form(dayCount: number, pageByWeek: boolean): string {
  const displaySlots = daysFrom("2026-12-11", dayCount).map(slot);
  return renderToStaticMarkup(
    <I18nProvider locale="ja">
      <AvailabilityAnswerForm
        eventTitle="[test] long"
        organizerTimezone="Asia/Tokyo"
        displaySlots={displaySlots}
        displayName=""
        onDisplayNameChange={() => undefined}
        timezone="Asia/Tokyo"
        onTimezoneChange={() => undefined}
        answers={{}}
        onAnswersChange={() => undefined}
        submitting={false}
        error={null}
        submitLabel="回答を送信"
        pageByWeek={pageByWeek}
        onSubmit={(event) => event.preventDefault()}
      />
    </I18nProvider>,
  );
}

describe("answer grid week paging", () => {
  it("keeps a 14-day grid as one table", () => {
    // Arrange / Act
    const html = form(14, false);

    // Assert
    assert.equal(html.includes("data-slot-week-pager"), false);
    assert.equal((html.match(/data-answer-state/g) ?? []).length, 14);
    assert.match(html, /12月24日/);
  });

  it("mounts only the first week of a 15-day grid", () => {
    // Arrange / Act — 2026-12-11 is Friday, so the first page is Fri–Sun
    const html = form(15, true);

    // Assert
    assert.match(html, /data-slot-week-pager/);
    assert.match(html, /前の週/);
    assert.match(html, /次の週/);
    assert.equal((html.match(/data-answer-state/g) ?? []).length, 3);
    assert.equal(html.includes("12月24日"), false);
    assert.match(html, /12月11日/);
  });
});
