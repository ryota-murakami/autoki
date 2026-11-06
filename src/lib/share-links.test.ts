import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseCreatePrefill } from "@/lib/create-prefill";
import { en, formatMessage, ja } from "@/lib/i18n/messages";
import { sanitizeUtm } from "@/lib/analytics-shared";
import {
  PARTICIPANT_AFTER_SUBMIT_PLACEMENT,
  SHARE_CHANNELS,
  SHARE_UTM_MEDIUM,
  eventShareUrl,
  footerHref,
  isParticipantCreateWelcome,
  lineShareHref,
  participantAfterSubmitHref,
  participantCtaHref,
  xShareHref,
} from "@/lib/share-links";

describe("invite copy", () => {
  it("asks attendance events for 参加 / 不参加 / 未定 and keeps the event name", () => {
    // Arrange
    const title = "週次レビュー";
    const url = "https://autoki.app/e/abc";

    // Act
    const jaInvite = formatMessage(ja.create.success.inviteWithTitleFixed, { title, url });
    const enInvite = formatMessage(en.create.success.inviteWithTitleFixed, { title, url });

    // Assert
    assert.match(jaInvite, /週次レビュー/);
    assert.match(jaInvite, /参加・不参加・未定/);
    assert.equal(jaInvite.includes("空き時間"), false);
    assert.match(enInvite, /週次レビュー/);
    assert.match(enInvite, /going, not going, or undecided/);
    assert.equal(enInvite.includes("free"), false);
  });
});

describe("event share urls", () => {
  it("tags each channel and keeps the event path free of the organizer key", () => {
    // Arrange
    const origin = "https://autoki.app";

    // Act / Assert
    for (const source of SHARE_CHANNELS) {
      const shared = new URL(eventShareUrl(origin, "/e/abc/results?key=secret", source));
      assert.equal(shared.origin + shared.pathname, "https://autoki.app/e/abc/results");
      assert.equal(shared.searchParams.get("utm_source"), source);
      assert.equal(shared.searchParams.get("utm_medium"), SHARE_UTM_MEDIUM);
      assert.equal(shared.searchParams.get("key"), null);
      assert.equal(sanitizeUtm(source), source);
    }

    assert.equal(sanitizeUtm(SHARE_UTM_MEDIUM), "share");
    assert.equal(
      eventShareUrl("", "/en/e/abc", "copy"),
      "/en/e/abc?utm_source=copy&utm_medium=share",
    );
  });

  it("opens LINE and X with the tracked event url", () => {
    // Arrange
    const linePage = eventShareUrl("https://autoki.app", "/e/abc", "line");
    const xPage = eventShareUrl("https://autoki.app", "/en/e/abc", "x");

    // Act
    const line = new URL(lineShareHref(linePage));
    const x = new URL(xShareHref(xPage, "When are you free?"));

    // Assert
    assert.equal(line.origin + line.pathname, "https://social-plugins.line.me/lineit/share");
    assert.equal(line.searchParams.get("url"), linePage);
    assert.equal(x.origin + x.pathname, "https://x.com/intent/tweet");
    assert.equal(x.searchParams.get("url"), xPage);
    assert.equal(x.searchParams.get("text"), "When are you free?");
  });

  it("puts the copy url in the invite and leaves the results key out", () => {
    // Arrange
    const url = eventShareUrl("https://autoki.app", "/e/abc", "copy");

    // Act
    const message = formatMessage(ja.create.success.inviteWithTitle, {
      title: "忘年会",
      url,
    });

    // Assert
    assert.match(message, /忘年会/);
    assert.match(message, /utm_source=copy/);
    assert.match(message, /utm_medium=share/);
    assert.equal(message.includes("key="), false);
  });
});

describe("participant create links", () => {
  it("sends Japanese and English participants to create without a template", () => {
    // Arrange
    const jaHref = participantCtaHref("ja");
    const enHref = participantCtaHref("en");
    const footer = footerHref("en");

    // Act
    const prefill = parseCreatePrefill(jaHref.split("?")[1] ?? "");

    // Assert
    assert.equal(jaHref, "/create?utm_source=event&utm_medium=participant_cta");
    assert.equal(enHref, "/en/create?utm_source=event&utm_medium=participant_cta");
    assert.equal(footer, "/en/create?utm_source=event&utm_medium=footer");
    assert.equal(footerHref("ja"), "/create?utm_source=event&utm_medium=footer");
    assert.equal(prefill.template, null);
    assert.equal(prefill.title, null);
    assert.equal(prefill.timezone, null);
  });

  it("sends the after-submit card to create with its own medium and no template", () => {
    // Arrange
    const jaHref = participantAfterSubmitHref("ja");
    const enHref = participantAfterSubmitHref("en");

    // Act
    const prefill = parseCreatePrefill(enHref.split("?")[1] ?? "");

    // Assert
    assert.equal(
      jaHref,
      "/create?utm_source=event&utm_medium=participant_after_submit",
    );
    assert.equal(
      enHref,
      "/en/create?utm_source=event&utm_medium=participant_after_submit",
    );
    assert.equal(PARTICIPANT_AFTER_SUBMIT_PLACEMENT, "participant_after_submit");
    assert.equal(jaHref.includes(PARTICIPANT_AFTER_SUBMIT_PLACEMENT), true);
    assert.equal(prefill.template, null);
    assert.equal(prefill.title, null);
    assert.equal(prefill.timezone, null);
    assert.equal(isParticipantCreateWelcome(jaHref.split("?")[1] ?? ""), true);
    assert.equal(isParticipantCreateWelcome(enHref.split("?")[1] ?? ""), true);
  });

  it("greets participant create links and leaves footer, other campaigns, and prefill alone", () => {
    // Arrange
    const afterSubmit = "utm_source=event&utm_medium=participant_after_submit";
    const pill = "?utm_source=event&utm_medium=participant_cta";
    const withPrefill = `${afterSubmit}&tz=Asia/Tokyo&title=Tokyo%20sync&template=meeting`;

    // Act
    const prefill = parseCreatePrefill(withPrefill);

    // Assert — the greeting is only the two participant mediums
    assert.equal(isParticipantCreateWelcome(afterSubmit), true);
    assert.equal(isParticipantCreateWelcome(pill), true);
    assert.equal(isParticipantCreateWelcome(withPrefill), true);
    assert.equal(isParticipantCreateWelcome("utm_source=event&utm_medium=footer"), false);
    assert.equal(
      isParticipantCreateWelcome("utm_source=newsletter&utm_medium=participant_after_submit"),
      false,
    );
    assert.equal(isParticipantCreateWelcome(""), false);
    assert.equal(prefill.timezone, "Asia/Tokyo");
    assert.equal(prefill.title, "Tokyo sync");
    assert.equal(prefill.template, "meeting");
  });
});
