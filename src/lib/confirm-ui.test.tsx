import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BestSlotCalendarList } from "@/components/best-slot-calendar-list";
import { ConfirmedSchedule } from "@/components/confirmed-schedule";
import { CreatedPageClient } from "@/components/created-page-client";
import { ResultsPageClient } from "@/components/results-page-client";
import { ZeroAnswerNudge } from "@/components/zero-answer-nudge";
import { showsHorizontalScrollHint } from "@/components/horizontal-scroll";
import { AvailabilityGrid } from "@/components/availability-grid";
import { ResultsHeatmap } from "@/components/results-heatmap";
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

function anchorContaining(html: string, text: string): string {
  const at = html.indexOf(text);
  assert.ok(at >= 0, text);
  const start = html.lastIndexOf("<a ", at);
  const end = html.indexOf("</a>", at);
  return html.slice(start, end);
}

describe("one recommendation card", () => {
  function data(input: {
    bestSlots: SlotOverlap[];
    confirmedSlot?: string | null;
    dateMode?: string;
    responseCount?: number;
    allowMaybe?: boolean;
    fixed?: boolean;
  }) {
    const keys = input.bestSlots.map((item) => item.slotKey);
    return {
      event: {
        id: "abc",
        title: "定例",
        organizerTimezone: "Asia/Tokyo",
        dateMode: input.fixed ? "fixed" : (input.dateMode ?? "datetimes"),
        legacyHourly: false,
        windowStart: null,
        windowEnd: null,
        slotKeys: keys,
        slotDurationMinutes: 60,
        confirmedSlot: input.confirmedSlot ?? null,
        addedAtBySlot: {},
        fixedBlocks: input.fixed
          ? [{ date: "2026-12-05", startMinutes: 540, endMinutes: 660, slotKey: "2026-12-05T09:00" }]
          : [],
        allowMaybe: input.allowMaybe !== false,
      },
      responseCount: input.responseCount ?? input.bestSlots.length,
      responses: [{ displayName: "田中", answers: { [keys[0] ?? "2026-12-05T09:00"]: "yes" as const }, createdAt: "2026-11-01T00:00:00.000Z" }],
      overlaps: input.fixed
        ? [{ ...slot("2026-12-05T09:00", 1), yesNames: ["出欠の佐藤"] }]
        : input.bestSlots,
      bestSlots: input.bestSlots,
    };
  }

  it("puts the best time and confirm on one card, without a second heading", () => {
    // Arrange
    const first = slot("2026-10-28T18:00", 2);
    const second = slot("2026-10-28T20:00", 1);

    // Act
    const html = render(
      <ResultsPageClient eventId="abc" organizerKey="secret" initialData={data({ bestSlots: [first, second] })} />,
    );

    // Assert — one list, the unique best is the primary confirm, the old hero is gone
    assert.equal((html.match(/id="best-slots"/g) ?? []).length, 1);
    assert.equal((html.match(/おすすめの時間帯/g) ?? []).length, 1);
    assert.equal(html.includes("いちばん重なる時間"), false);
    assert.equal(html.includes("ほかの時間を見る"), false);
    assert.equal(html.includes("別の時間にするときは"), false);
    assert.equal(html.includes("data-confirm-next"), false);
    assert.match(html, /確定すると、LINEに貼れる文面が出ます/);
    assert.equal((html.match(/data-confirm-primary/g) ?? []).length, 1);
    assert.match(html, /data-confirm-slot="2026-10-28T18:00"/);
    assert.match(html, /data-confirm-slot="2026-10-28T20:00"/);
    assert.match(html, /ヒートマップ/);
    assert.equal(html.includes("data-confirm-sticky"), false);
  });

  it("keeps tied days as equal confirm buttons", () => {
    // Arrange
    const dec8 = slot("2026-12-08T10:00", 1);
    const dec10 = slot("2026-12-10T10:00", 1);

    // Act
    const html = render(
      <ResultsPageClient eventId="abc" organizerKey="secret" initialData={data({ bestSlots: [dec8, dec10] })} />,
    );

    // Assert
    assert.equal((html.match(/data-confirm-primary/g) ?? []).length, 0);
    assert.equal((html.match(/data-confirm-slot/g) ?? []).length, 2);
    assert.match(html, /data-confirm-slot="2026-12-08T10:00"/);
    assert.match(html, /data-confirm-slot="2026-12-10T10:00"/);
    assert.equal((html.match(/id="best-slots"/g) ?? []).length, 1);
  });

  it("keeps clear and calendar under the confirmed row, without a second time card", () => {
    // Arrange
    const chosen = slot("2026-10-28T18:00", 2);
    const other = slot("2026-10-28T20:00", 1);

    // Act
    const html = render(
      <ResultsPageClient
        eventId="abc"
        organizerKey="secret"
        initialData={data({ bestSlots: [chosen, other], confirmedSlot: chosen.slotKey })}
      />,
    );

    // Assert
    assert.equal((html.match(/id="best-slots"/g) ?? []).length, 1);
    assert.match(html, /data-confirmed-banner/);
    assert.match(html, /data-confirmed-state/);
    assert.match(html, /確定済み/);
    assert.match(html, /確定を解除/);
    assert.match(html, /この時間に変更/);
    assert.match(html, /data-calendar="google"/);
    assert.match(html, /data-calendar="ics"/);
    assert.match(html, /data-slot-key="2026-10-28T18:00"/);
    assert.match(html, /参加者に知らせる/);
    assert.equal(html.includes("確定した日程"), false);
    assert.equal(html.includes("ページ上部"), false);
    assert.equal(html.includes("確定すると、LINEに貼れる文面が出ます"), false);
    assert.equal(html.includes("data-confirmed-label"), false);
    const bannerAt = html.indexOf("data-confirmed-banner");
    const cardAt = html.indexOf('id="best-slots"');
    assert.ok(cardAt >= 0 && bannerAt > cardAt);
  });

  it("shows the nudge and no confirm card when nobody has answered", () => {
    // Arrange / Act
    const html = render(
      <ResultsPageClient eventId="abc" organizerKey="secret" initialData={data({ bestSlots: [], responseCount: 0 })} />,
    );

    // Assert
    assert.match(html, /data-zero-answer-nudge/);
    assert.equal(html.includes("id=\"best-slots\""), false);
    assert.equal(html.includes("この時間で確定"), false);
    assert.equal(html.includes("おすすめの時間帯"), false);
  });

  it("keeps 14 days on one heatmap and pages the 15th day by week", () => {
    // Arrange — one clock per day, from Friday 2026-12-11
    const keysFor = (count: number) =>
      Array.from({ length: count }, (_, index) => {
        const date = new Date(Date.UTC(2026, 11, 11 + index));
        const month = String(date.getUTCMonth() + 1).padStart(2, "0");
        const day = String(date.getUTCDate()).padStart(2, "0");
        return `${date.getUTCFullYear()}-${month}-${day}T10:00`;
      });
    const payload = (count: number) => {
      const slotKeys = keysFor(count);
      const best = slot(slotKeys[0] ?? "2026-12-11T10:00", 1);
      return {
        event: {
          id: "abc",
          title: "[test] long",
          organizerTimezone: "Asia/Tokyo",
          dateMode: "range",
          legacyHourly: false,
          windowStart: 420,
          windowEnd: 1440,
          slotKeys,
          slotDurationMinutes: 60,
          confirmedSlot: null,
          addedAtBySlot: {},
          fixedBlocks: [],
          allowMaybe: true,
        },
        responseCount: 1,
        responses: [
          {
            displayName: "田中",
            answers: { [best.slotKey]: "yes" as const },
            createdAt: "2026-12-01T00:00:00.000Z",
          },
        ],
        overlaps: [best],
        bestSlots: [best],
      };
    };

    // Act
    const twoWeeks = render(
      <ResultsPageClient eventId="abc" organizerKey="secret" initialData={payload(14)} />,
    );
    const longer = render(
      <ResultsPageClient eventId="abc" organizerKey="secret" initialData={payload(15)} />,
    );

    // Assert — 14 columns stay, and day 15 does not mount the whole range
    assert.equal(twoWeeks.includes("data-slot-week-pager"), false);
    assert.equal(twoWeeks.includes("data-show-week"), false);
    assert.equal((twoWeeks.match(/data-slot-column/g) ?? []).length, 14);
    assert.match(longer, /data-slot-week-pager/);
    assert.match(longer, /data-show-week="2026-12-11T10:00"/);
    assert.match(longer, /この週を表示/);
    const pagedColumns = (longer.match(/data-slot-column/g) ?? []).length;
    assert.ok(pagedColumns > 0 && pagedColumns < 15, String(pagedColumns));
  });

  it("shows attendance counts and no confirm button for a decided time", () => {
    // Arrange / Act
    const html = render(
      <ResultsPageClient eventId="abc" organizerKey="secret" initialData={data({ bestSlots: [], fixed: true, responseCount: 1 })} />,
    );

    // Assert
    assert.match(html, /出欠の佐藤/);
    assert.match(html, /参加/);
    assert.equal(html.includes("この時間で確定"), false);
    assert.equal(html.includes("おすすめの時間帯"), false);
    assert.equal(html.includes("id=\"best-slots\""), false);
    assert.match(html, /data-calendar-emphasis="primary"/);
  });

  it("wraps the organizer share URL so the whole address stays visible", () => {
    // Arrange / Act
    const html = render(
      <ResultsPageClient
        eventId="abc"
        organizerKey="secret"
        initialData={data({ bestSlots: [slot("2026-10-28T18:00", 1)], responseCount: 1 })}
      />,
    );

    // Assert
    assert.match(html, /data-share-url=""/);
    assert.match(html, /break-all/);
    assert.equal(html.includes("truncate"), false);
  });

  it("labels yes-only results without a maybe score", () => {
    // Arrange
    const only = slot("2026-10-28T18:00", 1);

    // Act
    const html = render(
      <ResultsPageClient
        eventId="abc"
        organizerKey="secret"
        initialData={data({ bestSlots: [only], allowMaybe: false })}
      />,
    );

    // Assert
    assert.match(html, /○だけで重なりを集計しています/);
    assert.match(html, /スコア 1（○1）/);
    assert.equal(html.includes("たぶん0"), false);
  });

  it("names Best times once in English and once in Korean", () => {
    // Arrange
    const only = slot("2026-10-28T18:00", 2);
    const initialData = data({ bestSlots: [only] });

    // Act
    const en = renderToStaticMarkup(
      <I18nProvider locale="en">
        <ResultsPageClient eventId="abc" organizerKey="secret" initialData={initialData} />
      </I18nProvider>,
    );
    const ko = renderToStaticMarkup(
      <I18nProvider locale="ko">
        <ResultsPageClient eventId="abc" organizerKey="secret" initialData={initialData} />
      </I18nProvider>,
    );

    // Assert
    assert.equal((en.match(/Best times/g) ?? []).length, 1);
    assert.equal(en.includes("Best overlap"), false);
    assert.match(en, /Confirm this time/);
    assert.equal(en.includes("See the other times"), false);
    assert.equal((ko.match(/가장 많이 겹치는 시간/g) ?? []).length, 1);
    assert.match(ko, /이 시간으로 확정/);
    assert.equal(ko.includes("다른 시간 보기"), false);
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
    assert.match(html, /s=confirm-copy/);
    assert.equal(html.includes("utm_source="), false);
    assert.equal(html.includes("utm_medium="), false);
    assert.match(html, /data-track="confirm_share_copy"/);
    assert.equal((html.match(/data-track="confirm_share_copy"/g) ?? []).length, 1);
    // LINE and X record share_click. The decided-time paste does not.
    assert.equal((html.match(/data-track="share_click"/g) ?? []).length, 2);
    assert.match(html, /data-share-channel="line"/);
    assert.match(html, /data-share-channel="x"/);
    assert.match(html, /data-share-placement="confirm"/);
    assert.equal(html.includes('data-share-channel="copy"'), false);
    assert.match(html, /data-calendar-emphasis="primary"/);
    assert.match(html, /data-calendar="google"/);
    assert.match(html, /data-calendar="ics"/);
    assert.match(html, /確定を解除/);
    assert.match(html, /確定した日程/);
    assert.match(html, /data-confirmed-label/);
    assert.equal(html.includes("s=copy"), false);
    assert.equal(html.includes("メールを送りました"), false);
    const copyAt = html.indexOf('data-track="confirm_share_copy"');
    const lineAt = html.indexOf("LINEで送る");
    assert.ok(copyAt >= 0 && lineAt > copyAt);
  });

  it("writes the merged span into the decided-time message", () => {
    // Arrange / Act — confirm stores 18:00, and the two hours are one block
    const html = render(
      <ConfirmedSchedule
        title="定例"
        slotKey="2026-10-28T18:00"
        organizerTimezone="Asia/Tokyo"
        viewerTimezone="Asia/Tokyo"
        durationMinutes={120}
        eventId="evtConfirm1"
        eventUrl="https://autoki.app/e/evtConfirm1"
        tellParticipants={{ path: "/e/evtConfirm1" }}
      />,
    );

    // Assert
    assert.match(html, /18:00–20:00/);
    assert.equal(html.includes("18:00–19:00"), false);
  });

  it("drops the repeated time when the recommendation card already shows it", () => {
    // Arrange / Act
    const html = render(
      <ConfirmedSchedule
        embedded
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

    // Assert — calendar and clear stay; the title and the standalone clock do not
    assert.match(html, /data-confirmed-banner/);
    assert.match(html, /確定を解除/);
    assert.match(html, /data-calendar="google"/);
    assert.match(html, /data-calendar="ics"/);
    assert.match(html, /18:00/);
    assert.equal(html.includes("確定した日程"), false);
    assert.equal(html.includes("data-confirmed-label"), false);
    assert.equal(html.includes("<h3"), false);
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
    assert.match(html, /data-calendar-emphasis="primary"/);
    assert.match(html, /data-calendar="google"/);
    assert.match(html, /data-calendar="ics"/);
    assert.equal(html.includes("data-track=\"confirm_share_copy\""), false);
    assert.match(html, /bg-emerald-600/);
  });
});

describe("zero answer nudge", () => {
  it("shows the Japanese prompt and an answer link without the organizer key", () => {
    // Arrange — the results address carries the secret. The nudge must not.
    const secret = "organizer-secret-key";
    const resultsUrl = `/e/abc/results?key=${secret}`;

    // Act
    const html = render(
      <ZeroAnswerNudge path={resultsUrl} title="内部確認" intent="schedule" />,
    );

    // Assert
    assert.equal(resultsUrl.includes(secret), true);
    assert.match(html, /data-zero-answer-nudge/);
    assert.match(html, /まだ回答がありません。回答用リンクをグループに送りましょう/);
    assert.match(html, /LINEで送る/);
    assert.match(html, /Xで送る/);
    assert.match(html, /\/e\/abc\?s=copy/);
    assert.match(html, /data-share-placement="results"/);
    assert.match(html, /data-share-channel="copy"/);
    assert.match(html, /data-share-channel="line"/);
    assert.equal(html.includes(secret), false);
    assert.equal(html.includes("key="), false);
    assert.equal(html.includes("/results"), false);
  });

  it("shows the English prompt and an English answer link", () => {
    // Arrange
    const secret = "organizer-secret-key";

    // Act
    const html = renderToStaticMarkup(
      <I18nProvider locale="en">
        <ZeroAnswerNudge
          path={`/en/e/abc/results?key=${secret}`}
          title="Internal check"
          intent="schedule"
        />
      </I18nProvider>,
    );

    // Assert
    assert.match(html, /No answers yet\. Send the answer link to the group\./);
    assert.match(html, /Share on LINE/);
    assert.match(html, /\/en\/e\/abc\?s=copy/);
    assert.equal(html.includes(secret), false);
    assert.equal(html.includes("/results"), false);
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

  it("keeps two days with the same score as equal confirm buttons", () => {
    // Arrange
    const dec8 = slot("2026-12-08T10:00", 1);
    const dec10 = slot("2026-12-10T10:00", 1);

    // Act
    const html = render(
      <ResultsOverview
        organizerTimezone="Asia/Tokyo"
        displaySlots={[display(dec8.slotKey), display(dec10.slotKey)]}
        overlaps={[dec8, dec10]}
        bestSlots={[dec8, dec10]}
        responses={[{ displayName: "田中", answers: { [dec8.slotKey]: "yes", [dec10.slotKey]: "yes" } }]}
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

    // Assert — neither day is promoted, and the label says 1 of 1
    assert.equal((html.match(/data-confirm-primary/g) ?? []).length, 0);
    assert.equal((html.match(/data-confirm-slot/g) ?? []).length, 2);
    assert.match(html, /data-confirm-slot="2026-12-08T10:00"/);
    assert.match(html, /data-confirm-slot="2026-12-10T10:00"/);
    assert.match(html, /全員参加可（1人中1人）/);
  });

  it("shows one 18:00–20:00 row when the same people can make both hours", () => {
    // Arrange
    const ten = slot("2026-10-28T18:00", 2);
    const eleven = slot("2026-10-28T19:00", 2);

    // Act
    const html = render(
      <ResultsOverview
        organizerTimezone="Asia/Tokyo"
        displaySlots={[display(ten.slotKey), display(eleven.slotKey)]}
        overlaps={[ten, eleven]}
        bestSlots={[ten, eleven]}
        responses={[{ displayName: "田中", answers: { [ten.slotKey]: "yes", [eleven.slotKey]: "yes" } }]}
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

    // Assert — one band, still the primary confirm, not two cards
    assert.match(html, /18:00–20:00/);
    assert.equal((html.match(/data-confirm-slot/g) ?? []).length, 1);
    assert.equal((html.match(/data-confirm-primary/g) ?? []).length, 1);
  });

  it("keeps the lead time in the same card as the other time", () => {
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
          error: "確定できませんでした。もう一度お試しください。",
          onConfirm: () => undefined,
        }}
      />,
    );

    // Assert — both hours stay, and the hint that pointed at a second card is gone
    assert.equal((html.match(/id="best-slots"/g) ?? []).length, 1);
    assert.equal((html.match(/data-confirm-primary/g) ?? []).length, 1);
    assert.match(html, /data-confirm-slot="2026-10-28T18:00"/);
    assert.match(html, /data-confirm-slot="2026-10-28T19:00"/);
    assert.match(html, /確定すると、LINEに貼れる文面が出ます/);
    assert.match(html, /確定できませんでした。もう一度お試しください。/);
    assert.equal(html.includes("別の時間にするときは"), false);
    assert.equal(html.includes("いちばん重なる時間"), false);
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

  it("names a candidate nobody has answered and counts one yes out of one person", () => {
    // Arrange / Act
    const html = render(
      <BestSlotCalendarList
        slots={[
          {
            slotKey: "2026-12-08T10:00",
            score: 1,
            yesCount: 1,
            maybeCount: 0,
            everyoneCanAttend: true,
            everyoneYes: true,
            responseCount: 1,
          },
        ]}
        untouchedSlotKeys={["2026-12-14T10:00"]}
        organizerTimezone="Asia/Tokyo"
        viewerTimezone="Asia/Tokyo"
        durationMinutes={60}
        awaitingConfirm
      />,
    );

    // Assert
    assert.match(html, /全員参加可（1人中1人）/);
    assert.match(html, /data-untouched-candidates/);
    assert.match(html, /まだ誰も答えていない候補:/);
    assert.equal(html.includes("data-untouched-summary"), false);
    assert.match(html, /12月14日/);
  });

  it("counts untouched times instead of listing them on a long poll", () => {
    // Arrange / Act
    const html = render(
      <BestSlotCalendarList
        slots={[]}
        untouchedSlotKeys={["2026-12-11T10:00", "2026-12-18T15:00"]}
        organizerTimezone="Asia/Tokyo"
        viewerTimezone="Asia/Tokyo"
        durationMinutes={60}
        summarizeUntouched
        awaitingConfirm
      />,
    );

    // Assert
    assert.match(html, /data-untouched-summary/);
    assert.match(html, /まだ誰も答えていない候補が 2 件あります/);
    assert.equal(html.includes("12月11日"), false);
  });
});

function toneTag(html: string, tone: string): string {
  const marker = `data-recommendation-tone="${tone}"`;
  const at = html.indexOf(marker);
  assert.ok(at >= 0, tone);
  return html.slice(html.lastIndexOf("<div", at), html.indexOf(">", at));
}

describe("recommendation colors", () => {
  it("paints all-yes green and a たぶん row amber", () => {
    // Arrange
    const allYes = slot("2026-10-28T18:00", 1);
    const maybe = {
      ...slot("2026-10-28T19:00", 0.5),
      yesCount: 0,
      maybeCount: 1,
      everyoneYes: false,
      everyoneCanAttend: true,
      yesNames: [],
      maybeNames: ["田中"],
      names: ["田中"],
    };

    // Act
    const html = render(
      <ResultsOverview
        organizerTimezone="Asia/Tokyo"
        displaySlots={[display(allYes.slotKey), display(maybe.slotKey)]}
        overlaps={[allYes, maybe]}
        bestSlots={[allYes, maybe]}
        responses={[{ displayName: "田中", answers: { [allYes.slotKey]: "yes", [maybe.slotKey]: "maybe" } }]}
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

    // Assert — the stronger option is the brand green; たぶん is secondary
    assert.match(toneTag(html, "all-yes"), /bg-emerald-100/);
    assert.equal(toneTag(html, "all-yes").includes("bg-amber-50"), false);
    assert.match(toneTag(html, "maybe"), /bg-amber-50/);
    assert.equal(toneTag(html, "maybe").includes("bg-emerald-100"), false);
    assert.match(html, /たぶん含む/);
  });

  it("labels a confirmed time 確定済み instead of a disabled button", () => {
    // Arrange
    // 19:00 would merge into the 18:00 row, so the change button would vanish.
    const chosen = slot("2026-10-28T18:00", 1);
    const other = slot("2026-10-28T21:00", 1);

    // Act
    const html = render(
      <ResultsOverview
        organizerTimezone="Asia/Tokyo"
        displaySlots={[display(chosen.slotKey), display(other.slotKey)]}
        overlaps={[chosen, other]}
        bestSlots={[chosen, other]}
        responses={[{ displayName: "田中", answers: { [chosen.slotKey]: "yes" } }]}
        timezone="Asia/Tokyo"
        calendar={{ durationMinutes: 60 }}
        confirm={{
          confirmedSlot: chosen.slotKey,
          pendingSlot: null,
          error: null,
          onConfirm: () => undefined,
        }}
      />,
    );

    // Assert — a badge, not a green button that looks clickable
    assert.match(html, /<p[^>]*data-confirmed-state/);
    assert.match(html, /確定済み/);
    assert.equal(/<button[^>]*>確定済み<\/button>/.test(html), false);
    assert.match(html, /この時間に変更/);
    assert.equal(html.includes("この時間で確定"), false);
    assert.equal(html.includes("ページ上部"), false);
    assert.equal((html.match(/id="best-slots"/g) ?? []).length, 1);
    // Tailwind's disabled: variant is not a disabled control.
    assert.equal(html.includes("disabled="), false);
  });
});

describe("heatmap outline", () => {
  it("outlines only the cell where every answer is yes", () => {
    // Arrange
    const allYes = slot("2026-10-28T10:00", 1);
    const maybe = {
      ...slot("2026-10-29T10:00", 0.5),
      yesCount: 0,
      maybeCount: 1,
      everyoneYes: false,
      everyoneCanAttend: true,
      yesNames: [],
      maybeNames: ["田中"],
      names: ["田中"],
    };

    // Act
    const html = renderToStaticMarkup(
      <ResultsHeatmap
        displaySlots={[
          { ...display(allYes.slotKey), viewerDate: "2026-10-28", viewerTime: "10:00" },
          { ...display(maybe.slotKey), viewerDate: "2026-10-29", viewerTime: "10:00" },
        ]}
        overlaps={[allYes, maybe]}
        locale="ja"
        everyoneYesLabel="全員参加可"
        everyoneMaybeLabel="たぶん含む"
        scrollHint="横にスクロール"
      />,
    );

    // Assert
    assert.equal((html.match(/data-heatmap-outline="all-yes"/g) ?? []).length, 1);
    assert.match(html, /たぶん含む/);
    assert.match(html, /bg-amber-100/);
    assert.equal(html.includes("ring-amber-400"), false);
  });

  it("shows a dash on a cell nobody answered and keeps the counts where someone did", () => {
    // Arrange
    const answered = { ...slot("2026-10-28T10:00", 1), yesCount: 1, maybeCount: 1 };
    const emptyKey = "2026-10-29T10:00";

    // Act
    const html = renderToStaticMarkup(
      <ResultsHeatmap
        displaySlots={[
          { ...display(answered.slotKey), viewerDate: "2026-10-28", viewerTime: "10:00" },
          { ...display(emptyKey), viewerDate: "2026-10-29", viewerTime: "10:00" },
        ]}
        overlaps={[answered]}
        locale="ja"
        everyoneYesLabel="全員参加可"
        everyoneMaybeLabel="たぶん含む"
        scrollHint="横にスクロール"
      />,
    );

    // Assert
    assert.match(html, /○1/);
    assert.match(html, /△1/);
    assert.match(html, /—/);
    assert.equal(html.includes("○0"), false);
    assert.equal(html.includes("△0"), false);
  });
});

describe("created page actions", () => {
  it("makes copy the primary button and keeps edit settings quiet", () => {
    // Arrange / Act
    const schedule = render(
      <CreatedPageClient
        eventId="abc"
        organizerKey="secret"
        initialIntent="schedule"
        initialTitle="定例"
      />,
    );
    const attendance = render(
      <CreatedPageClient
        eventId="abc"
        organizerKey="secret"
        initialIntent="fixed"
        initialTitle="出欠"
      />,
    );

    // Assert — the share copy is the green button; edit settings is an outline link
    for (const html of [schedule, attendance]) {
      const edit = html.match(/<a[^>]*>設定を直す<\/a>/);
      assert.ok(edit);
      assert.match(edit[0], /underline/);
      assert.equal(edit[0].includes("bg-emerald-600"), false);
      assert.equal(edit[0].includes("border-slate-200"), false);
      assert.match(html, /s=copy/);
      assert.match(html, /data-invite-url=""/);
      assert.match(html, /break-all/);
      assert.equal(html.includes("truncate"), false);
      assert.match(html, /必ず保存してください/);
      assert.equal(html.includes("復元できません"), false);
      const inviteAt = html.indexOf("data-invite-url");
      const resultsAt = html.indexOf("data-results-url");
      const editAt = html.indexOf(">設定を直す<");
      assert.ok(inviteAt >= 0 && inviteAt < resultsAt && resultsAt < editAt);
      const copyFromThis = anchorContaining(html, "この予定をもとに新しく作る");
      assert.match(copyFromThis, /utm_source=event/);
      assert.match(copyFromThis, /utm_medium=organizer_copy/);
      assert.match(copyFromThis, /from=abc/);
      assert.equal(copyFromThis.includes("secret"), false);
      assert.equal(copyFromThis.includes("key="), false);
      assert.equal(copyFromThis.includes("bg-emerald-600"), false);
      assert.match(copyFromThis, /underline/);
      assert.equal(copyFromThis.includes("min-h-12"), false);
      const shareAt = html.indexOf("data-share-url");
      const shareChunk = html.slice(shareAt, resultsAt);
      assert.ok(shareAt >= 0);
      assert.match(shareChunk, /s=copy/);
      assert.equal(shareChunk.includes("utm_"), false);
      assert.match(html.slice(shareAt, resultsAt), /bg-emerald-600/);
      assert.match(html.slice(resultsAt, editAt), /bg-slate-100/);
      assert.match(html, /results\?key=secret/);
    }
  });
});

describe("answer grid width", () => {
  it("keeps every day column wide enough to scroll instead of squeezing the clock", () => {
    // Arrange
    const days = ["2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20"];
    const slots = (count: number) =>
      days.slice(0, count).map((day) => ({
        slotKey: `${day}T18:00`,
        organizerLabel: `${day} 18:00`,
        viewerLabel: `${day} 18:00`,
        viewerDate: day,
        viewerTime: "18:00",
      }));
    const labels = { yes: "行ける", maybe: "たぶん", no: "不可", unanswered: "未回答" };

    // Act
    const three = renderToStaticMarkup(
      <AvailabilityGrid
        displaySlots={slots(3)}
        answers={{}}
        locale="ja"
        labels={labels}
        scrollHint="横にスクロール"
        onChange={() => undefined}
      />,
    );
    const four = renderToStaticMarkup(
      <AvailabilityGrid
        displaySlots={slots(4)}
        answers={{}}
        locale="ja"
        labels={labels}
        scrollHint="横にスクロール"
        onChange={() => undefined}
      />,
    );
    const five = renderToStaticMarkup(
      <AvailabilityGrid
        displaySlots={slots(5)}
        answers={{}}
        locale="ja"
        labels={labels}
        scrollHint="横にスクロール"
        onChange={() => undefined}
      />,
    );

    // Assert — 14px clocks stay one line, so even three days keep a floor and can scroll
    for (const markup of [three, four, five]) {
      assert.match(markup, /min-w-max/);
      assert.match(markup, /min-w-\[7rem\]/);
      assert.match(markup, /overflow-x-auto/);
      assert.equal(markup.includes("table-fixed"), false);
    }
  });
});

describe("attendance share steps", () => {
  it("tells the organizer to check who is attending instead of confirming a time", () => {
    // Arrange / Act
    const ja = render(
      <CreatedPageClient
        eventId="abc"
        organizerKey="secret"
        initialIntent="fixed"
        initialTitle="出欠"
      />,
    );
    const en = renderToStaticMarkup(
      <I18nProvider locale="en">
        <CreatedPageClient
          eventId="abc"
          organizerKey="secret"
          initialIntent="fixed"
          initialTitle="Attendance"
        />
      </I18nProvider>,
    );

    // Assert
    assert.match(ja, /誰が参加するか確認する/);
    assert.equal(ja.includes("重なる時間を確定する"), false);
    assert.match(en, /see who&#x27;s attending|see who's attending/);
    assert.equal(en.includes("confirm the time"), false);
  });
});

describe("horizontal scroll hint", () => {
  it("asks to scroll only when a column is actually past the edge", () => {
    // Arrange / Act / Assert
    assert.equal(showsHorizontalScrollHint(480, 360), true);
    assert.equal(showsHorizontalScrollHint(360, 360), false);
    assert.equal(showsHorizontalScrollHint(361, 360), false);
  });
});
