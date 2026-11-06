import type { Locale } from "@/lib/i18n/messages";
import { createPath } from "@/lib/i18n/paths";

/** Channels that put `utm_medium=share` on a public event URL. */
export const SHARE_CHANNELS = ["line", "x", "copy", "webshare"] as const;

export type ShareChannel = (typeof SHARE_CHANNELS)[number];

/** Medium stored for every public event share. Source is the {@link ShareChannel}. */
export const SHARE_UTM_MEDIUM = "share";

const LINE_SHARE_ENDPOINT = "https://social-plugins.line.me/lineit/share";
const X_SHARE_ENDPOINT = "https://x.com/intent/tweet";

/**
 * Public event URL with the channel's utm tags, and no other query.
 *
 * {@link EventShareActions} and the copy buttons on the created and results
 * pages call this. A `key` on `path` is dropped so the organizer secret
 * cannot ride along when someone shares the answer link.
 *
 * @param origin - `window.location.origin`, or `""` during SSR.
 * @param path - Locale event path such as `/e/abc` or `/en/e/abc`.
 * @param source - Which button produced the link.
 * @returns Absolute URL when `origin` is set, otherwise a path plus query.
 * @example
 * ```ts
 * eventShareUrl("https://autoki.app", "/e/abc", "line");
 * ```
 */
export function eventShareUrl(origin: string, path: string, source: ShareChannel): string {
  // Query on `path` is dropped so a results `key` cannot leak onto a public share.
  const pathname = path.split("#")[0]?.split("?")[0] || "/";
  const url = new URL(pathname, `${origin.replace(/\/+$/, "") || "https://autoki.app"}/`);
  url.searchParams.set("utm_source", source);
  url.searchParams.set("utm_medium", SHARE_UTM_MEDIUM);
  if (!origin) return `${url.pathname}${url.search}`;
  return url.toString();
}

/**
 * LINE share plugin URL for one already-tracked event page.
 *
 * The created page opens this so a Japanese group chat keeps `utm_source=line`.
 * Only the `url` parameter is set; LINE unfurls the event card from that URL.
 *
 * @param pageUrl - Absolute event URL from {@link eventShareUrl} with source `line`.
 * @returns `https://social-plugins.line.me/lineit/share?url=...`
 * @example
 * ```ts
 * lineShareHref("https://autoki.app/e/abc?utm_source=line&utm_medium=share");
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
 * xShareHref("https://autoki.app/e/abc?utm_source=x&utm_medium=share", "When are you free?");
 * ```
 */
export function xShareHref(pageUrl: string, text: string): string {
  const endpoint = new URL(X_SHARE_ENDPOINT);
  endpoint.searchParams.set("text", text);
  endpoint.searchParams.set("url", pageUrl);
  return endpoint.toString();
}

/**
 * Create-form link for the prompt shown after someone answers.
 *
 * {@link ParticipantCreateCta} renders this. The query is only utm, so
 * {@link parseCreatePrefill} still opens a blank form.
 *
 * @param locale - UI language. English stays under `/en`.
 * @returns `/create` or `/en/create` plus `utm_source=event&utm_medium=participant_cta`.
 * @example
 * ```ts
 * participantCtaHref("ja");
 * ```
 */
export function participantCtaHref(locale: Locale): string {
  return trackedCreateHref(locale, "participant_cta");
}

/** Analytics `placement` for {@link ParticipantAfterSubmitCard}. Same string as its utm medium. */
export const PARTICIPANT_AFTER_SUBMIT_PLACEMENT = "participant_after_submit" as const;

/**
 * Create-form link for the card shown the moment an answer is saved.
 *
 * {@link ParticipantAfterSubmitCard} renders this. Medium matches
 * {@link PARTICIPANT_AFTER_SUBMIT_PLACEMENT} so the next page view is not
 * mixed with the older {@link participantCtaHref} pill. The query is only
 * utm, so {@link parseCreatePrefill} still opens a blank form.
 *
 * @param locale - UI language. English stays under `/en`.
 * @returns `/create` or `/en/create` plus `utm_source=event&utm_medium=participant_after_submit`.
 * @example
 * ```ts
 * participantAfterSubmitHref("en");
 * ```
 */
export function participantAfterSubmitHref(locale: Locale): string {
  return trackedCreateHref(locale, PARTICIPANT_AFTER_SUBMIT_PLACEMENT);
}

/**
 * Whether `/create` should greet someone who just left an invitee page.
 *
 * {@link CreateEventForm} reads this from the query on mount. Only the
 * post-answer card and the older participant pill qualify. Footer and other
 * campaigns stay a normal form. {@link parseCreatePrefill} is unchanged, so
 * `title` and `template` still fill the fields when those params are present.
 *
 * @param search - Query string with or without a leading `?`.
 * @returns True when `utm_source` is `event` and the medium is a participant create link.
 * @example
 * ```ts
 * isParticipantCreateWelcome("utm_source=event&utm_medium=participant_after_submit");
 * ```
 */
export function isParticipantCreateWelcome(search: string): boolean {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  if (params.get("utm_source") !== "event") return false;
  const medium = params.get("utm_medium");
  // The two invitee prompts. A footer click is a different visit.
  return medium === "participant_cta" || medium === PARTICIPANT_AFTER_SUBMIT_PLACEMENT;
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

function trackedCreateHref(
  locale: Locale,
  medium: "participant_cta" | "participant_after_submit" | "footer",
): string {
  const params = new URLSearchParams({
    utm_source: "event",
    utm_medium: medium,
  });
  return `${createPath(locale)}?${params.toString()}`;
}
