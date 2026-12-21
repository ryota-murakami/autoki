export const ANALYTICS_TYPES = [
  "page_view",
  /** Sent only after a few seconds visible, or the first interaction. Not a page view. */
  "page_engage",
  "create_event",
  "share_open",
  "availability_submit",
  /** First mark of yes / maybe / no on an answer page, once per tab and event. */
  "answer_slot_pick",
  /** First non-empty display name on an answer page, once per tab and event. */
  "answer_name_input",
  /** Submit pressed, but the answer failed validation. Once per reason per tab. */
  "answer_submit_invalid",
  /** First non-empty title typed on the create form. Once per page load. */
  "create_title_input",
  /** First date, day, or datetime the organizer picks. Once per page load. */
  "create_date_pick",
  /** First change of a start/end time range. Once per page load. */
  "create_time_change",
  /** Create pressed, but the event failed validation. Once per reason per page load. */
  "create_submit_invalid",
  /**
   * A new event left days out of its range. Metadata `excluded_days` is the count.
   * Edits do not emit this. A create that keeps every day does not either.
   */
  "create_range_exclude",
  "best_slot_view",
  "demo_view",
  "demo_complete",
  "cta_click",
  /**
   * A click on a language control (header, suggestion banner, or the root 404).
   * Metadata is `from`, `to`, and `path`. The arrival redirect does not emit this.
   */
  "language_switch",
  "calendar_add",
  /** Organizer saved settings on an existing event. Not a new event. */
  "event_edit",
  /** Organizer turned たぶん on or off. Metadata is `{from,to,had_existing_maybe}`. */
  "settings_maybe_toggled",
  /** Organizer set the one confirmed slot. Clearing it is not this event. */
  "slot_confirm",
  /** Organizer copied the decided-time message. Not a share-button click. */
  "confirm_share_copy",
  /**
   * Organizer pressed copy, LINE, X, or the device share sheet for the answer link.
   * Metadata is `eventId`, `placement` (`created` | `results` | `confirm`), and
   * `channel` (`copy` | `line` | `x` | `native`). The decided-time paste stays
   * `confirm_share_copy` and is not also this event.
   */
  "share_click",
  /** The create form showed the “fix the event you just made” notice. */
  "recreate_hint_view",
  /** The visitor opened the edit page from that notice. */
  "recreate_hint_edit",
  /** Create was about to repeat a title from the last hour, so the confirm opened. */
  "recreate_confirm_view",
  /** The visitor chose to edit the earlier event instead of creating another. */
  "recreate_confirm_edit",
  /** The visitor chose to create a new event after that confirm. */
  "recreate_confirm_new",
  /**
   * `/create` put back an unfinished form from this browser.
   * Once per restore. The title and the other field values are not sent.
   */
  "create_draft_restored",
] as const;

export type AnalyticsType = (typeof ANALYTICS_TYPES)[number];

export type AnalyticsPayload = {
  type: AnalyticsType;
  metadata?: Record<string, unknown>;
  visitorId?: string | null;
  path?: string | null;
  referrerHost?: string | null;
  uaClass?: "bot" | "mobile" | "desktop" | null;
  /** 1 when the browser carries the internal-traffic cookie. */
  internal?: number | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  /** Landing `?ref=` or `producthunt` when the referrer host is producthunt.com. */
  ref?: string | null;
  /** Primary Accept-Language subtag, e.g. `ja`. Never the raw header. */
  language?: string | null;
  /** ISO country code from `x-vercel-ip-country`. Never an IP address. */
  country?: string | null;
};

/**
 * Validate incoming analytics type strings from the ingest API.
 *
 * @param value - Raw `type` field from the request body.
 * @returns Whether `value` is a known {@link AnalyticsType}.
 * @example
 * ```ts
 * isAnalyticsType("page_view");
 * ```
 */
export function isAnalyticsType(value: string): value is AnalyticsType {
  return ANALYTICS_TYPES.includes(value as AnalyticsType);
}
