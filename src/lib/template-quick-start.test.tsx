import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { CreateEventForm } from "@/app/[locale]/create/page";
import { HomePage } from "@/components/home-page";
import { createSeedFromPublicEvent } from "@/lib/create-prefill";
import type { Locale } from "@/lib/i18n/messages";
import { I18nProvider } from "@/lib/i18n/provider";
import { templateQuickStart } from "@/lib/template-chips";

const NOVEMBER = new Date("2026-11-20T03:00:00.000Z");
const JANUARY = new Date("2026-01-15T03:00:00.000Z");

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

function linkOpeningTag(html: string, placement: string): string {
  const marker = `data-cta-placement="${placement}"`;
  const at = html.indexOf(marker);
  assert.ok(at >= 0, placement);
  return html.slice(html.lastIndexOf("<a ", at), html.indexOf(">", at) + 1);
}

describe("home use-case chips", () => {
  it("lists November chips under the primary create button", () => {
    // Arrange
    const chips = templateQuickStart("ja", NOVEMBER);

    // Act
    const html = render(
      "ja",
      <HomePage
        templateChips={chips}
        preview={{
          title: "忘年会",
          when: "12/25–1/8 · 19:00–22:00",
          overlap: "3名が 12/25 20:00 に参加可能",
        }}
      />,
    );
    const createAt = html.indexOf('data-cta-placement="hero_create"');
    const chipAt = html.indexOf('data-cta-placement="template_chip_home"');
    const hero = linkOpeningTag(html, "hero_create");
    const first = linkOpeningTag(html, "template_chip_home");

    // Assert — the large green button stays first and the chip is only a pill
    assert.match(html, /12\/25–1\/8 · 19:00–22:00/);
    assert.equal(html.includes("9/10–9/12"), false);
    assert.match(html, /用途から/);
    assert.match(html, /候補日入り/);
    assert.match(html, /flex-nowrap/);
    assert.equal(html.includes("用途から始める"), false);
    assert.match(html, /無料で始める/);
    assert.match(hero, /href="\/create"/);
    assert.match(hero, /bg-emerald-600/);
    assert.equal(first.includes("bg-emerald-600"), false);
    assert.match(first, /bg-emerald-50/);
    assert.match(first, /href="\/create\?template=bonenkai"/);
    assert.match(first, /data-template="bonenkai"/);
    assert.match(html, />忘年会</);
    assert.match(html, /href="\/create\?template=shinnenkai"/);
    assert.equal(html.includes("template=kansogeikai"), false);
    assert.ok(createAt >= 0 && chipAt > createAt);
    assert.equal(html.split('data-cta-placement="template_chip_home"').length - 1, 6);
  });

  it("links the English November chips to holiday party and Friendsgiving", () => {
    // Arrange
    const chips = templateQuickStart("en", NOVEMBER);

    // Act
    const html = render("en", <HomePage englishSeason="holiday-party" templateChips={chips} />);

    // Assert — the hero still goes to a blank form
    assert.match(html, /Start for free/);
    assert.match(html, /Use cases/);
    assert.match(html, /Dates included/);
    assert.match(linkOpeningTag(html, "hero_create"), /href="\/en\/create"/);
    assert.match(linkOpeningTag(html, "template_chip_home"), /href="\/en\/create\?template=bonenkai"/);
    assert.match(html, /data-template="friendsgiving"/);
    assert.match(html, />Holiday party</);
    assert.match(html, />Friendsgiving</);
    assert.equal(html.includes("template=shinnenkai"), false);
    assert.equal(html.includes("template=kansogeikai"), false);
  });

  it("links the Korean January chips to 신년회 first", () => {
    // Arrange
    const chips = templateQuickStart("ko", JANUARY);

    // Act
    const html = render("ko", <HomePage templateChips={chips} />);
    const createAt = html.indexOf('data-cta-placement="hero_create"');
    const chipAt = html.indexOf('data-cta-placement="template_chip_home"');

    // Assert
    assert.match(html, /용도/);
    assert.match(html, /날짜 포함/);
    assert.equal(html.includes("용도부터 시작"), false);
    assert.match(linkOpeningTag(html, "hero_create"), /href="\/ko\/create"/);
    assert.match(html, /무료로 시작/);
    assert.match(linkOpeningTag(html, "template_chip_home"), /href="\/ko\/create\?template=shinnenkai"/);
    assert.match(html, />신년회</);
    assert.equal(html.includes("template=kansogeikai"), false);
    assert.equal(html.includes('href="/create?template='), false);
    assert.ok(createAt >= 0 && chipAt > createAt);
  });
});

describe("create form use-case chips", () => {
  it("shows November chips on a blank Japanese form and keeps internal on the link", () => {
    // Arrange / Act
    const html = render(
      "ja",
      <CreateEventForm search="internal=1" now={NOVEMBER} />,
    );

    // Assert
    assert.match(html, /用途から始める/);
    assert.match(html, /選ぶと、日程調整の候補日と時間が入ります。/);
    assert.equal(
      linkOpeningTag(html, "template_chip_create").includes("border-emerald-300 bg-emerald-50"),
      false,
    );
    assert.match(linkOpeningTag(html, "template_chip_create"), /bg-white/);
    assert.match(html, /data-template-quick-start="template_chip_create"/);
    assert.match(
      linkOpeningTag(html, "template_chip_create"),
      /href="\/create\?internal=1&amp;template=bonenkai"/,
    );
    assert.match(html, />忘年会</);
    assert.match(html, /id="title"[^>]*value=""/);
    assert.equal(html.split('data-cta-placement="template_chip_create"').length - 1, 6);
  });

  it("hides the chips and fills 忘年会 when the form opens with that template", () => {
    // Arrange / Act
    const html = render(
      "ja",
      <CreateEventForm search="template=bonenkai" now={NOVEMBER} />,
    );

    // Assert
    assert.equal(html.includes("template_chip_create"), false);
    assert.equal(html.includes("用途から始める"), false);
    assert.match(html, /value="忘年会"/);
    assert.match(html, /使い方ページの候補日と時間を入れています/);
    assert.match(html, /data-create-dates=""/);
  });

  it("shows Holiday party on a blank English form and hides it once a template is set", () => {
    // Arrange / Act
    const blank = render("en", <CreateEventForm search="" now={NOVEMBER} />);
    const filled = render("en", <CreateEventForm search="template=bonenkai" now={NOVEMBER} />);

    // Assert
    assert.match(blank, /Start from a use case/);
    assert.match(
      linkOpeningTag(blank, "template_chip_create"),
      /href="\/en\/create\?template=bonenkai"/,
    );
    assert.match(blank, />Holiday party</);
    assert.match(blank, />Friendsgiving</);
    assert.equal(filled.includes("template_chip_create"), false);
    assert.match(filled, /value="Holiday party"/);
  });

  it("hides the chips while editing and while copying an answered event", () => {
    // Arrange
    const seed = createSeedFromPublicEvent(
      {
        title: "定例",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "range",
        rangeStart: "2026-12-08",
        rangeEnd: "2026-12-10",
        timeStartMinutes: 600,
        timeEndMinutes: 1080,
        slotDurationMinutes: 60,
      },
      "ja",
    );
    assert.ok(seed);
    const edit = {
      title: "定例",
      organizerTimezone: "Asia/Tokyo",
      dateMode: "range" as const,
      rangeStart: "2026-12-01",
      rangeEnd: "2026-12-03",
      specificDays: [] as string[],
      specificDatetimes: [] as string[],
      fixedBlocks: [] as { date: string; startMinutes: number; endMinutes: number }[],
      timeStartMinutes: 600,
      timeEndMinutes: 1080,
      slotDurationMinutes: 60,
      answerCount: 0,
      answerMarks: [] as string[][],
      confirmedSlot: null,
      slotKeys: [] as string[],
      allowMaybe: true,
      hasMaybeAnswer: false,
      eventId: "abc",
      organizerKey: "secret",
      current: {
        organizerTimezone: "Asia/Tokyo",
        dateMode: "range" as const,
        rangeStart: "2026-12-01",
        rangeEnd: "2026-12-03",
        timeStart: 10,
        timeEnd: 18,
        timeStartMinutes: 600,
        timeEndMinutes: 1080,
        slotDurationMinutes: 60,
      },
    };

    // Act
    const copying = render(
      "ja",
      <CreateEventForm search="from=HiKaAFLmbW" seed={seed} now={NOVEMBER} />,
    );
    const editing = render("ja", <CreateEventForm edit={edit} now={NOVEMBER} />);

    // Assert
    assert.equal(copying.includes("template_chip_create"), false);
    assert.match(copying, /value="定例の続き"/);
    assert.equal(editing.includes("template_chip_create"), false);
    assert.equal(editing.includes("用途から始める"), false);
  });
});
