import assert from "node:assert/strict";
import { describe, it, test } from "vitest";
import { type FormEvent, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AvailabilityAnswerForm } from "@/components/availability-answer-form";
import {
  confirmedParticipantLead,
  ParticipantSavedScreen,
} from "@/components/participant-prompts";
import { I18nProvider } from "@/lib/i18n/provider";
import { ANSWER_DONE_CREATE_PLACEMENT, ANSWER_DONE_TEMPLATE_PLACEMENT } from "@/lib/share-links";

const DECEMBER = new Date("2026-12-15T03:00:00.000Z");

function render(locale: "ja" | "en" | "ko", node: ReactNode): string {
  return renderToStaticMarkup(<I18nProvider locale={locale}>{node}</I18nProvider>);
}

function linkOpeningTag(html: string, placement: string): string {
  const marker = `data-cta-placement="${placement}"`;
  const at = html.indexOf(marker);
  assert.ok(at >= 0, placement);
  return html.slice(html.lastIndexOf("<a ", at), html.indexOf(">", at) + 1);
}

function savedScreen(locale: "ja" | "en" | "ko", justSaved: boolean, eventPath: string): string {
  return render(
    locale,
    <ParticipantSavedScreen
      justSaved={justSaved}
      eventTitle="Autoki QA test"
      displayName="田中"
      eventPath={eventPath}
      now={DECEMBER}
      onEdit={() => undefined}
    >
      <p data-results="">results</p>
    </ParticipantSavedScreen>,
  );
}

describe("confirmed participant lead", () => {
  test("puts the create prompt under a confirmed time except at the moment of saving", () => {
    // Arrange / Act
    const reopen = confirmedParticipantLead({ confirmed: true, justSaved: false });
    const fresh = confirmedParticipantLead({ confirmed: true, justSaved: true });
    const open = confirmedParticipantLead({ confirmed: false, justSaved: false });

    // Assert — a LINE reopen has no stored save, so the pill sits under the time
    assert.deepEqual(reopen, { showReturnCta: true, hideSavedReturnCta: true });
    assert.deepEqual(fresh, { showReturnCta: false, hideSavedReturnCta: true });
    assert.deepEqual(open, { showReturnCta: false, hideSavedReturnCta: false });
  });

  test("hides the second create pill when the confirmed card already shows it", () => {
    // Arrange / Act
    const html = render(
      "ja",
      <ParticipantSavedScreen
        justSaved={false}
        eventTitle="金曜の打ち合わせ"
        displayName="田中"
        eventPath="/e/abc"
        now={DECEMBER}
        hideReturnCta
        onEdit={() => undefined}
      />,
    );

    // Assert
    assert.match(html, /このブラウザでは回答済みです/);
    assert.equal(html.includes("data-cta-placement=\"participant_cta\""), false);
    assert.equal(html.includes("あなたも日程調整を作る"), false);
  });
});

describe("saved answer confirmation", () => {
  it("shows the create link under the thank-you and the results", () => {
    // Arrange / Act
    const html = savedScreen("ja", true, "/e/abc");
    const editAt = html.indexOf("回答済み・変更する");
    const inviteAt = html.indexOf("data-answer-done-create");
    const resultsAt = html.indexOf("data-results");

    // Assert — thank-you, then the results, then chips and one outline create link
    assert.match(html, /回答を送信しました/);
    assert.match(html, /ご協力ありがとうございます/);
    assert.match(html, /あなたが幹事のときも、登録なし・無料ですぐ作れます/);
    assert.match(html, /用途から始める/);
    assert.match(html, /無料で作る（登録不要・約1分）/);
    assert.equal(html.includes("自分の日程調整も作れます"), false);
    assert.equal(html.includes("候補日が入った作成画面が開きます。"), false);
    assert.equal(html.includes("回答できました。予定を決めたい集まりがあれば"), false);
    const placementAt = html.indexOf('data-cta-placement="answer_done_create"');
    const chipAt = html.indexOf('data-cta-placement="answer_done_template"');
    const inviteLink = html.slice(html.lastIndexOf("<a ", placementAt), html.indexOf(">", placementAt) + 1);
    const firstChip = linkOpeningTag(html, "answer_done_template");
    assert.match(inviteLink, /min-h-11/);
    assert.match(inviteLink, /\bw-full\b/);
    assert.equal(inviteLink.includes("bg-emerald-600"), false);
    assert.match(firstChip, /min-h-11/);
    assert.match(firstChip, /bg-emerald-50/);
    assert.match(firstChip, /data-template="bonenkai"/);
    assert.match(firstChip, /href="\/create\?template=bonenkai"/);
    const secondAt = html.indexOf('data-cta-placement="answer_done_template"', chipAt + 1);
    const secondChip = html.slice(html.lastIndexOf("<a ", secondAt), html.indexOf(">", secondAt) + 1);
    assert.equal(secondChip.includes("border-emerald-300 bg-emerald-50"), false);
    assert.match(secondChip, /data-template="nomikai"/);
    assert.match(html, />忘年会</);
    assert.match(html, />新年会</);
    assert.match(html, />飲み会</);
    assert.match(html, />打ち合わせ・会議</);
    assert.equal(html.split('data-cta-placement="answer_done_template"').length - 1, 6);
    assert.equal(html.includes("data-cta-placement=\"participant_cta\""), false);
    assert.equal(html.includes("data-participant-after-submit"), false);
    assert.equal(ANSWER_DONE_TEMPLATE_PLACEMENT, "answer_done_template");
    assert.ok(editAt >= 0 && resultsAt > editAt && inviteAt > resultsAt && chipAt > inviteAt && placementAt > chipAt);
  });

  it("puts attendance and the calendar above the create link right after saving", () => {
    // Arrange / Act
    const html = render(
      "ja",
      <ParticipantSavedScreen
        justSaved
        eventTitle="金曜の出欠"
        displayName="田中"
        eventPath="/e/abc"
        now={DECEMBER}
        onEdit={() => undefined}
        leading={
          <ul data-own-attendance="">
            <a data-calendar="google" href="https://calendar.google.com/calendar/render">
              Google
            </a>
          </ul>
        }
      >
        <p data-results="">results</p>
      </ParticipantSavedScreen>,
    );
    const editAt = html.indexOf("回答済み・変更する");
    const inviteAt = html.indexOf("data-answer-done-create");
    const ownAt = html.indexOf("data-own-attendance");
    const calendarAt = html.indexOf('data-calendar="google"');
    const resultsAt = html.indexOf("data-results");

    // Assert — thank-you, own result, calendar, best times, then the create link
    assert.ok(editAt >= 0 && ownAt > editAt && calendarAt > ownAt && resultsAt > calendarAt);
    assert.ok(inviteAt > resultsAt);
  });

  it("links that invitation to the locale create page and records the event path", () => {
    // Arrange / Act
    const ja = savedScreen("ja", true, "/e/abc");
    const en = savedScreen("en", true, "/en/e/abc");
    const ko = savedScreen("ko", true, "/ko/e/abc");

    // Assert
    assert.match(
      ja,
      /href="\/create\?utm_source=event&amp;utm_medium=answer_done&amp;from=abc"/,
    );
    assert.match(ja, /data-cta-placement="answer_done_create"/);
    assert.match(ja, /data-event-path="\/e\/abc"/);
    assert.equal(ANSWER_DONE_CREATE_PLACEMENT, "answer_done_create");
    assert.match(en, /When you host, make one free — no sign-up\./);
    assert.match(en, /Start from a use case/);
    assert.match(en, /Availability submitted/);
    assert.match(en, /Create one free — no sign-up, ~1 min/);
    assert.match(
      en,
      /href="\/en\/create\?utm_source=event&amp;utm_medium=answer_done&amp;from=abc"/,
    );
    assert.match(linkOpeningTag(en, "answer_done_template"), /href="\/en\/create\?template=bonenkai"/);
    assert.match(en, />Holiday party</);
    assert.equal(en.includes('href="/create?template='), false);
    assert.match(en, /data-cta-placement="answer_done_create"/);
    assert.match(en, /data-event-path="\/en\/e\/abc"/);
    assert.match(en, /Answered · edit/);
    assert.match(ko, /주최할 때도 가입 없이 무료로 바로 만들 수 있어요/);
    assert.match(ko, /용도부터 시작/);
    assert.match(ko, /무료로 만들기 \(가입 없음·약 1분\)/);
    assert.match(ko, /답변을 보냈습니다/);
    assert.match(
      ko,
      /href="\/ko\/create\?utm_source=event&amp;utm_medium=answer_done&amp;from=abc"/,
    );
    assert.match(linkOpeningTag(ko, "answer_done_template"), /href="\/ko\/create\?template=bonenkai"/);
    assert.match(ko, />송년회</);
    assert.equal(ko.includes('href="/create?template='), false);
    assert.equal(ko.includes('href="/en/create?template='), false);
    assert.match(ko, /data-cta-placement="answer_done_create"/);
    assert.match(ko, /data-event-path="\/ko\/e\/abc"/);
  });

  it("keeps the older create pill under the results when a saved answer is only reopened", () => {
    // Arrange / Act
    const html = savedScreen("ja", false, "/e/abc");
    const resultsAt = html.indexOf("data-results");
    const pillAt = html.indexOf("data-cta-placement=\"participant_cta\"");

    // Assert — no second card, and the pill stays below the results
    assert.match(html, /このブラウザでは回答済みです/);
    assert.match(html, /田中/);
    assert.equal(html.includes("data-answer-done-create"), false);
    assert.equal(html.includes("answer_done_template"), false);
    assert.equal(html.includes("あなたが幹事のときも、登録なし・無料ですぐ作れます"), false);
    assert.match(html, /あなたも日程調整を作る（無料・登録不要）/);
    assert.match(
      html,
      /href="\/create\?utm_source=event&amp;utm_medium=participant_cta&amp;from=abc"/,
    );
    assert.ok(resultsAt >= 0 && pillAt > resultsAt);
  });

  it("keeps a reopened attendance choice in the card and the older pill under the results", () => {
    // Arrange / Act
    const html = render(
      "ja",
      <ParticipantSavedScreen
        justSaved={false}
        eventTitle="金曜の出欠"
        displayName="田中"
        eventPath="/e/abc"
        now={DECEMBER}
        onEdit={() => undefined}
        leading={<ul data-own-attendance="">参加</ul>}
      >
        <p data-results="">results</p>
      </ParticipantSavedScreen>,
    );
    const ownAt = html.indexOf("data-own-attendance");
    const editAt = html.indexOf("回答済み・変更する");
    const resultsAt = html.indexOf("data-results");
    const pillAt = html.indexOf('data-cta-placement="participant_cta"');

    // Assert — reopening is not the success moment, so the choice stays in the card
    assert.equal(html.includes("data-answer-done-create"), false);
    assert.ok(ownAt >= 0 && editAt > ownAt && resultsAt > editAt && pillAt > resultsAt);
  });

  it("does not invite someone to host before they submit an answer", () => {
    // Arrange / Act
    const html = render(
      "ja",
      <AvailabilityAnswerForm
        eventTitle="Autoki QA test"
        organizerTimezone="Asia/Tokyo"
        displaySlots={[]}
        displayName=""
        onDisplayNameChange={() => undefined}
        timezone="Asia/Tokyo"
        onTimezoneChange={() => undefined}
        answers={{}}
        onAnswersChange={() => undefined}
        submitting={false}
        error={null}
        submitLabel="回答を送信"
        onSubmit={(event) => event.preventDefault()}
      />,
    );

    // Assert — phones pin a short send bar; desktop leaves the button in the page
    assert.match(html, /回答を送信/);
    assert.match(html, /fixed inset-x-0 bottom-0/);
    assert.match(html, /sm:static/);
    assert.equal(html.includes("sticky bottom-2"), false);
    assert.equal(html.includes("マスをタップして、名前を入れて送信"), false);
    assert.equal(html.includes("クリックして都合のいい時間を選ぶ"), false);
    assert.match(html, /noValidate/);
    assert.equal(html.includes("required"), false);
    assert.equal(html.includes("data-answer-done-create"), false);
    assert.equal(html.includes("answer_done_template"), false);
    assert.equal(html.includes("あなたが幹事のときも、登録なし・無料ですぐ作れます"), false);
    assert.equal(html.includes("answer_done"), false);
  });

  it("keeps the send button in view and swaps the hint for a tally after a slot is chosen", () => {
    // Arrange
    const slot = {
      slotKey: "2026-11-16T09:00",
      organizerLabel: "11/16 09:00",
      viewerLabel: "11/16 09:00",
      viewerDate: "2026-11-16",
      viewerTime: "09:00",
    };
    const base = {
      eventTitle: "来週の打ち合わせ",
      organizerTimezone: "Asia/Tokyo",
      displaySlots: [slot],
      timezone: "Asia/Tokyo",
      onTimezoneChange: () => undefined,
      onDisplayNameChange: () => undefined,
      onAnswersChange: () => undefined,
      submitting: false,
      submitLabel: "回答を送信",
      onSubmit: (event: FormEvent) => event.preventDefault(),
    };

    // Act
    const empty = render(
      "ja",
      <AvailabilityAnswerForm {...base} displayName="" answers={{}} error={null} />,
    );
    const picked = render(
      "ja",
      <AvailabilityAnswerForm
        {...base}
        displayName="田中"
        answers={{ "2026-11-16T09:00": "yes" }}
        error={null}
      />,
    );
    const missingName = render(
      "en",
      <AvailabilityAnswerForm
        {...base}
        displayName=""
        answers={{}}
        error="Please enter your display name"
        submitLabel="Submit availability"
      />,
    );

    const missingSlots = render(
      "ja",
      <AvailabilityAnswerForm
        {...base}
        displayName="田中"
        answers={{}}
        error="少なくとも1つの時間帯を選んでください"
      />,
    );

    // Assert — hint sits above the grid at every width, and a failed send points at the field
    assert.match(empty, /○ 行ける/);
    assert.match(empty, /× 不可/);
    assert.match(empty, /東京 \(JST\)/);
    assert.match(empty, /灰色は未回答です。タップで「行ける → たぶん → 不可」/);
    assert.match(empty, /灰色は未回答です。クリックで「行ける → たぶん → 不可」/);
    assert.match(empty, /data-answer-hint="tap"/);
    assert.match(empty, /data-answer-hint="click"/);
    assert.match(empty, /data-answer-grid-hint=""/);
    assert.equal(empty.includes("マスをタップして、名前を入れて送信"), false);
    assert.equal(empty.includes("クリックして都合のいい時間を選ぶ"), false);
    assert.equal(empty.includes("と切り替わります"), false);
    assert.doesNotMatch(empty, /data-answer-grid-hint="" class="[^"]*\bhidden\b/);
    const hintAt = empty.indexOf("data-answer-grid-hint");
    const gridAt = empty.indexOf("<table");
    assert.ok(hintAt >= 0 && gridAt > hintAt);
    assert.equal(empty.includes("1 件回答中"), false);
    const emptyNameAt = empty.indexOf('id="displayName"');
    const emptyBarAt = empty.indexOf("data-answer-submit-bar");
    assert.ok(emptyNameAt >= 0 && emptyBarAt > emptyNameAt);
    assert.match(picked, /1 件回答中/);
    assert.match(picked, /行ける 1/);
    assert.equal(picked.includes("マスをタップして、名前を入れて送信"), false);
    assert.equal(picked.includes("data-answer-grid-hint"), false);
    assert.equal(picked.includes("灰色は未回答です"), false);
    assert.match(missingName, /Grey means unanswered\. Tap for “Yes → Maybe → No”\./);
    assert.match(missingName, /Grey means unanswered\. Click for “Yes → Maybe → No”\./);
    assert.match(missingName, /data-answer-grid-hint=""/);
    assert.match(missingName, /role="alert"/);
    assert.match(missingName, /Please enter your display name/);
    assert.match(missingName, /Submit availability/);
    assert.match(missingName, /border-red-500/);
    const barAt = missingName.indexOf("data-answer-submit-bar");
    const nameAt = missingName.indexOf('id="displayName"');
    const alertAt = missingName.indexOf('id="answer-form-error"');
    assert.ok(nameAt >= 0 && barAt > nameAt && alertAt > barAt);
    assert.match(missingSlots, /data-answer-grid="" data-slots-missing=""/);
    assert.match(missingSlots, /ring-red-400/);
    assert.match(missingSlots, /text-red-600/);
    assert.match(missingSlots, /少なくとも1つの時間帯を選んでください/);
  });
});
