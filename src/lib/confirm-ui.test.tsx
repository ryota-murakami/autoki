import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BestSlotCalendarList } from "@/components/best-slot-calendar-list";
import { ConfirmNextStep } from "@/components/confirm-next-step";
import { ConfirmedSchedule } from "@/components/confirmed-schedule";
import { ResultsOverview } from "@/components/results-overview";
import { I18nProvider } from "@/lib/i18n/provider";
import type { DisplaySlot, SlotOverlap } from "@/lib/slots";

function slot(slotKey: string, score: number): SlotOverlap {
  return {
    slotKey,
    score,
    count: score,
    yesCount: score,
    maybeCount: 0,
    noCount: 0,
    unansweredCount: 0,
    yesNames: ["田中"],
    maybeNames: [],
    noNames: [],
    unansweredNames: [],
    names: ["田中"],
    everyoneCanAttend: true,
    everyoneYes: true,
    organizerLabel: `${slotKey} (Asia/Tokyo)`,
  };
}

function display(slotKey: string): DisplaySlot {
  return {
    slotKey,
    organizerLabel: slotKey,
    viewerLabel: slotKey,
    viewerDate: "2026-10-28",
    viewerTime: slotKey.slice(11),
  };
}

function render(node: ReactNode): string {
  return renderToStaticMarkup(<I18nProvider locale="ja">{node}</I18nProvider>);
}

describe("confirm next step", () => {
  it("shows a confirm button for the best time and hides the scroll bar until that card leaves the screen", () => {
    // Arrange / Act — the first paint is the hero, not a second bar over it
    const html = render(
      <ConfirmNextStep
        slotKey="2026-10-28T18:00"
        label="10月28日(水) 18:00–19:00 (日本標準時)"
        detail="スコア 2（○2 / たぶん0） · 全員参加可"
        pendingSlot={null}
        error={null}
        showOtherTimes
        onConfirm={() => undefined}
      />,
    );

    // Assert
    assert.match(html, /data-confirm-next/);
    assert.match(html, /data-confirm-primary/);
    assert.match(html, /この時間で確定/);
    assert.match(html, /10月28日/);
    assert.match(html, /href="#best-slots"/);
    assert.equal(html.includes("data-confirm-sticky"), false);
    assert.equal(html.includes("data-calendar"), false);
  });
});

describe("confirmed schedule", () => {
  it("lets the organizer send the decided time and add it to a calendar", () => {
    // Arrange / Act
    const html = render(
      <ConfirmedSchedule
        title="定例"
        slotKey="2026-10-28T18:00"
        organizerTimezone="Asia/Tokyo"
        viewerTimezone="Asia/Tokyo"
        durationMinutes={60}
        eventId="evtConfirm1"
        eventUrl="https://autoki.app/e/evtConfirm1"
        onClear={() => undefined}
        tellParticipants={{ path: "/e/evtConfirm1" }}
      />,
    );

    // Assert — the paste names the time, and calendar clicks stay on the real buttons
    assert.match(html, /data-tell-participants/);
    assert.match(html, /参加者に知らせる/);
    assert.match(html, /決まりました/);
    assert.match(html, /18:00/);
    assert.match(html, /data-calendar="google"/);
    assert.match(html, /data-calendar="ics"/);
    assert.match(html, /確定を解除/);
    assert.equal(html.includes("メールを送りました"), false);
  });

  it("hides organizer actions from a participant who can still add the time", () => {
    // Arrange / Act
    const html = renderToStaticMarkup(
      <I18nProvider locale="en">
        <ConfirmedSchedule
          title="Weekly"
          slotKey="2026-10-28T18:00"
          organizerTimezone="Asia/Tokyo"
          viewerTimezone="Asia/Tokyo"
          durationMinutes={60}
          eventId="evtConfirm1"
          eventUrl="https://autoki.app/e/evtConfirm1"
        />
      </I18nProvider>,
    );

    // Assert
    assert.equal(html.includes("data-tell-participants"), false);
    assert.equal(html.includes("Tell participants"), false);
    assert.equal(html.includes("Clear confirmation"), false);
    assert.equal(html.includes("data-confirm-slot"), false);
    assert.match(html, /Add it to your calendar/);
    assert.match(html, /data-calendar="google"/);
    assert.match(html, /data-calendar="ics"/);
  });
});

describe("results best times", () => {
  const first = slot("2026-10-28T18:00", 2);
  const second = slot("2026-10-28T19:00", 1);

  it("offers confirm on each row and keeps the top row the primary one", () => {
    // Arrange / Act
    const html = render(
      <ResultsOverview
        organizerTimezone="Asia/Tokyo"
        displaySlots={[display(first.slotKey), display(second.slotKey)]}
        overlaps={[first, second]}
        bestSlots={[first, second]}
        responses={[{ displayName: "田中", answers: { [first.slotKey]: "yes" } }]}
        timezone="Asia/Tokyo"
        calendar={{ durationMinutes: 60 }}
        confirm={{
          confirmedSlot: null,
          pendingSlot: null,
          error: null,
          onConfirm: () => undefined,
        }}
      />,
    );

    // Assert
    assert.equal((html.match(/data-confirm-primary/g) ?? []).length, 1);
    assert.equal((html.match(/data-confirm-slot/g) ?? []).length, 2);
    assert.match(html, /この時間で確定/);
    assert.match(html, /id="best-slots"/);
  });

  it("does not offer confirm when the viewer is not the organizer", () => {
    // Arrange / Act — the demo renders this same card with no confirm prop
    const html = render(
      <ResultsOverview
        organizerTimezone="Asia/Tokyo"
        displaySlots={[display(first.slotKey)]}
        overlaps={[first]}
        bestSlots={[first]}
        responses={[{ displayName: "田中", answers: { [first.slotKey]: "yes" } }]}
        timezone="Asia/Tokyo"
        calendar={{ durationMinutes: 60 }}
      />,
    );

    // Assert
    assert.equal(html.includes("data-confirm-slot"), false);
    assert.equal(html.includes("この時間で確定"), false);
  });
});

describe("participant best times", () => {
  it("does not show confirm or calendar buttons before the organizer confirms", () => {
    // Arrange / Act
    const html = render(
      <BestSlotCalendarList
        slots={[
          {
            slotKey: "2026-10-28T18:00",
            score: 2,
            yesCount: 2,
            maybeCount: 0,
            everyoneCanAttend: true,
            everyoneYes: true,
          },
        ]}
        organizerTimezone="Asia/Tokyo"
        viewerTimezone="Asia/Tokyo"
        durationMinutes={60}
        awaitingConfirm
      />,
    );

    // Assert
    assert.match(html, /data-awaiting-confirm/);
    assert.equal(html.includes("data-confirm-slot"), false);
    assert.equal(html.includes("data-calendar"), false);
    assert.equal(html.includes("この時間で確定"), false);
  });
});
