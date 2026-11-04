import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type ReactNode } from "react";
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
  it("shows the host invitation after submit, with edit first and the results still on the page", () => {
    // Arrange / Act
    const html = savedScreen("ja", true, "/e/abc");
    const editAt = html.indexOf("回答済み・変更する");
    const inviteAt = html.indexOf("data-participant-after-submit");
    const resultsAt = html.indexOf("data-results");

    // Assert — the answer they just gave stays ahead of the invitation
    assert.match(html, /回答を送信しました/);
    assert.match(html, /ご協力ありがとうございます/);
    assert.match(
      html,
      /回答できました。あなたも予定を決めたい集まりがあれば、登録なし・30秒で作れます/,
    );
    assert.match(html, /集まりを作る/);
    assert.equal(html.includes("data-cta-placement=\"participant_cta\""), false);
    assert.ok(editAt >= 0 && inviteAt > editAt && resultsAt > inviteAt);
  });

  it("links that invitation to the locale create page and records the event path", () => {
    // Arrange / Act
    const ja = savedScreen("ja", true, "/e/abc");
    const en = savedScreen("en", true, "/en/e/abc");

    // Assert
    assert.match(ja, /href="\/create\?utm_source=event&amp;utm_medium=participant_after_submit"/);
    assert.match(ja, /data-cta-placement="participant_after_submit"/);
    assert.match(ja, /data-event-path="\/e\/abc"/);
    assert.equal(PARTICIPANT_AFTER_SUBMIT_PLACEMENT, "participant_after_submit");
    assert.match(en, /Your answer is saved/);
    assert.match(en, /no sign-up, takes 30 seconds/);
    assert.match(en, /Create your own/);
    assert.match(en, /href="\/en\/create\?utm_source=event&amp;utm_medium=participant_after_submit"/);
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
    assert.match(html, /href="\/create\?utm_source=event&amp;utm_medium=participant_cta"/);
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

    // Assert
    assert.match(html, /回答を送信/);
    assert.equal(html.includes("data-participant-after-submit"), false);
    assert.equal(html.includes("回答できました"), false);
    assert.equal(html.includes("participant_after_submit"), false);
  });
});
