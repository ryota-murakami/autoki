import assert from "node:assert/strict";
import { describe, it, test } from "vitest";
import { parseCreatePrefill } from "@/lib/create-prefill";
import { en, formatMessage, getMessages, ja } from "@/lib/i18n/messages";
import { sanitizeUtm } from "@/lib/analytics-shared";
import {
  ANSWER_DONE_CREATE_PLACEMENT,
  ANSWER_DONE_TEMPLATE_PLACEMENT,
  ANSWER_DONE_UTM_MEDIUM,
  ORGANIZER_COPY_PLACEMENT,
  PARTICIPANT_AFTER_SUBMIT_PLACEMENT,
  SHARE_CHANNELS,
  SHARE_UTM_MEDIUM,
  CONFIRM_SHARE_MEDIUM,
  answerSharePath,
  confirmedEventShareUrl,
  eventIdFromEventPath,
  fieldsFromShareAlias,
  eventShareUrl,
  footerHref,
  wrapInviteText,
  isParticipantCreateWelcome,
  lineShareHref,
  answerDoneCreateHref,
  organizerCopyHref,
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

  it("keeps ?s=copy together and drops leading space from the invite", () => {
    // Arrange
    const url = "https://autoki.app/e/abc?s=copy&x=1";
    const invite = `  空き時間を教えてください。\n${url}  `;

    // Act
    const wrapped = wrapInviteText(invite, url);
    const untouched = wrapInviteText("リンクはありません", url);
    const blankUrl = wrapInviteText(invite, "");

    // Assert
    assert.equal(wrapped.startsWith("空き時間"), true);
    assert.equal(wrapped.includes("\u200b?s=copy"), true);
    assert.equal(wrapped.includes("\u200b&x=1"), true);
    assert.equal(wrapped.includes(" /e/"), false);
    assert.equal(untouched, "リンクはありません");
    assert.equal(blankUrl.startsWith("空き時間"), true);
    assert.equal(blankUrl.includes("\u200b"), false);
  });
});

describe("event share urls", () => {
  it("tags each channel and keeps the event path free of the organizer key", () => {
    // Arrange
    const origin = "https://autoki.app";

    // Act / Assert
    for (const source of SHARE_CHANNELS) {
      const shared = new URL(eventShareUrl(origin, "/e/abc/results?key=secret", source));
      assert.equal(shared.origin + shared.pathname, "https://autoki.app/e/abc");
      assert.equal(shared.searchParams.get("s"), source);
      assert.equal(shared.searchParams.get("utm_source"), null);
      assert.equal(shared.searchParams.get("utm_medium"), null);
      assert.equal(shared.searchParams.get("key"), null);
      assert.equal(sanitizeUtm(source), source);
    }

    assert.equal(sanitizeUtm(SHARE_UTM_MEDIUM), "share");
    assert.equal(eventShareUrl("", "/en/e/abc", "copy"), "/en/e/abc?s=copy");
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
    const koreanUrl = eventShareUrl("https://autoki.app", "/ko/e/abc/created?key=secret", "copy");
    const korean = formatMessage(getMessages("ko").create.success.inviteWithTitle, {
      title: "송년회",
      url: koreanUrl,
    });

    // Assert
    assert.match(message, /忘年会/);
    assert.match(message, /s=copy/);
    assert.equal(message.includes("utm_source"), false);
    assert.equal(message.includes("utm_medium"), false);
    assert.equal(message.includes("key="), false);
    assert.equal(
      korean,
      "“송년회”에 되는 시간이 언제인가요? 계정은 필요 없습니다.\nhttps://autoki.app/ko/e/abc?s=copy",
    );
    assert.equal(korean.includes("key="), false);
    assert.equal(korean.includes("secret"), false);
    assert.equal(getMessages("ko").share.errors.nameRequired, "이름을 입력해 주세요");
  });

  test("tags a decided-time link as a confirm copy and drops the organizer key", () => {
    // Arrange
    const origin = "https://autoki.app";

    // Act
    const shared = new URL(
      confirmedEventShareUrl(origin, "/e/abc/results?key=secret", "copy"),
    );
    const relative = confirmedEventShareUrl("", "/en/e/abc", "line");

    // Assert — short confirm mark, not a visible utm pair, and not the first-invite `s=copy`
    assert.equal(shared.origin + shared.pathname, "https://autoki.app/e/abc");
    assert.equal(shared.searchParams.get("s"), "confirm-copy");
    assert.equal(shared.searchParams.get("utm_source"), null);
    assert.equal(shared.searchParams.get("utm_medium"), null);
    assert.equal(shared.searchParams.get("key"), null);
    assert.equal(relative, "/en/e/abc?s=confirm-line");
    assert.equal(sanitizeUtm(CONFIRM_SHARE_MEDIUM), "confirm");
  });

  test("the results URL keeps the organizer key and the shared link is /e/<id>", () => {
    // Arrange — the organizer page carries the secret. The answer link must not.
    const secret = "organizer-secret-key";
    const resultsUrl = `https://autoki.app/e/abc/results?key=${secret}`;

    // Act
    const shared = eventShareUrl("https://autoki.app", `/e/abc/results?key=${secret}`, "copy");
    const line = lineShareHref(
      eventShareUrl("https://autoki.app", `/en/e/abc/results?key=${secret}`, "line"),
    );
    const english = confirmedEventShareUrl(
      "",
      `/en/e/abc/created?key=${secret}`,
      "x",
    );

    // Assert
    assert.equal(resultsUrl.includes(secret), true);
    assert.equal(resultsUrl.includes("/results"), true);
    assert.equal(shared, "https://autoki.app/e/abc?s=copy");
    assert.equal(shared.includes(secret), false);
    assert.equal(shared.includes("key="), false);
    assert.equal(shared.includes("/results"), false);
    assert.equal(decodeURIComponent(line).includes("https://autoki.app/en/e/abc?s=line"), true);
    assert.equal(line.includes(secret), false);
    assert.equal(decodeURIComponent(line).includes("/results"), false);
    assert.equal(english, "/en/e/abc?s=confirm-x");
    assert.equal(
      eventShareUrl("https://autoki.app", "/e/abc?internal=1", "copy"),
      "https://autoki.app/e/abc?s=copy",
    );
    assert.equal(english.includes(secret), false);
    assert.equal(answerSharePath("/e/abc/results?key=secret"), "/e/abc");
    assert.equal(answerSharePath("/e/results"), "/e/results");
    assert.equal(answerSharePath("/ko/e/abc/results?key=secret"), "/ko/e/abc");
    assert.equal(answerSharePath(""), "/");
    assert.equal(eventIdFromEventPath("/e/%E0%A4%A"), null);
    const korean = eventShareUrl("https://autoki.app", `/ko/e/abc/created?key=${secret}`, "copy");
    assert.equal(korean, "https://autoki.app/ko/e/abc?s=copy");
    assert.equal(korean.includes(secret), false);
    assert.equal(korean.includes("key="), false);
    assert.equal(korean.includes("/created"), false);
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
    assert.equal(
      participantCtaHref("ko"),
      "/ko/create?utm_source=event&utm_medium=participant_cta",
    );
    assert.equal(footer, "/en/create?utm_source=event&utm_medium=footer");
    assert.equal(footerHref("ja"), "/create?utm_source=event&utm_medium=footer");
    assert.equal(prefill.template, null);
    assert.equal(prefill.title, null);
    assert.equal(prefill.timezone, null);
    assert.equal(prefill.from, null);
    assert.equal(
      participantCtaHref("ja", "abc"),
      "/create?utm_source=event&utm_medium=participant_cta&from=abc",
    );
    assert.equal(
      participantCtaHref("en", "HiKaAFLmbW"),
      "/en/create?utm_source=event&utm_medium=participant_cta&from=HiKaAFLmbW",
    );
    // A bad id stays a normal pill. The form must not fetch it.
    assert.equal(participantCtaHref("ja", "not an id"), jaHref);
    assert.equal(participantCtaHref("ja", "../secret"), jaHref);
  });

  it("sends the answer-done link to create with its own medium and the source event", () => {
    // Arrange
    const jaHref = answerDoneCreateHref("ja", "abc");
    const enHref = answerDoneCreateHref("en", "HiKaAFLmbW");
    const koHref = answerDoneCreateHref("ko", "abc");
    const bare = answerDoneCreateHref("en");

    // Act
    const prefill = parseCreatePrefill(enHref.split("?")[1] ?? "");

    // Assert
    assert.equal(jaHref, "/create?utm_source=event&utm_medium=answer_done&from=abc");
    assert.equal(
      enHref,
      "/en/create?utm_source=event&utm_medium=answer_done&from=HiKaAFLmbW",
    );
    assert.equal(koHref, "/ko/create?utm_source=event&utm_medium=answer_done&from=abc");
    assert.equal(bare, "/en/create?utm_source=event&utm_medium=answer_done");
    assert.equal(answerDoneCreateHref("ja", "has.dot"), answerDoneCreateHref("ja"));
    assert.equal(ANSWER_DONE_CREATE_PLACEMENT, "answer_done_create");
    assert.equal(ANSWER_DONE_TEMPLATE_PLACEMENT, "answer_done_template");
    assert.equal(ANSWER_DONE_UTM_MEDIUM, "answer_done");
    assert.equal(jaHref.includes("answer_done_create"), false);
    assert.equal(prefill.template, null);
    assert.equal(prefill.title, null);
    assert.equal(prefill.timezone, null);
    assert.equal(prefill.from, "HiKaAFLmbW");
    assert.equal(isParticipantCreateWelcome(jaHref.split("?")[1] ?? ""), true);
    assert.equal(isParticipantCreateWelcome(enHref.split("?")[1] ?? ""), true);
    assert.equal(isParticipantCreateWelcome(koHref.split("?")[1] ?? ""), true);
    assert.equal(eventIdFromEventPath("/e/abc"), "abc");
    assert.equal(eventIdFromEventPath("/en/e/HiKaAFLmbW"), "HiKaAFLmbW");
    assert.equal(eventIdFromEventPath("/ko/e/abc"), "abc");
    assert.equal(eventIdFromEventPath("/e/abc?key=secret"), "abc");
    assert.equal(eventIdFromEventPath("/en/e/abc/results"), "abc");
    assert.equal(eventIdFromEventPath("/e/has.dot"), null);
    assert.equal(eventIdFromEventPath("/create"), null);
  });

  it("greets participant create links and leaves footer, other campaigns, and prefill alone", () => {
    // Arrange
    const answerDone = "utm_source=event&utm_medium=answer_done";
    const afterSubmit = "utm_source=event&utm_medium=participant_after_submit";
    const pill = "?utm_source=event&utm_medium=participant_cta";
    const withPrefill = `${answerDone}&tz=Asia/Tokyo&title=Tokyo%20sync&template=meeting`;

    // Act
    const prefill = parseCreatePrefill(withPrefill);

    // Assert — the greeting is the invitee create links, including links already sent
    assert.equal(isParticipantCreateWelcome(answerDone), true);
    assert.equal(isParticipantCreateWelcome(afterSubmit), true);
    assert.equal(PARTICIPANT_AFTER_SUBMIT_PLACEMENT, "participant_after_submit");
    assert.equal(isParticipantCreateWelcome(pill), true);
    assert.equal(isParticipantCreateWelcome(withPrefill), true);
    assert.equal(isParticipantCreateWelcome("utm_source=event&utm_medium=footer"), false);
    assert.equal(
      isParticipantCreateWelcome("utm_source=event&utm_medium=organizer_copy&from=abc"),
      false,
    );
    assert.equal(
      isParticipantCreateWelcome("utm_source=newsletter&utm_medium=participant_after_submit"),
      false,
    );
    assert.equal(isParticipantCreateWelcome(""), false);
    assert.equal(prefill.timezone, "Asia/Tokyo");
    assert.equal(prefill.title, "Tokyo sync");
    assert.equal(prefill.template, "meeting");
    assert.equal(prefill.from, null);
    assert.equal(parseCreatePrefill("?from=not an id").from, null);
    assert.equal(parseCreatePrefill("?from=").from, null);
  });

  it("sends the organizer to create with the public id and never a secret", () => {
    // Arrange
    const secret = "organizer-secret-key";
    const jaHref = organizerCopyHref("ja", "abc");
    const enHref = organizerCopyHref("en", "HiKaAFLmbW");
    const koHref = organizerCopyHref("ko", "abc");

    // Act
    const prefill = parseCreatePrefill(jaHref.split("?")[1] ?? "");

    // Assert
    assert.equal(jaHref, "/create?utm_source=event&utm_medium=organizer_copy&from=abc");
    assert.equal(
      enHref,
      "/en/create?utm_source=event&utm_medium=organizer_copy&from=HiKaAFLmbW",
    );
    assert.equal(koHref, "/ko/create?utm_source=event&utm_medium=organizer_copy&from=abc");
    assert.equal(ORGANIZER_COPY_PLACEMENT, "organizer_copy");
    assert.equal(jaHref.includes(ORGANIZER_COPY_PLACEMENT), true);
    assert.equal(prefill.from, "abc");
    assert.equal(prefill.template, null);
    assert.equal(isParticipantCreateWelcome(jaHref.split("?")[1] ?? ""), false);
    assert.equal(jaHref.includes(secret), false);
    assert.equal(jaHref.includes("key="), false);
    assert.equal(jaHref.includes("organizer_key"), false);
    // A query or a path is not a public id, so the link still opens create.
    assert.equal(
      organizerCopyHref("ja", "key=secret"),
      "/create?utm_source=event&utm_medium=organizer_copy",
    );
    assert.equal(organizerCopyHref("ja", "../secret"), organizerCopyHref("ja"));
    assert.equal(organizerCopyHref("en"), "/en/create?utm_source=event&utm_medium=organizer_copy");
    assert.equal(fieldsFromShareAlias("confirm-nope"), null);
  });
});
