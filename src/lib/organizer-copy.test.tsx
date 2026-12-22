import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { CreateEventForm } from "@/app/[locale]/create/page";
import { CreatedPageClient } from "@/components/created-page-client";
import { ResultsPageClient } from "@/components/results-page-client";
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

function anchorContaining(html: string, text: string): string {
  const at = html.indexOf(text);
  assert.ok(at >= 0, text);
  const start = html.lastIndexOf("<a ", at);
  const end = html.indexOf("</a>", at);
  return html.slice(start, end);
}

describe("organizer copy link", () => {
  it("offers a new event from the created screen in every language without the organizer key", () => {
    // Arrange
    const secret = "organizer-secret-key";
    const cases = [
      { locale: "ja" as const, label: getMessages("ja").growth.organizerCopy, href: "/create?" },
      { locale: "en" as const, label: getMessages("en").growth.organizerCopy, href: "/en/create?" },
      { locale: "ko" as const, label: getMessages("ko").growth.organizerCopy, href: "/ko/create?" },
    ];

    for (const item of cases) {
      // Act
      const html = render(
        item.locale,
        <CreatedPageClient
          eventId="abc"
          organizerKey={secret}
          initialTitle="漫才Lovers"
        />,
      );
      const link = anchorContaining(html, item.label);

      // Assert — the green share button stays primary; this link does not carry the key
      assert.match(link, /data-cta-placement="organizer_copy"/);
      assert.match(link, /utm_source=event/);
      assert.match(link, /utm_medium=organizer_copy/);
      assert.match(link, /from=abc/);
      assert.match(link, new RegExp(`href="${item.href.replace("?", "\\?")}`));
      assert.match(link, /underline/);
      assert.equal(link.includes("min-h-12"), false);
      assert.equal(link.includes("bg-emerald-600"), false);
      assert.equal(link.includes(secret), false);
      assert.equal(link.includes("key="), false);
      assert.equal(link.includes("organizer_key"), false);
      assert.equal(item.label.length > 0, true);
    }

    assert.equal(getMessages("en").growth.organizerCopy, "Create a new one from this");
    assert.equal(getMessages("ja").growth.organizerCopy, "この予定をもとに新しく作る");
    assert.equal(getMessages("ko").growth.organizerCopy, "이 일정을 바탕으로 새로 만들기");
  });

  it("returns to results from the edit screen and does not offer a new event", () => {
    // Arrange
    const secret = "organizer-secret-key";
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
      organizerKey: secret,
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
    const html = render("ja", <CreateEventForm edit={edit} />);

    // Assert — editing keeps the share link. A new event is not offered here.
    assert.equal(html.includes("この予定をもとに新しく作る"), false);
    assert.equal(html.includes("data-create-candidate-ready"), false);
    assert.match(html, /結果ページへ戻る/);
    assert.match(html, /\/e\/evtPublic1\/results\?key=/);
    assert.equal(html.includes("data-cta-placement=\"organizer_copy\""), false);
  });

  it("offers a new event from the results screen without the organizer key", () => {
    // Arrange
    const secret = "organizer-secret-key";

    // Act
    const html = render(
      "ja",
      <ResultsPageClient
        eventId="abc"
        organizerKey={secret}
        initialData={{
          event: {
            id: "abc",
            title: "漫才Lovers#3",
            organizerTimezone: "Asia/Tokyo",
            dateMode: "range",
            legacyHourly: false,
            windowStart: 18,
            windowEnd: 21,
            slotKeys: [],
            slotDurationMinutes: 60,
            confirmedSlot: null,
            addedAtBySlot: {},
            fixedBlocks: [],
            allowMaybe: true,
          },
          responseCount: 0,
          responses: [],
          overlaps: [],
          bestSlots: [],
        }}
      />,
    );
    const link = anchorContaining(html, "この予定をもとに新しく作る");

    // Assert — the answer link stays free of the key, and so does this copy link
    assert.match(link, /data-cta-placement="organizer_copy"/);
    assert.match(
      link,
      /href="\/create\?utm_source=event&amp;utm_medium=organizer_copy&amp;from=abc"/,
    );
    assert.equal(link.includes(secret), false);
    assert.equal(link.includes("key="), false);
    assert.equal(link.includes("bg-emerald-600"), false);
    assert.match(html, /設定を直す/);
    const edit = html.match(/<a[^>]*>設定を直す<\/a>/);
    assert.match(edit?.[0] ?? "", /underline/);
    assert.equal(html.includes("候補を追加・削除"), false);
    assert.equal(html.includes("data-confirm-sticky"), false);
  });
});
