import type { Locale } from "@/lib/i18n/messages";
import { createPath } from "@/lib/i18n/paths";
import { isPublicId } from "@/lib/public-id";

/** Channels that record a share open. Source is the channel, medium is `share`. */
export const SHARE_CHANNELS = ["line", "x", "copy", "webshare"] as const;

export type ShareChannel = (typeof SHARE_CHANNELS)[number];

/** Medium stored for every public event share. Source is the {@link ShareChannel}. */
export const SHARE_UTM_MEDIUM = "share";

/**
 * Medium on a link that says the time is already chosen.
 *
 * {@link confirmedEventShareUrl} writes this inside {@link SHARE_QUERY_KEY}
 * as `s=confirm-copy`. A first invite stays on {@link SHARE_UTM_MEDIUM} so
 * the two opens stay apart in the utm table.
 */
export const CONFIRM_SHARE_MEDIUM = "confirm";

/**
 * Prefix that marks a decided-time share inside {@link SHARE_QUERY_KEY}.
 *
 * {@link confirmedEventShareUrl} writes `confirm-copy`. {@link fieldsFromShareAlias}
 * restores the channel as the source and {@link CONFIRM_SHARE_MEDIUM} as the medium.
 */
export const CONFIRM_SHARE_QUERY_PREFIX = "confirm-";

/**
 * Short query on a link a person will read.
 *
 * {@link eventShareUrl} writes `?s=copy` instead of `utm_source` and
 * `utm_medium`. {@link utmFromSearchParams} expands it back, so the utm
 * table and the "not a direct burst" check stay on the same two fields.
 * Older links that still carry `utm_*` keep working.
 */
export const SHARE_QUERY_KEY = "s";

const LINE_SHARE_ENDPOINT = "https://social-plugins.line.me/lineit/share";
const X_SHARE_ENDPOINT = "https://x.com/intent/tweet";

/**
 * Public event URL with a short share mark, and no other query.
 *
 * {@link EventShareActions} and the copy buttons on the created and results
 * pages call this. The mark is {@link SHARE_QUERY_KEY}, not a visible
 * `utm_*` pair. A `key` on `path` is dropped, and `/results`, `/created`,
 * and `/edit` are removed, so the organizer secret cannot ride along and
 * the link stays the participant page `/e/<id>`.
 *
 * @param origin - `window.location.origin`, or `""` during SSR.
 * @param path - Locale event path such as `/e/abc` or `/en/e/abc`.
 * @param source - Which button produced the link.
 * @returns Absolute URL when `origin` is set, otherwise a path plus query.
 * @example
 * ```ts
 * eventShareUrl("https://autoki.app", "/e/abc", "copy");
 * ```
 */
export function eventShareUrl(origin: string, path: string, source: ShareChannel): string {
  const url = shareUrl(origin, path);
  url.searchParams.set(SHARE_QUERY_KEY, source);
  if (!origin) return `${url.pathname}${url.search}`;
  return url.toString();
}

/**
 * Public event URL for a message that says the time is already set.
 *
 * {@link ConfirmedSchedule} puts this in the paste, and the LINE / X
 * buttons on that card use it too. The query is `s=confirm-copy`, the same
 * short shape as a first invite. {@link fieldsFromShareAlias} restores
 * source `copy` and medium {@link CONFIRM_SHARE_MEDIUM}, so a reopen after
 * the decision is not mixed with the first invite. The organizer secret on
 * `path` is dropped, and organizer-only tails are removed, same as
 * {@link eventShareUrl}.
 *
 * @param origin - `window.location.origin`, or `""` during SSR.
 * @param path - Locale event path such as `/e/abc` or `/en/e/abc`.
 * @param source - Which button produced the link. The paste uses `copy`.
 * @returns Absolute URL when `origin` is set, otherwise a path plus query.
 * @example
 * ```ts
 * confirmedEventShareUrl("https://autoki.app", "/e/abc", "copy");
 * ```
 */
export function confirmedEventShareUrl(origin: string, path: string, source: ShareChannel): string {
  const url = shareUrl(origin, path);
  url.searchParams.set(SHARE_QUERY_KEY, `${CONFIRM_SHARE_QUERY_PREFIX}${source}`);
  if (!origin) return `${url.pathname}${url.search}`;
  return url.toString();
}

/**
 * Restore source and medium from the short `s` query.
 *
 * {@link utmFromSearchParams} calls this after explicit `utm_*` values win.
 * `s=copy` is a first invite. `s=confirm-copy` is the decided-time message.
 * Anything else is not a campaign.
 *
 * @param alias - Raw `s` value, already length-checked.
 * @returns Channel plus medium, or null when `s` is not one of ours.
 * @example
 * ```ts
 * fieldsFromShareAlias("confirm-copy");
 * ```
 */
export function fieldsFromShareAlias(
  alias: string,
): { source: ShareChannel; medium: string } | null {
  if ((SHARE_CHANNELS as readonly string[]).includes(alias)) {
    return { source: alias as ShareChannel, medium: SHARE_UTM_MEDIUM };
  }
  // Decided-time links keep the channel after the prefix.
  if (!alias.startsWith(CONFIRM_SHARE_QUERY_PREFIX)) return null;
  const source = alias.slice(CONFIRM_SHARE_QUERY_PREFIX.length);
  if (!(SHARE_CHANNELS as readonly string[]).includes(source)) return null;
  return { source: source as ShareChannel, medium: CONFIRM_SHARE_MEDIUM };
}

/**
 * Event URL with no query yet.
 *
 * {@link eventShareUrl} and {@link confirmedEventShareUrl} both start
 * here so a results `key` cannot ride along on a public link.
 *
 * @param origin - Browser origin, or `""` before hydration.
 * @param path - Locale event path. Query and hash are ignored.
 * @returns A URL object. Callers add the campaign params.
 */
/**
 * Answer-page path for a link people will open.
 *
 * The results address is `/e/<id>/results?key=...`. {@link shareUrl} calls
 * this so a share control that still has that address sends `/e/<id>` and
 * drops the organizer secret.
 *
 * @param path - Event path, query and hash allowed.
 * @returns Pathname of `/e/<id>` or `/en/e/<id>`. Other paths are query-free only.
 * @example
 * ```ts
 * answerSharePath("/e/abc/results?key=secret");
 * ```
 */
export function answerSharePath(path: string): string {
  const pathname = path.split("#")[0]?.split("?")[0] || "/";
  // Organizer screens sit after the public id. The id itself is left alone.
  return pathname.replace(/^(\/(?:(?:en|ko)\/)?e\/[^/]+)\/(?:results|created|edit)\/?$/, "$1");
}

function shareUrl(origin: string, path: string): URL {
  // Query is dropped, and `/results` is not the link invitees open.
  const pathname = answerSharePath(path);
  return new URL(pathname, `${origin.replace(/\/+$/, "") || "https://autoki.app"}/`);
}

/**
 * LINE share plugin URL for one already-tracked event page.
 *
 * The created page opens this so a Japanese group chat keeps `s=line`.
 * Only the `url` parameter is set; LINE unfurls the event card from that URL.
 *
 * @param pageUrl - Absolute event URL from {@link eventShareUrl} with source `line`.
 * @returns `https://social-plugins.line.me/lineit/share?url=...`
 * @example
 * ```ts
 * lineShareHref("https://autoki.app/e/abc?s=line");
 * ```
 */
export function lineShareHref(pageUrl: string): string {
  const endpoint = new URL(LINE_SHARE_ENDPOINT);
  endpoint.searchParams.set("url", pageUrl);
  return endpoint.toString();
}

/**
 * X compose URL for one already-tracked event page.
 *
 * {@link EventShareActions} uses this. `text` is the invite sentence;
 * `url` is the event link so the post is not a bare URL.
 *
 * @param pageUrl - Absolute event URL from {@link eventShareUrl} with source `x`.
 * @param text - Short invite, without a second copy of the URL.
 * @returns `https://x.com/intent/tweet?text=...&url=...`
 * @example
 * ```ts
 * xShareHref("https://autoki.app/e/abc?s=x", "When are you free?");
 * ```
 */
export function xShareHref(pageUrl: string, text: string): string {
  const endpoint = new URL(X_SHARE_ENDPOINT);
  endpoint.searchParams.set("text", text);
  endpoint.searchParams.set("url", pageUrl);
  return endpoint.toString();
}

/**
 * Public event id on an invitee path.
 *
 * {@link ParticipantAfterSubmitCard} receives `/e/abc` or `/en/e/abc`.
 * The id is checked with {@link isPublicId} so a crafted path cannot put
 * an arbitrary `from` on the create link.
 *
 * @param eventPath - Locale event path, query and hash allowed.
 * @returns The id, or null when the path is not an event or the id is not public.
 * @example
 * ```ts
 * eventIdFromEventPath("/en/e/abc");
 * ```
 */
export function eventIdFromEventPath(eventPath: string): string | null {
  // split always returns a string at [0].
  /* v8 ignore next */
  const pathname = eventPath.split("#")[0]?.split("?")[0] ?? "";
  const match = /^\/(?:(?:en|ko)\/)?e\/([^/]+)/.exec(pathname);
  if (!match?.[1]) return null;
  let id = match[1];
  try {
    id = decodeURIComponent(id);
  } catch {
    return null;
  }
  return isPublicId(id) ? id : null;
}

/**
 * Create-form link for the prompt shown after someone answers.
 *
 * {@link ParticipantCreateCta} renders this. `from` is the event they
 * answered, when that id is a public id, so `/create` can copy its settings.
 *
 * @param locale - UI language. English stays under `/en`.
 * @param eventId - Public event id. Omitted when missing or not a public id.
 * @returns `/create` or `/en/create` plus `utm_source=event&utm_medium=participant_cta`.
 * @example
 * ```ts
 * participantCtaHref("ja", "abc");
 * ```
 */
export function participantCtaHref(locale: Locale, eventId?: string | null): string {
  return trackedCreateHref(locale, "participant_cta", eventId);
}

/**
 * Older `utm_medium` for the post-answer card.
 *
 * New clicks use {@link ANSWER_DONE_UTM_MEDIUM}. This stays so a link that
 * was already opened still gets the create-page greeting.
 */
export const PARTICIPANT_AFTER_SUBMIT_PLACEMENT = "participant_after_submit" as const;

/** `cta_click` placement for the link shown the moment an answer is saved. */
export const ANSWER_DONE_CREATE_PLACEMENT = "answer_done_create" as const;

/**
 * `cta_click` placement for a use-case chip on that same card.
 *
 * {@link ParticipantAfterSubmitCard} renders the chips. The value is the
 * occasion id (`bonenkai`), the same `template` metadata home chips store.
 * The generic button stays {@link ANSWER_DONE_CREATE_PLACEMENT}.
 */
export const ANSWER_DONE_TEMPLATE_PLACEMENT = "answer_done_template" as const;

/**
 * `utm_medium` on that link.
 *
 * Shorter than {@link ANSWER_DONE_CREATE_PLACEMENT}. The click event uses
 * the placement. The next page view uses this medium, with the same
 * `utm_source=event` and `from` pattern as {@link participantCtaHref}.
 */
export const ANSWER_DONE_UTM_MEDIUM = "answer_done" as const;

/**
 * Analytics `placement` for {@link OrganizerCopyLink}.
 *
 * The create link uses the same string as `utm_medium`, so a later page view
 * shows up in the summary utm table. It is not a participant prompt.
 */
export const ORGANIZER_COPY_PLACEMENT = "organizer_copy" as const;

/**
 * Create-form link shown the moment an answer is saved.
 *
 * {@link ParticipantAfterSubmitCard} renders this. The medium is
 * {@link ANSWER_DONE_UTM_MEDIUM}, separate from the older
 * {@link participantCtaHref} pill. `from` is the event they answered, so
 * {@link parseCreatePrefill} can copy that event. The path keeps the
 * page locale: Japanese stays `/create`, English `/en/create`, Korean `/ko/create`.
 *
 * @param locale - UI language taken from the answer page URL.
 * @param eventId - Public event id. Omitted when missing or not a public id.
 * @returns Locale create path plus `utm_source=event&utm_medium=answer_done`.
 * @example
 * ```ts
 * answerDoneCreateHref("en", "abc");
 * ```
 */
export function answerDoneCreateHref(locale: Locale, eventId?: string | null): string {
  return trackedCreateHref(locale, ANSWER_DONE_UTM_MEDIUM, eventId);
}

/**
 * Create-form link for an organizer starting the next gathering from this one.
 *
 * {@link OrganizerCopyLink} renders this on the created, results, and edit
 * screens. `from` is the public event id, so {@link parseCreatePrefill} can
 * copy its settings. The organizer secret is never accepted here: only a
 * public id is written, and `key` is not a parameter.
 *
 * @param locale - UI language. Korean stays under `/ko`.
 * @param eventId - Public event id. Omitted when missing or not a public id.
 * @returns `/create`, `/en/create`, or `/ko/create` plus `utm_source=event&utm_medium=organizer_copy`.
 * @example
 * ```ts
 * organizerCopyHref("ja", "abc");
 * ```
 */
export function organizerCopyHref(locale: Locale, eventId?: string | null): string {
  return trackedCreateHref(locale, ORGANIZER_COPY_PLACEMENT, eventId);
}

/**
 * Whether `/create` should greet someone who just left an invitee page.
 *
 * {@link CreateEventForm} reads this from the query on mount. Only the
 * post-answer link and the older participant pill qualify. Footer,
 * {@link organizerCopyHref}, and other campaigns stay a normal form so an
 * organizer is not greeted as someone who just answered. `title` and
 * `template` still fill the fields when those params are present. `from` is
 * a separate copy of the public event. Links already sent with
 * `participant_after_submit` still qualify.
 *
 * @param search - Query string with or without a leading `?`.
 * @returns True when `utm_source` is `event` and the medium is a participant create link.
 * @example
 * ```ts
 * isParticipantCreateWelcome("utm_source=event&utm_medium=answer_done");
 * ```
 */
export function isParticipantCreateWelcome(search: string): boolean {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  if (params.get("utm_source") !== "event") return false;
  const medium = params.get("utm_medium");
  // Invitee prompts only. Organizer copy and the footer are different visits.
  return (
    medium === "participant_cta" ||
    medium === PARTICIPANT_AFTER_SUBMIT_PLACEMENT ||
    medium === ANSWER_DONE_UTM_MEDIUM
  );
}

/**
 * Create-form link for the small brand line on the invitee page.
 *
 * {@link ParticipantFooter} renders this. Medium is `footer` so it stays
 * distinct from the post-answer button in the utm breakdown.
 *
 * @param locale - UI language.
 * @returns `/create` or `/en/create` plus `utm_source=event&utm_medium=footer`.
 * @example
 * ```ts
 * footerHref("en");
 * ```
 */
export function footerHref(locale: Locale): string {
  return trackedCreateHref(locale, "footer");
}

/**
 * Invite text with break points inside the URL.
 *
 * {@link EventShareActions} renders this. A phone was splitting `?s=copy`
 * in the middle. The clipboard still copies the raw invite.
 *
 * @param invite - Full message, including the URL.
 * @param url - URL substring to soften. An empty URL only trims the text.
 * @returns Trimmed text. The URL gains a zero-width space after `/` and before `?` and `&`.
 * @example
 * ```ts
 * wrapInviteText("来てね\nhttps://autoki.app/e/abc?s=copy", "https://autoki.app/e/abc?s=copy");
 * ```
 */
export function wrapInviteText(invite: string, url: string): string {
  const text = invite.trim();
  // No URL to split, or the message does not contain it.
  if (url.length === 0 || !text.includes(url)) return text;
  const wrapped = url
    .replaceAll("/", "/\u200b")
    .replaceAll("?", "\u200b?")
    .replaceAll("&", "\u200b&");
  return text.replace(url, wrapped);
}

function trackedCreateHref(
  locale: Locale,
  medium: "participant_cta" | "answer_done" | "footer" | "organizer_copy",
  eventId?: string | null,
): string {
  const params = new URLSearchParams({
    utm_source: "event",
    utm_medium: medium,
  });
  // A bad id is dropped. The link still opens create, just without a copy.
  if (eventId && isPublicId(eventId)) params.set("from", eventId);
  return `${createPath(locale)}?${params.toString()}`;
}
