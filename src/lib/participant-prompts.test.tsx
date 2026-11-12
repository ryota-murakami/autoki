import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type FormEvent, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AvailabilityAnswerForm } from "@/components/availability-answer-form";
import { ParticipantSavedScreen } from "@/components/participant-prompts";
import { I18nProvider } from "@/lib/i18n/provider";
import { PARTICIPANT_AFTER_SUBMIT_PLACEMENT } from "@/lib/share-links";

function render(locale: "ja" | "en", node: ReactNode): string {
  return renderToStaticMarkup(<I18nProvider locale={locale}>{node}</I18nProvider>);
}

function savedScreen(locale: "ja" | "en", justSaved: boolean, eventPath: string): string {
  return render(
    locale,
    <ParticipantSavedScreen
      justSaved={justSaved}
      eventTitle="Autoki QA test"
      displayName="田中"
      eventPath={eventPath}
      onEdit={() => undefined}
    >
      <p data-results="">results</p>
    </ParticipantSavedScreen>,
  );
}

describe("saved answer confirmation", () => {
  it("shows the host invitation above the edit button after submit, with the results still on the page", () => {
    // Arrange / Act
    const html = savedScreen("ja", true, "/e/abc");
    const editAt = html.indexOf("回答済み・変更する");
    const inviteAt = html.indexOf("data-participant-after-submit");
    const resultsAt = html.indexOf("data-results");

    // Assert — success copy, then the host card, then edit, then results
    assert.match(html, /回答を送信しました/);
    assert.match(html, /ご協力ありがとうございます/);
    assert.match(html, /次は、あなたの集まりを作る/);
    assert.match(
      html,
      /回答できました。予定を決めたい集まりがあれば、同じやり方でリンクを作れます。/,
    );
    assert.match(html, /登録なしで作る（約30秒）/);
    assert.match(html, /無料 \/ 登録不要 \/ リンクを送るだけ/);
    const placementAt = html.indexOf('data-cta-placement="participant_after_submit"');
    const inviteLink = html.slice(html.lastIndexOf("<a ", placementAt), html.indexOf(">", placementAt) + 1);
    assert.match(inviteLink, /min-h-12/);
    assert.match(inviteLink, /\bw-full\b/);
    assert.equal(inviteLink.includes("h-9"), false);
    assert.equal(html.includes("data-cta-placement=\"participant_cta\""), false);
    assert.ok(inviteAt >= 0 && editAt > inviteAt && resultsAt > editAt);
  });

  it("links that invitation to the locale create page and records the event path", () => {
    // Arrange / Act
    const ja = savedScreen("ja", true, "/e/abc");
    const en = savedScreen("en", true, "/en/e/abc");

    // Assert
    assert.match(
      ja,
      /href="\/create\?utm_source=event&amp;utm_medium=participant_after_submit&amp;from=abc"/,
    );
    assert.match(ja, /data-cta-placement="participant_after_submit"/);
    assert.match(ja, /data-event-path="\/e\/abc"/);
    assert.equal(PARTICIPANT_AFTER_SUBMIT_PLACEMENT, "participant_after_submit");
    assert.match(en, /Your turn to host/);
    assert.match(en, /Your answer is saved/);
    assert.match(en, /Create one — no sign-up, ~30 sec/);
    assert.match(en, /Free \/ No sign-up \/ Just send the link/);
    assert.match(
      en,
      /href="\/en\/create\?utm_source=event&amp;utm_medium=participant_after_submit&amp;from=abc"/,
    );
    assert.match(en, /data-cta-placement="participant_after_submit"/);
    assert.match(en, /data-event-path="\/en\/e\/abc"/);
    assert.match(en, /Answered · edit/);
  });

  it("keeps the older create pill under the results when a saved answer is only reopened", () => {
    // Arrange / Act
    const html = savedScreen("ja", false, "/e/abc");
    const resultsAt = html.indexOf("data-results");
    const pillAt = html.indexOf("data-cta-placement=\"participant_cta\"");

    // Assert — no second card, and the pill stays below the results
    assert.match(html, /このブラウザでは回答済みです/);
    assert.match(html, /田中/);
    assert.equal(html.includes("data-participant-after-submit"), false);
    assert.equal(html.includes("回答できました"), false);
    assert.match(html, /あなたも日程調整を作る（無料・登録不要）/);
    assert.match(
      html,
      /href="\/create\?utm_source=event&amp;utm_medium=participant_cta&amp;from=abc"/,
    );
    assert.ok(resultsAt >= 0 && pillAt > resultsAt);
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

    // Assert — the send bar is on the page before any host invitation
    assert.match(html, /回答を送信/);
    assert.match(html, /sticky bottom-2/);
    assert.equal(html.includes("sm:sticky"), false);
    assert.match(html, /マスをタップして、名前を入れて送信/);
    assert.match(html, /noValidate/);
    assert.equal(html.includes("required"), false);
    assert.equal(html.includes("data-participant-after-submit"), false);
    assert.equal(html.includes("回答できました"), false);
    assert.equal(html.includes("participant_after_submit"), false);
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

    // Assert — hint first, then the count, and a failed submit names the problem in the bar
    assert.match(empty, /マスをタップして、名前を入れて送信/);
    assert.match(empty, /data-answer-grid-hint=""/);
    assert.match(empty, /クリックして都合のいい時間を選ぶ/);
    assert.match(empty, /hidden/);
    assert.match(empty, /sm:block/);
    const hintAt = empty.indexOf("data-answer-grid-hint");
    const gridAt = empty.indexOf("<table");
    assert.ok(hintAt >= 0 && gridAt > hintAt);
    assert.equal(empty.includes("1 件回答中"), false);
    assert.match(picked, /1 件回答中/);
    assert.match(picked, /行ける 1/);
    assert.equal(picked.includes("マスをタップして、名前を入れて送信"), false);
    assert.equal(picked.includes("data-answer-grid-hint"), false);
    assert.equal(picked.includes("クリックして都合のいい時間を選ぶ"), false);
    assert.match(missingName, /Tap a time, enter your name, then send/);
    assert.match(missingName, /Click to choose times that work/);
    assert.match(missingName, /data-answer-grid-hint=""/);
    assert.match(missingName, /role="alert"/);
    assert.match(missingName, /Please enter your display name/);
    assert.match(missingName, /Submit availability/);
    const barAt = missingName.indexOf("sticky bottom-2");
    const alertAt = missingName.indexOf('id="answer-form-error"');
    assert.ok(barAt >= 0 && alertAt > barAt);
  });
});
