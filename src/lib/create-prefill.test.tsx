import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { CreateEventForm } from "@/app/[locale]/create/page";
import {
  createSeedFromPublicEvent,
  followUpTitle,
  parseCreatePrefill,
  seedKeepingUpcomingDays,
} from "@/lib/create-prefill";
import { ja } from "@/lib/i18n/messages";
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

function renderForm(node: ReactNode): string {
  return renderToStaticMarkup(
    <AppRouterContext.Provider value={router as never}>
      <I18nProvider locale="ja">{node}</I18nProvider>
    </AppRouterContext.Provider>,
  );
}

function selectValue(html: string, id: string): string | null {
  const start = html.indexOf(`id="${id}"`);
  if (start < 0) return null;
  const next = html.indexOf("<select", start + 1);
  const chunk = html.slice(start, next === -1 ? undefined : next);
  const match = /<option value="(\d+)" selected="">/.exec(chunk);
  return match?.[1] ?? null;
}

const webinar = {
  title: "１２月８日ウェビナー打ち合わせ",
  organizerTimezone: "Asia/Tokyo",
  dateMode: "range",
  rangeStart: "2026-12-08",
  rangeEnd: "2026-12-10",
  timeStartMinutes: 10 * 60,
  timeEndMinutes: 18 * 60,
  slotDurationMinutes: 30,
  organizerKey: "secret-key",
  organizer_key: "secret-key",
};

describe("source event prefill", () => {
  it("accepts a public from id and drops anything that is not one", () => {
    // Arrange / Act / Assert
    assert.equal(parseCreatePrefill("?from=HiKaAFLmbW").from, "HiKaAFLmbW");
    assert.equal(parseCreatePrefill("from=abc_DEF-1").from, "abc_DEF-1");
    assert.equal(parseCreatePrefill("?from=not an id").from, null);
    assert.equal(parseCreatePrefill("?from=../secret").from, null);
    assert.equal(parseCreatePrefill("?from=").from, null);
    assert.equal(parseCreatePrefill(`?from=${"a".repeat(33)}`).from, null);
    assert.equal(parseCreatePrefill("?from=has.dot").from, null);
  });

  it("names a follow-up once, in the create page language", () => {
    // Arrange / Act / Assert
    assert.equal(
      followUpTitle("１２月８日ウェビナー打ち合わせ", "ja"),
      "１２月８日ウェビナー打ち合わせの続き",
    );
    assert.equal(followUpTitle("定例の続き", "ja"), "定例の続き");
    assert.equal(followUpTitle("続き", "ja"), "続き");
    assert.equal(
      followUpTitle("１２月８日ウェビナー打ち合わせ（続き）", "ja"),
      "１２月８日ウェビナー打ち合わせ（続き）",
    );
    assert.equal(followUpTitle("Weekly sync", "en"), "Follow-up: Weekly sync");
    assert.equal(followUpTitle("Follow-up: Weekly sync", "en"), "Follow-up: Weekly sync");
    assert.equal(followUpTitle("follow-up: Weekly sync", "en"), "follow-up: Weekly sync");
  });

  it("copies title, dates, and the time window, and leaves the organizer key out", () => {
    // Arrange / Act
    const seed = createSeedFromPublicEvent(webinar, "ja");
    const specific = createSeedFromPublicEvent(
      {
        title: "休み",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "specific",
        specificDays: ["2026-12-24", "2026-12-08", "nope", "2026-12-08"],
        timeStart: 9,
        timeEnd: 12,
        slotDurationMinutes: 60,
      },
      "en",
    );

    // Assert
    assert.ok(seed);
    assert.equal(seed.title, "１２月８日ウェビナー打ち合わせの続き");
    assert.equal(seed.dateMode, "range");
    assert.equal(seed.rangeStart, "2026-12-08");
    assert.equal(seed.rangeEnd, "2026-12-10");
    assert.equal(seed.timeStartMinutes, 600);
    assert.equal(seed.timeEndMinutes, 1080);
    assert.equal(seed.slotDurationMinutes, 30);
    assert.equal(seed.organizerTimezone, "Asia/Tokyo");
    assert.deepEqual(seed.specificDays, []);
    assert.equal(JSON.stringify(seed).includes("secret"), false);
    assert.equal("organizerKey" in seed, false);
    assert.ok(specific);
    assert.equal(specific.title, "Follow-up: 休み");
    assert.deepEqual(specific.specificDays, ["2026-12-08", "2026-12-24"]);
    assert.equal(specific.timeStartMinutes, 540);
    assert.equal(specific.timeEndMinutes, 720);
    assert.equal(specific.rangeStart, null);
    assert.equal(specific.slotDurationMinutes, 60);
  });

  it("shows the copied title and dates on the create form", () => {
    // Arrange
    const seed = createSeedFromPublicEvent(webinar, "ja");
    assert.ok(seed);

    // Act
    const html = renderForm(
      <CreateEventForm
        search="utm_source=event&utm_medium=participant_after_submit&from=HiKaAFLmbW"
        seed={seed}
        now={new Date("2026-11-26T00:00:00.000Z")}
      />,
    );

    // Assert — the answered event is on the form, and the secret is not
    assert.match(html, /value="１２月８日ウェビナー打ち合わせの続き"/);
    assert.match(html, /12月8日/);
    assert.match(html, /12月10日/);
    assert.equal(selectValue(html, "timeStart"), "600");
    assert.equal(selectValue(html, "timeEnd"), "1080");
    assert.match(html, /border-emerald-600 bg-emerald-50 text-emerald-800[^"]*">30分/);
    assert.match(html, /回答した集まりの設定をコピーしました。タイトルも日時も、好きに変えられます。/);
    assert.equal(html.includes(ja.growth.participantWelcome), false);
    assert.equal(html.includes("secret-key"), false);
    assert.match(html, /『たぶん』で答えられるようにする/);
    assert.match(html, /role="switch"/);
    assert.match(html, /aria-checked="true"/);
  });

  it("uses attendance copy and one row of date, start, and end", () => {
    // Arrange
    const seed = createSeedFromPublicEvent(
      {
        title: "金曜の出欠",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "fixed",
        specificDatetimes: ["2027-12-24T18:00/21:00"],
        fixedBlocks: [{ date: "2027-12-24", startMinutes: 18 * 60, endMinutes: 21 * 60 }],
      },
      "ja",
    );
    assert.ok(seed);

    // Act
    const html = renderForm(
      <CreateEventForm search="from=HiKaAFLmbW" seed={seed} now={new Date("2026-12-20T03:00:00.000Z")} />,
    );

    // Assert — schedule wording stays off the attendance form
    assert.match(html, /送信すると、この日時で出欠を聞きます/);
    assert.equal(html.includes("data-create-candidate-ready"), false);
    assert.equal(html.includes("送信すると、この候補が作られます"), false);
    assert.match(html, /data-fixed-fields=""/);
    assert.match(html, /sm:grid-cols-3/);
  });

  it("shows a blank create form with the week already selected and the maybe switch on", () => {
    // Arrange / Act
    const html = renderForm(<CreateEventForm search="" />);

    // Assert — the first step is the title, and the dates are already a range
    assert.match(html, /イベント名を入れる。候補日はすでに入っています/);
    assert.match(html, /data-create-candidate-ready=""/);
    assert.match(html, /候補日は .+ です。名前を入れたら、そのまま作成できます。変えるときだけ日付を開いてください。/);
    assert.equal(html.includes("data-create-date-hint"), false);
    assert.equal(html.includes("このままで作成できます。変えるときだけ日付を開いてください。"), false);
    // The how-to stays for the open calendar and for screen readers, not as a second visible line.
    assert.match(html, /class="sr-only"[^>]*>この期間は選ばれています。変えるときだけ、開始日の次に終了日をタップします。/);
    assert.equal(html.includes("開始日をタップして、次に終了日をタップします。"), false);
    assert.match(html, /id="create-event-form"/);
    assert.match(html, /noValidate=""/);
    assert.equal(/id="title"[^>]*required/.test(html), false);
    assert.match(html, /aria-pressed="true"/);
    assert.match(html, /『たぶん』で答えられるようにする/);
    assert.match(html, /role="switch"/);
    assert.match(html, /aria-checked="true"/);
    assert.match(html, />イベントを作成</);
  });

  it("keeps the current welcome and a blank form when from is invalid", () => {
    // Arrange
    const search = "utm_source=event&utm_medium=participant_after_submit&from=not%20an%20id";

    // Act
    const html = renderForm(<CreateEventForm search={search} seed={null} />);

    // Assert — empty title and the 09:00–10:00 window. The blank week can include 12月8日.
    assert.equal(parseCreatePrefill(search).from, null);
    assert.equal(createSeedFromPublicEvent(null, "ja"), null);
    assert.equal(createSeedFromPublicEvent({ error: "not_found" }, "ja"), null);
    assert.equal(createSeedFromPublicEvent({ title: "定例", organizerTimezone: "Not/AZone", dateMode: "range" }, "en"), null);
    assert.match(html, /id="title"[^>]*value=""/);
    assert.match(html, /回答おつかれさま。登録なし・約1分で、次の集まりを作れます。/);
    assert.equal(html.includes("設定をコピーしました"), false);
    assert.equal(html.includes("１２月８日ウェビナー"), false);
    assert.equal(selectValue(html, "timeStart"), "540");
    assert.equal(selectValue(html, "timeEnd"), "600");
  });

  it("drops days that already ended and does not greet an organizer copy", () => {
    // Arrange — 2026-11-26 in Tokyo. The range started earlier and still has a later end.
    const clock = new Date("2026-11-26T00:00:00.000Z");
    const seed = createSeedFromPublicEvent(
      {
        title: "漫才Lovers#3",
        organizerTimezone: "Asia/Tokyo",
        dateMode: "range",
        rangeStart: "2026-11-01",
        rangeEnd: "2026-12-10",
        timeStartMinutes: 18 * 60,
        timeEndMinutes: 21 * 60,
        slotDurationMinutes: 60,
        organizerKey: "organizer-secret-key",
      },
      "ja",
    );
    assert.ok(seed);
    const finished = seedKeepingUpcomingDays(
      {
        ...seed,
        rangeStart: "2026-11-01",
        rangeEnd: "2026-11-03",
      },
      "2026-11-26",
    );
    const specific = seedKeepingUpcomingDays(
      {
        ...seed,
        dateMode: "specific",
        rangeStart: null,
        rangeEnd: null,
        specificDays: ["2026-11-01", "2026-12-24"],
      },
      "2026-11-26",
    );

    // Act
    const html = renderForm(
      <CreateEventForm
        search="utm_source=event&utm_medium=organizer_copy&from=HiKaAFLmbW"
        seed={seed}
        now={clock}
      />,
    );
    const specificHtml = renderForm(
      <CreateEventForm
        search="utm_source=event&utm_medium=organizer_copy&from=HiKaAFLmbW"
        seed={{
          ...seed,
          dateMode: "specific",
          rangeStart: null,
          rangeEnd: null,
          specificDays: ["2026-11-01", "2026-12-24"],
        }}
        now={clock}
      />,
    );

    // Assert — the host is not greeted as a participant, and 11月1日 is gone
    assert.equal(finished.rangeStart, null);
    assert.equal(finished.rangeEnd, null);
    assert.deepEqual(finished.excludedDays, []);
    assert.equal(finished.timeStartMinutes, 18 * 60);
    assert.deepEqual(
      seedKeepingUpcomingDays(
        {
          ...seed,
          rangeStart: "2026-11-20",
          rangeEnd: "2026-12-10",
          excludedDays: ["2026-11-01", "2026-11-26", "2026-12-11", "nope"],
        },
        "2026-11-26",
      ).excludedDays,
      ["2026-11-26"],
    );
    const withoutExcluded = { ...seed };
    delete withoutExcluded.excludedDays;
    assert.deepEqual(
      seedKeepingUpcomingDays(
        { ...withoutExcluded, rangeStart: "2026-11-20", rangeEnd: "2026-12-10" },
        "2026-11-26",
      ).excludedDays,
      [],
    );
    assert.deepEqual(specific.specificDays, ["2026-12-24"]);
    assert.deepEqual(
      seedKeepingUpcomingDays(
        {
          ...seed,
          dateMode: "datetimes",
          specificDatetimes: ["2026-11-01T18:00", "2026-12-24T19:00"],
        },
        "2026-11-26",
      ).specificDatetimes,
      ["2026-12-24T19:00"],
    );
    assert.deepEqual(
      seedKeepingUpcomingDays(
        {
          ...seed,
          dateMode: "fixed",
          fixedBlocks: [
            { date: "2026-11-01", startMinutes: 18 * 60, endMinutes: 21 * 60 },
            { date: "2026-12-24", startMinutes: 18 * 60, endMinutes: 21 * 60 },
          ],
        },
        "2026-11-26",
      ).fixedBlocks,
      [{ date: "2026-12-24", startMinutes: 18 * 60, endMinutes: 21 * 60 }],
    );
    assert.equal(
      seedKeepingUpcomingDays(
        { ...seed, rangeStart: "2026-12-01", rangeEnd: "2026-12-10" },
        "2026-11-26",
      ).rangeStart,
      "2026-12-01",
    );
    assert.equal(seedKeepingUpcomingDays(seed, "not-a-day"), seed);
    assert.equal(html.includes("data-participant-create-welcome"), false);
    assert.equal(html.includes("回答おつかれさま"), false);
    assert.equal(html.includes("回答した集まりの設定をコピーしました"), false);
    assert.match(html, /value="漫才Lovers#3の続き"/);
    assert.match(html, /data-create-range-start="2026-11-26"/);
    assert.match(html, /data-create-range-end="2026-12-10"/);
    assert.equal(html.includes("2026-11-01"), false);
    assert.equal(html.includes("organizer-secret-key"), false);
    assert.equal(selectValue(html, "timeStart"), "1080");
    assert.equal(selectValue(html, "timeEnd"), "1260");
    assert.match(specificHtml, /data-day="2026-12-24"/);
    assert.equal(specificHtml.includes('data-day="2026-11-01"'), false);
    assert.equal(specificHtml.includes("data-participant-create-welcome"), false);
  });

  it("copies only the excluded days that sit inside the range", () => {
    // Arrange
    const zone = { title: "定例", organizerTimezone: "Asia/Tokyo" };

    // Act
    const range = createSeedFromPublicEvent(
      {
        ...zone,
        dateMode: "range",
        rangeStart: "2026-12-08",
        rangeEnd: "2026-12-10",
        timeStartMinutes: 600,
        timeEndMinutes: 1080,
        excludedDays: ["2026-12-01", "2026-12-08", "2026-12-20", "nope"],
      },
      "ja",
    );
    const specific = createSeedFromPublicEvent(
      {
        ...zone,
        dateMode: "specific",
        specificDays: ["2026-12-08"],
        timeStartMinutes: 600,
        timeEndMinutes: 1080,
        excludedDays: ["2026-12-08"],
      },
      "ja",
    );

    // Assert
    assert.ok(range);
    assert.deepEqual(range.excludedDays, ["2026-12-08"]);
    assert.ok(specific);
    assert.deepEqual(specific.excludedDays, []);
  });

  it("leaves the form blank when the copied event has no usable days or clock", () => {
    // Arrange
    const zone = { title: "定例", organizerTimezone: "Asia/Tokyo" };

    // Act / Assert
    assert.equal(followUpTitle(" \n\u0000 ", "ja"), "");
    assert.equal(
      createSeedFromPublicEvent(
        { ...zone, dateMode: "range", rangeStart: "2026-12-10", rangeEnd: "2026-12-01" },
        "ja",
      ),
      null,
    );
    assert.equal(
      createSeedFromPublicEvent({ ...zone, dateMode: "datetimes", specificDatetimes: [] }, "ja"),
      null,
    );
    assert.equal(
      createSeedFromPublicEvent({ ...zone, dateMode: "fixed", fixedBlocks: [] }, "ja"),
      null,
    );
    assert.equal(
      createSeedFromPublicEvent(
        {
          ...zone,
          dateMode: "range",
          rangeStart: "2026-12-01",
          rangeEnd: "2026-12-02",
          timeStartMinutes: 15,
          timeEndMinutes: 18 * 60,
        },
        "ja",
      ),
      null,
    );
    assert.equal(
      createSeedFromPublicEvent(
        {
          ...zone,
          dateMode: "range",
          rangeStart: "2026-12-01",
          rangeEnd: "2026-12-02",
          timeStartMinutes: 10 * 60,
          timeEndMinutes: 18 * 60,
          slotDurationMinutes: 30,
        },
        "ja",
      )?.slotDurationMinutes,
      30,
    );
    assert.equal(
      createSeedFromPublicEvent(
        {
          ...zone,
          dateMode: "range",
          rangeStart: "2026-12-01",
          rangeEnd: "2026-12-02",
          timeStartMinutes: 10 * 60,
          timeEndMinutes: 18 * 60,
          slotDurationMinutes: 45,
        },
        "ja",
      )?.slotDurationMinutes,
      null,
    );
  });
});
