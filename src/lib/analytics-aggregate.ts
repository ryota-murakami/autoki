import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { isAnalyticsType, type AnalyticsType } from "./analytics-types";
import { isPublicId } from "./public-id";
import { eventIdFromEventPath } from "./share-links";
import {
  countryFromVercelHeader,
  primaryLanguageSubtag,
  isLoopbackReferrerHost,
  refFromReferrerHost,
  referrerHost,
  sanitizePath,
  sanitizeRef,
} from "./analytics-shared";

export const BREAKDOWN_LIMIT = 20;
export const DIRECT_REFERRER_HOST = "(direct)";
export const UNKNOWN_PATH = "(unknown)";
/** Device, language, or country when the row has no usable value. */
export const UNKNOWN_BREAKDOWN = "(unknown)";
export const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export type AnalyticsRow = {
  type: string;
  createdAt: string;
  visitorId?: string | null;
  path?: string | null;
  referrerHost?: string | null;
  metadata?: string | null;
  uaClass?: string | null;
  internal?: number | boolean | string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  ref?: string | null;
  /** Primary language subtag already stored on the row, if any. */
  language?: string | null;
  /** Country code already stored on the row, if any. */
  country?: string | null;
};

export type DailySummary = {
  date: string;
  pageViews: number;
  uniqueVisitors: number;
  /** Distinct visitors with a human `page_engage` that day. */
  engagedVisitors: number;
  eventsCreated: number;
  shareOpens: number;
  availabilitySubmissions: number;
  /** First slot marks on an answer page (`answer_slot_pick`). Once per visitor tab. */
  answerSlotPicks: number;
  /** First display-name entry on an answer page (`answer_name_input`). */
  answerNameInputs: number;
  /** Submits that failed validation (`answer_submit_invalid`). */
  answerSubmitInvalids: number;
  /** First title typed on the create form (`create_title_input`). Once per page load. */
  createTitleInputs: number;
  /** First date, day, or datetime picked (`create_date_pick`). Once per page load. */
  createDatePicks: number;
  /** First start/end time change (`create_time_change`). Once per page load. */
  createTimeChanges: number;
  /** Create submits that failed validation (`create_submit_invalid`). */
  createSubmitInvalids: number;
  bestSlotViews: number;
  demoViews: number;
  demoCompletions: number;
  /** Clicks on participant create prompts (post-answer CTA and footer). */
  ctaClicks: number;
  /** Google Calendar and .ics downloads (`metadata.type` is `google` or `ics`). */
  calendarAdds: number;
  /** Organizer edits of an existing event (`event_edit`). Not counted as created. */
  eventEdits: number;
  /** Organizer set a final slot (`slot_confirm`). Clearing a slot is not counted. */
  slotConfirms: number;
  /** Organizer copied the decided-time message (`confirm_share_copy`). */
  confirmShareCopies: number;
  /**
   * Organizer pressed a share control for the answer link (`share_click`).
   * The decided-time paste is `confirmShareCopies`, not this counter.
   */
  shareClicks: number;
  /** `create_event` rows whose metadata `maybe_enabled` is true. */
  maybeEnabled: number;
  /** `create_event` rows whose metadata `maybe_enabled` is false. */
  maybeDisabled: number;
  /** Organizer flipped the たぶん switch (`settings_maybe_toggled`). */
  maybeToggles: number;
  total: number;
  /**
   * Visitors whose whole day in the requested time zone was one direct
   * landing on a deep SEO page or the create form, over in
   * {@link SUSPECTED_CRAWLER_MAX_SPAN_MS}, or one `zh` desktop page view
   * outside Japan with no engage. Left out of this day's human
   * counters. Not included in `total`. On `totals`, this is distinct
   * visitors across the range, the same way `uniqueVisitors` is.
   */
  suspectedCrawler: number;
};

export type SummaryTotals = Omit<DailySummary, "date"> & {
  /** Rows classified as bots. Excluded from pageViews and uniqueVisitors. */
  bots: number;
  /** Rows from browsers flagged with ?internal=1. Excluded from the other totals. */
  internal: number;
  /**
   * Rows from visitors in a same-path burst of bare direct page views.
   * Excluded from page views, unique visitors, and breakdowns. Not part of
   * `bots` or `total`.
   */
  suspectedAutomated: number;
};

/**
 * Bare direct page views at least this close together can be one crawler burst.
 * One minute matches the `/en/create` fleets (about 13–15 visitors).
 */
export const SUSPECTED_BURST_WINDOW_MS = 60_000;

/**
 * Distinct bare visitors inside {@link SUSPECTED_BURST_WINDOW_MS} on one path.
 *
 * The fleets were 13–15. Eight stays under that floor and above a few people
 * opening one shared link in the same minute.
 */
export const SUSPECTED_BURST_MIN_VISITORS = 8;

/**
 * Quiet one-page landings longer than this stay in the human count.
 *
 * The automated fleet finishes `page_view` → `page_engage` in about 4–7
 * seconds, just after {@link ENGAGE_VISIBLE_MS}. Fifteen seconds stays above
 * that gap and below someone who leaves and opens the same URL again later
 * the same day. {@link findSuspectedCrawlerByDay} compares the first and last
 * direct view or engage on that day.
 */
export const SUSPECTED_CRAWLER_MAX_SPAN_MS = 15_000;

/**
 * Same-day visitors who share a language and a device before a dispersed
 * one-page fleet is treated as {@link suspectedCrawler}.
 *
 * Eight matches {@link SUSPECTED_BURST_MIN_VISITORS}: above a handful of real
 * visitors (the zh days before this fleet were 0–2) and below the 2026-11-21
 * leak (26 zh desktop bounces on home and diary). {@link findSuspectedCrawlerByDay}
 * counts only single direct page views with no engage and no other event.
 */
export const DISTRIBUTED_CRAWLER_MIN_VISITORS = 8;

/**
 * Distinct documents that fleet must touch.
 *
 * One or two URLs can be a shared link whose referrer was stripped. The
 * 2026-11-21 visitors were spread across `/ko` and many diary posts.
 * {@link findSuspectedCrawlerByDay} compares {@link normalizeLandingPath}.
 */
export const DISTRIBUTED_CRAWLER_MIN_PATHS = 3;

/**
 * Distinct countries in the fleet.
 *
 * The leak rotated through CN, SG, HK, MX, US, DK, and FR. A single-country
 * audience, including a day of Japanese diary readers, stays human.
 */
export const DISTRIBUTED_CRAWLER_MIN_COUNTRIES = 4;

/**
 * Largest country's share of the fleet. Above this the group is one place.
 *
 * 70% keeps the 2026-11-21 mix (CN was about half) and rejects a group that
 * is almost all one country. Compared as tenths so 7/10 stays under the cap.
 */
export const DISTRIBUTED_CRAWLER_MAX_TOP_COUNTRY_SHARE = 0.7;

export type PathBreakdown = {
  path: string;
  pageViews: number;
  uniqueVisitors: number;
  /** Distinct visitors who engaged on this path. */
  engagedVisitors: number;
};

export type DeviceBreakdown = {
  device: string;
  pageViews: number;
  uniqueVisitors: number;
};

export type LanguageBreakdown = {
  language: string;
  pageViews: number;
  uniqueVisitors: number;
};

export type CountryBreakdown = {
  country: string;
  pageViews: number;
  uniqueVisitors: number;
};

export type ReferrerBreakdown = {
  host: string;
  pageViews: number;
  uniqueVisitors: number;
};

export type UtmBreakdown = {
  source: string;
  medium: string;
  campaign: string;
  pageViews: number;
  uniqueVisitors: number;
};

export type RefBreakdown = {
  ref: string;
  pageViews: number;
  uniqueVisitors: number;
};

/**
 * `create_event` rows with no usable `metadata.template`.
 *
 * Blank forms and rows saved before the template field land here, so
 * {@link AnalyticsAggregate.createsByTemplate} still adds up to `eventsCreated`.
 */
export const CREATE_TEMPLATE_NONE = "(none)";

/** Human creates grouped by the occasion id stored on `create_event`. */
export type TemplateBreakdown = {
  template: string;
  eventsCreated: number;
};

export type AnalyticsAggregate = {
  daily: DailySummary[];
  totals: SummaryTotals;
  paths: PathBreakdown[];
  referrers: ReferrerBreakdown[];
  utm: UtmBreakdown[];
  refs: RefBreakdown[];
  devices: DeviceBreakdown[];
  languages: LanguageBreakdown[];
  countries: CountryBreakdown[];
  /** Human `create_event` rows by occasion id. `(none)` is a form with no template. */
  createsByTemplate: TemplateBreakdown[];
};

/**
 * Accept IANA time zones and fall back to UTC when the value is invalid.
 *
 * @param tz - Optional `tz` query param (e.g. `Asia/Tokyo`).
 * @returns A time zone `Intl` accepts, or `"UTC"`.
 * @example
 * ```ts
 * resolveTimeZone("Asia/Tokyo");
 * ```
 */
export function resolveTimeZone(tz: string | null | undefined): string {
  if (!tz || tz === "UTC") return "UTC";

  try {
    Intl.DateTimeFormat("en-US", { timeZone: tz }).format(new Date());
    return tz;
  } catch {
    return "UTC";
  }
}

/**
 * Calendar date for an event instant in the requested time zone.
 *
 * UTC keeps the existing `createdAt.slice(0, 10)` behavior. Other zones
 * use {@link formatInTimeZone} so JST days match the owner’s goal.
 *
 * @param iso - ISO-8601 timestamp stored on the row.
 * @param tz - Resolved time zone from {@link resolveTimeZone}.
 * @returns `YYYY-MM-DD` in `tz`.
 * @example
 * ```ts
 * bucketDate("2026-09-09T15:30:00.000Z", "Asia/Tokyo"); // "2026-09-10"
 * ```
 */
export function bucketDate(iso: string, tz: string): string {
  if (tz === "UTC") return iso.slice(0, 10);
  return formatInTimeZone(new Date(iso), tz, "yyyy-MM-dd");
}

/**
 * Inclusive `from`/`to` day bounds interpreted in `tz`, returned as UTC instants.
 *
 * The summary API uses this so `from=2026-09-10&tz=Asia/Tokyo` starts at
 * JST midnight rather than UTC midnight.
 *
 * @param from - Inclusive start day `YYYY-MM-DD`, or null.
 * @param to - Inclusive end day `YYYY-MM-DD`, or null.
 * @param tz - Resolved time zone from {@link resolveTimeZone}.
 * @returns ISO bounds suitable for `created_at` comparisons.
 * @example
 * ```ts
 * analyticsRangeBounds("2026-09-10", "2026-09-10", "Asia/Tokyo");
 * ```
 */
export function analyticsRangeBounds(
  from: string | null,
  to: string | null,
  tz: string,
): { start?: string; end?: string } {
  const start =
    from && DATE_ONLY_PATTERN.test(from)
      ? fromZonedTime(`${from}T00:00:00.000`, tz).toISOString()
      : undefined;
  const end =
    to && DATE_ONLY_PATTERN.test(to)
      ? fromZonedTime(`${to}T23:59:59.999`, tz).toISOString()
      : undefined;
  return { start, end };
}

/**
 * Map a stored analytics type to the summary counter key.
 *
 * @param type - Valid {@link AnalyticsType}.
 * @returns Field on {@link DailySummary} excluding date, totals, visitor sets, and `suspectedCrawler`.
 * `page_engage` is not a counter: it only feeds engaged-visitor sets.
 * @example
 * ```ts
 * typeToSummaryKey("share_open"); // "shareOpens"
 * ```
 */
export function typeToSummaryKey(
  type: Exclude<AnalyticsType, "page_engage">,
): keyof Omit<
  DailySummary,
  "date" | "total" | "uniqueVisitors" | "engagedVisitors" | "suspectedCrawler"
> {
  switch (type) {
    case "page_view":
      return "pageViews";
    case "create_event":
      return "eventsCreated";
    case "share_open":
      return "shareOpens";
    case "availability_submit":
      return "availabilitySubmissions";
    case "answer_slot_pick":
      return "answerSlotPicks";
    case "answer_name_input":
      return "answerNameInputs";
    case "answer_submit_invalid":
      return "answerSubmitInvalids";
    case "create_title_input":
      return "createTitleInputs";
    case "create_date_pick":
      return "createDatePicks";
    case "create_time_change":
      return "createTimeChanges";
    case "create_submit_invalid":
      return "createSubmitInvalids";
    case "best_slot_view":
      return "bestSlotViews";
    case "demo_view":
      return "demoViews";
    case "demo_complete":
      return "demoCompletions";
    case "cta_click":
      return "ctaClicks";
    case "calendar_add":
      return "calendarAdds";
    case "event_edit":
      return "eventEdits";
    case "slot_confirm":
      return "slotConfirms";
    case "confirm_share_copy":
      return "confirmShareCopies";
    case "share_click":
      return "shareClicks";
    case "settings_maybe_toggled":
      return "maybeToggles";
  }
}

function emptyDaily(date: string): DailySummary {
  return {
    date,
    pageViews: 0,
    uniqueVisitors: 0,
    engagedVisitors: 0,
    eventsCreated: 0,
    shareOpens: 0,
    availabilitySubmissions: 0,
    answerSlotPicks: 0,
    answerNameInputs: 0,
    answerSubmitInvalids: 0,
    createTitleInputs: 0,
    createDatePicks: 0,
    createTimeChanges: 0,
    createSubmitInvalids: 0,
    bestSlotViews: 0,
    demoViews: 0,
    demoCompletions: 0,
    ctaClicks: 0,
    calendarAdds: 0,
    eventEdits: 0,
    slotConfirms: 0,
    confirmShareCopies: 0,
    shareClicks: 0,
    maybeEnabled: 0,
    maybeDisabled: 0,
    maybeToggles: 0,
    total: 0,
    suspectedCrawler: 0,
  };
}

function parseMetadata(
  raw: string | null | undefined,
): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as unknown;
    if (!value || typeof value !== "object") return null;
    return value as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * Resolve the path for a row from the dedicated column or legacy metadata JSON.
 *
 * @param row - Persisted analytics row (new or pre-migration).
 * @returns Path string, or {@link UNKNOWN_PATH}.
 * @example
 * ```ts
 * pathFromRow({ type: "page_view", createdAt: "", metadata: '{"path":"/"}' });
 * ```
 */
export function pathFromRow(row: AnalyticsRow): string {
  if (row.path) return row.path;
  const path = sanitizePath(parseMetadata(row.metadata)?.path);
  return path ?? UNKNOWN_PATH;
}

/**
 * Resolve the referrer host from the column or legacy metadata JSON.
 *
 * @param row - Persisted analytics row.
 * @returns Host, {@link DIRECT_REFERRER_HOST}, or a parsed metadata host.
 * @example
 * ```ts
 * referrerFromRow({ type: "page_view", createdAt: "", referrerHost: "t.co" });
 * ```
 */
export function referrerFromRow(row: AnalyticsRow): string {
  if (row.referrerHost) return row.referrerHost;
  const meta = parseMetadata(row.metadata);
  const raw = meta?.referrer;
  const host = typeof raw === "string" ? referrerHost(raw) : null;
  return host ?? DIRECT_REFERRER_HOST;
}

type CountBucket = { pageViews: number; visitors: Set<string> };
type PathCountBucket = CountBucket & { engaged: Set<string> };

type DayAccumulator = {
  summary: DailySummary;
  visitors: Set<string>;
  engaged: Set<string>;
  /** Visitors classified as a single deep-page landing on this day. */
  suspectedCrawler: Set<string>;
};

function dayBucket(byDate: Map<string, DayAccumulator>, date: string): DayAccumulator {
  const existing = byDate.get(date);
  if (existing) return existing;
  const created = {
    summary: emptyDaily(date),
    visitors: new Set<string>(),
    engaged: new Set<string>(),
    suspectedCrawler: new Set<string>(),
  };
  byDate.set(date, created);
  return created;
}

function pathBucketFor(paths: Map<string, PathCountBucket>, path: string): PathCountBucket {
  const existing = paths.get(path);
  if (existing) return existing;
  const created = { pageViews: 0, visitors: new Set<string>(), engaged: new Set<string>() };
  paths.set(path, created);
  return created;
}

function addCount(
  buckets: Map<string, CountBucket>,
  key: string,
  visitorId: string | null | undefined,
): void {
  const bucket = buckets.get(key) ?? { pageViews: 0, visitors: new Set<string>() };
  bucket.pageViews += 1;
  if (visitorId) bucket.visitors.add(visitorId);
  buckets.set(key, bucket);
}

function deviceKey(row: AnalyticsRow): string {
  if (row.uaClass === "mobile" || row.uaClass === "desktop") return row.uaClass;
  return UNKNOWN_BREAKDOWN;
}

function languageKey(row: AnalyticsRow): string {
  return primaryLanguageSubtag(row.language) ?? UNKNOWN_BREAKDOWN;
}

function countryKey(row: AnalyticsRow): string {
  return countryFromVercelHeader(row.country) ?? UNKNOWN_BREAKDOWN;
}

function toPathBreakdown(buckets: Map<string, PathCountBucket>): PathBreakdown[] {
  return [...buckets.entries()]
    .map(([path, bucket]) => ({
      path,
      pageViews: bucket.pageViews,
      uniqueVisitors: bucket.visitors.size,
      engagedVisitors: bucket.engaged.size,
    }))
    .sort((a, b) => {
      const viewDiff = b.pageViews - a.pageViews;
      if (viewDiff !== 0) return viewDiff;
      const engagedDiff = b.engagedVisitors - a.engagedVisitors;
      if (engagedDiff !== 0) return engagedDiff;
      return a.path.localeCompare(b.path);
    })
    .slice(0, BREAKDOWN_LIMIT);
}

function toBreakdown(
  buckets: Map<string, CountBucket>,
  keyName: "host" | "ref" | "device" | "language" | "country",
): Array<Record<string, string | number>> {
  return [...buckets.entries()]
    .map(([key, bucket]) => ({
      [keyName]: key,
      pageViews: bucket.pageViews,
      uniqueVisitors: bucket.visitors.size,
    }))
    .sort((a, b) => {
      const viewDiff = Number(b.pageViews) - Number(a.pageViews);
      if (viewDiff !== 0) return viewDiff;
      return String(a[keyName]).localeCompare(String(b[keyName]));
    })
    .slice(0, BREAKDOWN_LIMIT);
}

/**
 * Roll events into daily totals plus cheap path/referrer breakdowns.
 *
 * `totals.uniqueVisitors` is distinct visitors across the whole range (not
 * the sum of daily uniques). Historical rows without `visitorId` still
 * increment `pageViews` but not visitor counts.
 *
 * @param rows - Events already filtered to the requested range.
 * @param tz - Resolved time zone used for day buckets.
 * @param options.includeSuspected - When true, suspected bursts and crawler
 * landings stay in the human counters. The suspected counts are still filled in.
 * Bot rows are omitted from pageViews, uniqueVisitors, engagedVisitors, paths,
 * referrers, and the human `total`. Internal rows (`internal = 1`, or a
 * `localhost` / `127.0.0.1` / `::1` referrer) are omitted from every human
 * counter. A row whose `metadata.eventId` is in `options.testEventIds` is
 * internal too, including rows saved with `internal = 0` before that flag
 * was stored. Both are returned as separate totals. Test-event rows stay
 * visible to the crawler checks so a real visit next to one is not reclassified.
 * Visitors whose only human events in the range are direct `page_view`s
 * (no referrer, UTM, or `ref`) and who land in a burst of
 * {@link SUSPECTED_BURST_MIN_VISITORS} such visitors on the same path within
 * {@link SUSPECTED_BURST_WINDOW_MS} are omitted the same way and counted as
 * `suspectedAutomated`. A shared link (`utm` / `ref` / referrer) or any
 * other event, including `page_engage`, keeps the visitor.
 * Separately, a visitor whose events on one calendar day in `tz` are direct
 * `page_view` and `page_engage` rows on a single quiet document (see
 * {@link isQuietCrawlerLandingPath}), all inside
 * {@link SUSPECTED_CRAWLER_MAX_SPAN_MS}, is `suspectedCrawler` for that day.
 * Repeated hits on that same path still count as one landing. Language and
 * country are not read for that check. A referrer, UTM, `ref`, a second path, a later
 * return, or any other event type keeps the day. Home and `/e/...` are not
 * quiet documents.
 * The same day can also be `suspectedCrawler` when the visitor is part of a
 * dispersed fleet: at least {@link DISTRIBUTED_CRAWLER_MIN_VISITORS} visitors
 * share a language and `desktop` or `mobile`, each with one direct `page_view`
 * and no `page_engage`, click, input, answer, or create, on at least
 * {@link DISTRIBUTED_CRAWLER_MIN_PATHS} documents and
 * {@link DISTRIBUTED_CRAWLER_MIN_COUNTRIES} countries, and no country is more
 * than {@link DISTRIBUTED_CRAWLER_MAX_TOP_COUNTRY_SHARE} of the group. That
 * catches home and diary hits the quiet-page rule leaves in. A smaller group
 * stays, so a few real visitors of that language stay. Anyone who engaged
 * stays. Burst visitors stay in `suspectedAutomated` only.
 * Separately, one visitor is enough when the day is a single `page_view`,
 * the language is `zh`, the device is `desktop`, and the country is set and
 * is not `JP`, with no `page_engage` and no click, input, answer, or create.
 * {@link plannerCreateHref} writes `utm_source=planner`, so that pair is not
 * the filter. A referrer does not keep this shape either. Japanese, Japan,
 * mobile, a shared `/e/...` link, and anyone who engaged or answered stay.
 * `totals.suspectedCrawler` counts distinct visitors; each day counts that
 * day. `options.includeSuspected` (the summary route's `includeSuspected=1`)
 * puts both groups back into the human counters and still reports the counts.
 * `utm` lists
 * human external page views that carried a campaign parameter. `refs` lists human
 * page views that carried `?ref=` or a Product Hunt referrer. `ctaClicks` counts
 * `cta_click` rows (participant create prompts) the same way.
 * `calendarAdds` counts `calendar_add` (Google Calendar and .ics).
 * `eventEdits` counts `event_edit` (an organizer changed an existing event).
 * `slotConfirms` counts `slot_confirm` (an organizer set the final slot).
 * `confirmShareCopies` counts `confirm_share_copy` (the decided-time message was copied).
 * `shareClicks` counts `share_click` (the organizer pressed copy, LINE, X, or the
 * device share sheet for the answer link). A `confirm_share_copy` row is not a share click.
 * `answerSlotPicks`, `answerNameInputs`, and `answerSubmitInvalids` count the
 * answer-page steps before a successful `availability_submit`. They follow
 * the same bot, internal, suspected-automated, and suspected-crawler omission.
 * `createTitleInputs`, `createDatePicks`, `createTimeChanges`, and
 * `createSubmitInvalids` count the create-form steps the same way.
 * `page_engage` rows do not increment pageViews or `total`. They only add the
 * visitor to `engagedVisitors` on the totals, the day, and the path.
 * `devices`, `languages`, and `countries` count human page views only.
 * `createsByTemplate` counts human `create_event` rows by `metadata.template`.
 * A missing or unsafe id is {@link CREATE_TEMPLATE_NONE}. Bot, internal,
 * suspected-automated, and suspected-crawler rows stay out, the same way
 * `eventsCreated` does. `includeSuspected` puts those creates back in.
 *
 * @returns Daily series, range totals, and top path/referrer/utm/device tables.
 * @example
 * ```ts
 * aggregateAnalytics([{ type: "page_view", createdAt: "2026-09-09T15:00:00.000Z", visitorId: "a", path: "/" }], "Asia/Tokyo");
 * ```
 */
export function aggregateAnalytics(
  rows: AnalyticsRow[],
  tz: string,
  options?: { includeSuspected?: boolean; testEventIds?: ReadonlySet<string> },
): AnalyticsAggregate {
  const includeSuspected = options?.includeSuspected === true;
  const testEventIds = options?.testEventIds;
  const byDate = new Map<string, DayAccumulator>();
  const rangeVisitors = new Set<string>();
  const rangeEngaged = new Set<string>();
  const paths = new Map<string, PathCountBucket>();
  const referrers = new Map<string, CountBucket>();
  const utmBuckets = new Map<string, CountBucket & UtmBreakdown>();
  const refs = new Map<string, CountBucket>();
  const devices = new Map<string, CountBucket>();
  const languages = new Map<string, CountBucket>();
  const countries = new Map<string, CountBucket>();
  const templates = new Map<string, number>();
  const totals = emptyDaily("");
  let bots = 0;
  let internal = 0;
  let suspectedAutomated = 0;
  // Classified once so a burst cannot leak into any human breakdown.
  const suspectedVisitors = findSuspectedAutomatedVisitorIds(rows);
  // Per calendar day. A burst visitor is already excluded above.
  const crawlerByDay = findSuspectedCrawlerByDay(rows, tz, suspectedVisitors);

  for (const row of rows) {
    // Our own browsers and known-bot user agents stay out of the human totals.
    if (rowIsInternal(row, testEventIds)) {
      internal += 1;
      continue;
    }
    if (rowIsBot(row)) {
      bots += 1;
      continue;
    }
    if (row.visitorId && suspectedVisitors.has(row.visitorId)) {
      suspectedAutomated += 1;
      // `includeSuspected=1` restores the unfiltered headline numbers.
      if (!includeSuspected) continue;
    }

    const date = bucketDate(row.createdAt, tz);
    const visitorId = row.visitorId;
    // One direct deep-page landing this day. Same omission as a burst.
    if (visitorId && crawlerByDay.get(date)?.has(visitorId)) {
      dayBucket(byDate, date).suspectedCrawler.add(visitorId);
      if (!includeSuspected) continue;
    }

    // Engagement is a separate beacon. It must not inflate page views or total.
    if (row.type === "page_engage") {
      const day = dayBucket(byDate, date);
      const pathBucket = pathBucketFor(paths, pathFromRow(row));
      if (row.visitorId) {
        day.engaged.add(row.visitorId);
        rangeEngaged.add(row.visitorId);
        pathBucket.engaged.add(row.visitorId);
      }
      continue;
    }

    const day = dayBucket(byDate, date);

    day.summary.total += 1;
    totals.total += 1;

    if (isAnalyticsType(row.type) && row.type !== "page_engage") {
      const key = typeToSummaryKey(row.type);
      day.summary[key] += 1;
      totals[key] += 1;
    }

    // maybe_enabled and template are properties of the create, not event types.
    if (row.type === "create_event") {
      const metadata = parseMetadata(row.metadata);
      const enabled = metadata?.maybe_enabled;
      if (enabled === true) {
        day.summary.maybeEnabled += 1;
        totals.maybeEnabled += 1;
      } else if (enabled === false) {
        day.summary.maybeDisabled += 1;
        totals.maybeDisabled += 1;
      }
      const template = templateIdFromMetadata(metadata);
      templates.set(template, (templates.get(template) ?? 0) + 1);
    }

    // Unique visitors are defined from page_view + anonymous first-party id.
    if (row.type === "page_view") {
      const path = pathFromRow(row);
      const host = referrerFromRow(row);
      const pathBucket = pathBucketFor(paths, path);
      const referrerBucket = referrers.get(host) ?? {
        pageViews: 0,
        visitors: new Set(),
      };
      pathBucket.pageViews += 1;
      referrerBucket.pageViews += 1;

      if (row.visitorId) {
        day.visitors.add(row.visitorId);
        rangeVisitors.add(row.visitorId);
        pathBucket.visitors.add(row.visitorId);
        referrerBucket.visitors.add(row.visitorId);
      }

      referrers.set(host, referrerBucket);
      addCount(devices, deviceKey(row), row.visitorId);
      addCount(languages, languageKey(row), row.visitorId);
      addCount(countries, countryKey(row), row.visitorId);
      addUtmBucket(utmBuckets, row);
      addRefBucket(refs, row);
    }
  }

  const suspectedCrawlerVisitors = new Set<string>();
  for (const day of byDate.values()) {
    for (const visitorId of day.suspectedCrawler) suspectedCrawlerVisitors.add(visitorId);
  }

  const daily = [...byDate.values()]
    .map(({ summary, visitors, engaged, suspectedCrawler }) => ({
      ...summary,
      uniqueVisitors: visitors.size,
      engagedVisitors: engaged.size,
      suspectedCrawler: suspectedCrawler.size,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  return {
    daily,
    totals: {
      pageViews: totals.pageViews,
      uniqueVisitors: rangeVisitors.size,
      engagedVisitors: rangeEngaged.size,
      eventsCreated: totals.eventsCreated,
      shareOpens: totals.shareOpens,
      availabilitySubmissions: totals.availabilitySubmissions,
      answerSlotPicks: totals.answerSlotPicks,
      answerNameInputs: totals.answerNameInputs,
      answerSubmitInvalids: totals.answerSubmitInvalids,
      createTitleInputs: totals.createTitleInputs,
      createDatePicks: totals.createDatePicks,
      createTimeChanges: totals.createTimeChanges,
      createSubmitInvalids: totals.createSubmitInvalids,
      bestSlotViews: totals.bestSlotViews,
      demoViews: totals.demoViews,
      demoCompletions: totals.demoCompletions,
      ctaClicks: totals.ctaClicks,
      calendarAdds: totals.calendarAdds,
      eventEdits: totals.eventEdits,
      slotConfirms: totals.slotConfirms,
      confirmShareCopies: totals.confirmShareCopies,
      shareClicks: totals.shareClicks,
      maybeEnabled: totals.maybeEnabled,
      maybeDisabled: totals.maybeDisabled,
      maybeToggles: totals.maybeToggles,
      total: totals.total,
      bots,
      internal,
      suspectedAutomated,
      suspectedCrawler: suspectedCrawlerVisitors.size,
    },
    paths: toPathBreakdown(paths),
    referrers: toBreakdown(referrers, "host") as ReferrerBreakdown[],
    utm: toUtmBreakdown(utmBuckets),
    refs: toBreakdown(refs, "ref") as RefBreakdown[],
    devices: toBreakdown(devices, "device") as DeviceBreakdown[],
    languages: toBreakdown(languages, "language") as LanguageBreakdown[],
    countries: toBreakdown(countries, "country") as CountryBreakdown[],
    createsByTemplate: toTemplateBreakdown(templates),
  };
}

const TEMPLATE_ID_PATTERN = /^[a-z0-9-]{1,40}$/;

/**
 * Occasion id on a `create_event` row, or {@link CREATE_TEMPLATE_NONE}.
 *
 * {@link aggregateAnalytics} calls this so a missing field and a crafted
 * string share one bucket. The create route only writes a real occasion id.
 *
 * @param metadata - Parsed `metadata` JSON, or null.
 * @returns A short id, or `(none)`.
 */
function templateIdFromMetadata(metadata: Record<string, unknown> | null): string {
  const value = metadata?.template;
  if (typeof value !== "string") return CREATE_TEMPLATE_NONE;
  const id = value.trim();
  if (!TEMPLATE_ID_PATTERN.test(id)) return CREATE_TEMPLATE_NONE;
  return id;
}

/**
 * Sort template counts for the summary response.
 *
 * {@link aggregateAnalytics} calls this after the row loop. Higher counts
 * come first. Equal counts use the id so the order does not depend on
 * insertion. The list stops at {@link BREAKDOWN_LIMIT}.
 *
 * @param counts - Occasion id, or `(none)`, to human create count.
 * @returns The breakdown, largest first. `(none)` follows a named id when the counts match.
 */
function toTemplateBreakdown(counts: Map<string, number>): TemplateBreakdown[] {
  return [...counts.entries()]
    .map(([template, eventsCreated]) => ({ template, eventsCreated }))
    .sort((a, b) => {
      const byCount = b.eventsCreated - a.eventsCreated;
      if (byCount !== 0) return byCount;
      // Blank forms stay after a named occasion when the counts match.
      if (a.template === CREATE_TEMPLATE_NONE) return 1;
      if (b.template === CREATE_TEMPLATE_NONE) return -1;
      return a.template.localeCompare(b.template);
    })
    .slice(0, BREAKDOWN_LIMIT);
}

/**
 * Ref for one row: the column, legacy metadata, or a Product Hunt referrer.
 *
 * Summary calls this so a visit stored before the `ref` column still counts
 * when `referrer_host` is producthunt.com. Empty visits stay out of `refs`.
 *
 * @param row - Persisted analytics row.
 * @returns Sanitized ref, or null.
 * @example
 * ```ts
 * refFromRow({ type: "page_view", createdAt: "", referrerHost: "producthunt.com" });
 * ```
 */
export function refFromRow(row: AnalyticsRow): string | null {
  const column = sanitizeRef(row.ref);
  if (column) return column;
  const fromMeta = sanitizeRef(parseMetadata(row.metadata)?.ref);
  if (fromMeta) return fromMeta;
  const host = referrerFromRow(row);
  // "(direct)" is not a host. Only producthunt.com becomes a ref.
  if (host === DIRECT_REFERRER_HOST) return null;
  return refFromReferrerHost(host);
}

function addRefBucket(buckets: Map<string, CountBucket>, row: AnalyticsRow): void {
  const ref = refFromRow(row);
  if (!ref) return;
  const bucket = buckets.get(ref) ?? { pageViews: 0, visitors: new Set<string>() };
  bucket.pageViews += 1;
  if (row.visitorId) bucket.visitors.add(row.visitorId);
  buckets.set(ref, bucket);
}

function rowIsInternal(row: AnalyticsRow, testEventIds?: ReadonlySet<string>): boolean {
  if (row.internal === 1 || row.internal === true || row.internal === "1") return true;
  // Checks from dev or preview stored the loopback host with internal = 0.
  if (isLoopbackReferrerHost(referrerFromRow(row))) return true;
  // A [test] event saved before the flag existed still has internal = 0.
  const eventId = eventIdFromRow(row);
  return eventId !== null && testEventIds?.has(eventId) === true;
}

/**
 * Public event id stored on a row, when the metadata has one.
 *
 * {@link rowIsInternal} uses this to drop review fixtures. Page views do
 * not carry an event id, so a normal visit is unchanged.
 *
 * @param row - One analytics event.
 * @returns The id, or null when the row is not tied to an event.
 */
function eventIdFromRow(row: AnalyticsRow): string | null {
  const raw = parseMetadata(row.metadata)?.eventId;
  if (typeof raw !== "string" || !isPublicId(raw)) return null;
  return raw;
}

function rowIsBot(row: AnalyticsRow): boolean {
  return row.uaClass === "bot";
}

/**
 * True when this row is a page view with no acquisition signal.
 *
 * Burst detection uses it so a copied event link (`utm_source=copy`), a
 * referrer, or `?ref=` cannot be treated as an automated landing.
 *
 * @param row - One analytics event in the summary range.
 * @returns Whether the row is a direct, untagged page view.
 * @example
 * ```ts
 * rowIsBareDirectPageView({ type: "page_view", createdAt: "2026-11-03T15:01:00.000Z" });
 * ```
 */
function rowIsBareDirectPageView(row: AnalyticsRow): boolean {
  if (row.type !== "page_view") return false;
  return !rowHasAcquisitionSignal(row);
}

/**
 * True when the row carries a referrer, UTM parameter, or `ref`.
 *
 * {@link rowIsBareDirectPageView} and {@link findSuspectedCrawlerByDay} both
 * use this so a Google landing and a `?ref=` visit stay human in every filter.
 *
 * @param row - One analytics event in the summary range.
 * @returns Whether the row has an acquisition signal.
 * @example
 * ```ts
 * rowHasAcquisitionSignal({ type: "page_view", createdAt: "", referrerHost: "google.com" });
 * ```
 */
function rowHasAcquisitionSignal(row: AnalyticsRow): boolean {
  if (referrerFromRow(row) !== DIRECT_REFERRER_HOST) return true;
  if (row.utmSource || row.utmMedium || row.utmCampaign) return true;
  if (refFromRow(row)) return true;
  return false;
}

/**
 * Deep static SEO documents a person almost never opens by typing the URL.
 *
 * City-pair pages, the meeting planner, a single use-case article, and
 * comparison pages (index and article). English comparison is
 * `/en/alternatives`, not `/en/compare`. The planner's English URL is
 * `/en/meeting-planner`. Time-difference and use-case indexes stay out:
 * `/jisa` and `/tsukaikata` are linked from the product. Home, demo, diary,
 * and `/e/...` stay out because people open those directly. The create form
 * is not a deep document; {@link isCreateLandingPath} adds it.
 * {@link isQuietCrawlerLandingPath} calls this for the one landing path.
 *
 * @param path - Stored path. A query string or trailing slash is ignored.
 * @returns Whether one direct hit on this path looks like a crawler landing.
 * @example
 * ```ts
 * isDeepContentLandingPath("/jisa/tokyo-auckland");
 * ```
 */
function isDeepContentLandingPath(path: string): boolean {
  const normalized = normalizeLandingPath(path);
  // Planner is `/jisa/keisan` in Japanese and a different path in English.
  if (normalized === "/jisa/keisan" || normalized === "/en/meeting-planner") return true;
  // Comparison indexes are themselves the SEO document (`/hikaku`, `/en/alternatives`).
  if (normalized === "/hikaku" || normalized.startsWith("/hikaku/")) return true;
  if (normalized === "/en/alternatives" || normalized.startsWith("/en/alternatives/")) return true;
  if (/^\/jisa\/[^/]+$/.test(normalized)) return true;
  if (/^\/en\/time-difference\/[^/]+$/.test(normalized)) return true;
  if (/^\/tsukaikata\/[^/]+$/.test(normalized)) return true;
  if (/^\/en\/use-cases\/[^/]+$/.test(normalized)) return true;
  if (/^\/ko\/use-cases\/[^/]+$/.test(normalized)) return true;
  return false;
}

/**
 * Pathname used to decide whether several rows are the same document.
 *
 * {@link isQuietCrawlerLandingPath} and {@link findSuspectedCrawlerByDay} call
 * this so `/create/`, `/create?tz=Asia/Tokyo`, and `/jisa/keisan/` do not look
 * like a second page. Query and hash are not part of the page the visitor opened.
 *
 * @param path - Stored path, or {@link UNKNOWN_PATH}.
 * @returns Path without a query, hash, or trailing slash.
 * @example
 * ```ts
 * normalizeLandingPath("/jisa/keisan/?date=2026-11-18");
 * ```
 */
function normalizeLandingPath(path: string): string {
  // split always returns a string at [0].
  /* v8 ignore next */
  const withoutQuery = path.split("#")[0]?.split("?")[0] ?? path;
  if (withoutQuery.length > 1 && withoutQuery.endsWith("/")) return withoutQuery.slice(0, -1);
  return withoutQuery;
}

/**
 * Create form, in every locale. People also open it directly, but a visit
 * that never touches the form is the same shape as the deep-page fleet.
 *
 * {@link isQuietCrawlerLandingPath} calls this. Home and `/e/...` are not
 * create URLs and stay human in {@link findSuspectedCrawlerByDay}.
 *
 * @param path - Stored path.
 * @returns Whether the path is `/create`, `/en/create`, or `/ko/create`.
 * @example
 * ```ts
 * isCreateLandingPath("/en/create/");
 * ```
 */
function isCreateLandingPath(path: string): boolean {
  const normalized = normalizeLandingPath(path);
  return normalized === "/create" || normalized === "/en/create" || normalized === "/ko/create";
}

/**
 * Documents a no-referrer one-page visit should not count as a person.
 *
 * {@link findSuspectedCrawlerByDay} calls this after the acquisition and
 * span checks. Deep SEO pages and the create form are included. Home
 * (`/`, `/en`, `/ko`), demo, diary, the time-difference and use-case
 * indexes, and shared links (`/e/...`, `/en/e/...`, `/ko/e/...`) return
 * false: chat apps strip the referrer, and those URLs are how real
 * visitors arrive.
 *
 * @param path - Stored path for the only document that day.
 * @returns Whether the landing is eligible for `suspectedCrawler`.
 * @example
 * ```ts
 * isQuietCrawlerLandingPath("/create");
 * ```
 */
function isQuietCrawlerLandingPath(path: string): boolean {
  return isDeepContentLandingPath(path) || isCreateLandingPath(path);
}

/**
 * Visitors that look like a JS crawler fleet rather than a shared-link group.
 *
 * Called from {@link aggregateAnalytics} before the human counters. A visitor
 * qualifies only when every non-bot, non-internal event in the range is a
 * bare direct page view, and at least {@link SUSPECTED_BURST_MIN_VISITORS}
 * such visitors hit the same path inside {@link SUSPECTED_BURST_WINDOW_MS}.
 * One `page_engage`, referrer, UTM, or `ref` keeps that visitor, and they
 * do not count toward the burst size.
 *
 * @param rows - Events already filtered to the requested range.
 * @returns Visitor ids to omit from human unique counts and breakdowns.
 * @example
 * ```ts
 * findSuspectedAutomatedVisitorIds(rows);
 * ```
 */
function findSuspectedAutomatedVisitorIds(rows: AnalyticsRow[]): Set<string> {
  const bareOnly = new Map<string, boolean>();

  for (const row of rows) {
    // Bots and internal browsers already have their own totals.
    if (rowIsInternal(row) || rowIsBot(row)) continue;
    const visitorId = row.visitorId;
    if (!visitorId) continue;
    const bare =
      rowIsBareDirectPageView(row) && !Number.isNaN(Date.parse(row.createdAt));
    const previous = bareOnly.get(visitorId);
    // Any real signal drops the visitor out of the candidate set.
    bareOnly.set(visitorId, (previous ?? true) && bare);
  }

  const hitsByPath = new Map<string, { visitorId: string; at: number }[]>();
  for (const row of rows) {
    if (rowIsInternal(row) || rowIsBot(row)) continue;
    const visitorId = row.visitorId;
    if (!visitorId || bareOnly.get(visitorId) !== true) continue;
    // A non-page-view already set bareOnly to false, so this row is a page view.
    /* v8 ignore next */
    if (row.type !== "page_view") continue;
    const path = pathFromRow(row);
    const hits = hitsByPath.get(path) ?? [];
    hits.push({ visitorId, at: Date.parse(row.createdAt) });
    hitsByPath.set(path, hits);
  }

  const suspected = new Set<string>();
  for (const hits of hitsByPath.values()) {
    markSamePathBurst(hits, suspected);
  }
  return suspected;
}

/**
 * Mark visitors who share one path inside the burst window.
 *
 * {@link findSuspectedAutomatedVisitorIds} calls this per path. Hits outside
 * the window stay human, so two fleets an hour apart are separate and a
 * lone late arrival is kept.
 *
 * @param hits - Bare page views on a single path.
 * @param suspected - Visitor ids already chosen. Updated in place.
 * @returns Nothing. Matching visitor ids are added to `suspected`.
 */
function markSamePathBurst(
  hits: { visitorId: string; at: number }[],
  suspected: Set<string>,
): void {
  if (hits.length < SUSPECTED_BURST_MIN_VISITORS) return;
  const ordered = [...hits].sort((a, b) => a.at - b.at);
  const inWindow = new Map<string, number>();
  let left = 0;

  for (let right = 0; right < ordered.length; right++) {
    const current = ordered[right];
    // The index stays inside the dense array.
    /* v8 ignore next */
    if (!current) continue;
    inWindow.set(current.visitorId, (inWindow.get(current.visitorId) ?? 0) + 1);

    // Landings older than the window no longer belong to this burst.
    while (left < right) {
      const oldest = ordered[left];
      if (!oldest || current.at - oldest.at <= SUSPECTED_BURST_WINDOW_MS) break;
      const counted = inWindow.get(oldest.visitorId);
      // This hit was added to the window before it can age out.
      /* v8 ignore next */
      const next = (counted ?? 1) - 1;
      if (next <= 0) inWindow.delete(oldest.visitorId);
      else inWindow.set(oldest.visitorId, next);
      left += 1;
    }

    if (inWindow.size >= SUSPECTED_BURST_MIN_VISITORS) {
      for (const visitorId of inWindow.keys()) suspected.add(visitorId);
    }
  }
}

type VisitorDayActivity = {
  date: string;
  visitorId: string;
  pageViews: AnalyticsRow[];
  engagePaths: string[];
  engageAt: number[];
  meaningful: number;
  acquired: boolean;
  /** Primary language subtag from the first page view, if it was usable. */
  language: string | null;
  /** `desktop` or `mobile` from the first page view. Bots never reach this bucket. */
  uaClass: "desktop" | "mobile" | null;
  /** Country from the first page view. `XX` and blanks stay null. */
  country: string | null;
};

/**
 * Visitors whose calendar day is one short direct landing on a quiet page.
 *
 * {@link aggregateAnalytics} calls this after {@link findSuspectedAutomatedVisitorIds}.
 * A day qualifies when every row is a direct `page_view` or `page_engage`,
 * {@link normalizeLandingPath} collapses them onto one
 * {@link isQuietCrawlerLandingPath} document, and the first and last event
 * are within {@link SUSPECTED_CRAWLER_MAX_SPAN_MS}. Language and country are
 * ignored for that landing. Burst visitors are skipped so a fleet is not
 * counted twice.
 * A second pass, {@link markForeignZhDesktopBounces}, adds one visitor whose
 * only event is a single `page_view` when the language is `zh`, the device
 * is `desktop`, and the country is outside Japan. A referrer or UTM does not
 * keep that day. A third pass, {@link markDistributedCrawlerVisitors}, adds
 * visitors whose only event is one direct page view when many of them share
 * a language and device, the paths and countries are spread out, and nobody
 * in that group engaged. Home and diary are included there. The result is
 * keyed by the day in `tz`.
 *
 * @param rows - Events already filtered to the requested range.
 * @param tz - Resolved time zone from {@link resolveTimeZone}.
 * @param burstVisitors - Visitor ids already counted as `suspectedAutomated`.
 * @returns Visitor ids to omit, grouped by `YYYY-MM-DD` in `tz`.
 * @example
 * ```ts
 * findSuspectedCrawlerByDay(rows, "Asia/Tokyo", burstVisitors);
 * ```
 */
function findSuspectedCrawlerByDay(
  rows: AnalyticsRow[],
  tz: string,
  burstVisitors: Set<string>,
): Map<string, Set<string>> {
  const activity = new Map<string, VisitorDayActivity>();

  for (const row of rows) {
    // Bots and internal browsers already have their own totals.
    if (rowIsInternal(row) || rowIsBot(row)) continue;
    const visitorId = row.visitorId;
    if (!visitorId || burstVisitors.has(visitorId)) continue;
    const at = Date.parse(row.createdAt);
    if (Number.isNaN(at)) continue;

    const date = bucketDate(row.createdAt, tz);
    const key = `${date}\u0000${visitorId}`;
    const bucket = activity.get(key) ?? {
      date,
      visitorId,
      pageViews: [],
      engagePaths: [],
      engageAt: [],
      meaningful: 0,
      acquired: false,
      language: null,
      uaClass: null,
      country: null,
    };
    if (rowHasAcquisitionSignal(row)) bucket.acquired = true;
    if (row.type === "page_view") {
      bucket.pageViews.push(row);
      // The fleet signature is taken from the landing, not a later beacon.
      if (bucket.pageViews.length === 1) {
        bucket.language = primaryLanguageSubtag(row.language);
        bucket.uaClass =
          row.uaClass === "desktop" || row.uaClass === "mobile" ? row.uaClass : null;
        bucket.country = countryFromVercelHeader(row.country);
      }
    } else if (row.type === "page_engage") {
      bucket.engagePaths.push(pathFromRow(row));
      bucket.engageAt.push(at);
    }
    // create, share, availability, demo, CTA, and anything else are a person.
    else bucket.meaningful += 1;
    activity.set(key, bucket);
  }

  const byDay = new Map<string, Set<string>>();
  for (const bucket of activity.values()) {
    // No page view means there is nothing to call a landing.
    if (bucket.pageViews.length === 0) continue;
    if (bucket.meaningful > 0 || bucket.acquired) continue;
    const landingPaths = new Set(
      bucket.pageViews.map((row) => normalizeLandingPath(pathFromRow(row))),
    );
    // A second URL the same day is someone browsing.
    if (landingPaths.size !== 1) continue;
    const landing = landingPaths.values().next().value;
    if (!landing || !isQuietCrawlerLandingPath(landing)) continue;
    // Engagement on another path is a second page. Slash and query do not count.
    if (bucket.engagePaths.some((path) => normalizeLandingPath(path) !== landing)) continue;

    const times = bucket.pageViews.map((row) => Date.parse(row.createdAt));
    for (const at of bucket.engageAt) times.push(at);
    // A crawler candidate already has at least one page view.
    /* v8 ignore next */
    let earliest = times[0] ?? 0;
    let latest = earliest;
    for (const at of times) {
      if (at < earliest) earliest = at;
      if (at > latest) latest = at;
    }
    // Opening the same URL again later is a person, not the short fleet pattern.
    if (latest - earliest > SUSPECTED_CRAWLER_MAX_SPAN_MS) continue;

    const visitors = byDay.get(bucket.date) ?? new Set<string>();
    visitors.add(bucket.visitorId);
    byDay.set(bucket.date, visitors);
  }

  markForeignZhDesktopBounces(activity, byDay);
  markDistributedCrawlerVisitors(activity, byDay);
  return byDay;
}

/**
 * Answer page, in every locale.
 *
 * {@link isForeignZhDesktopBounce} calls this. A friend can open
 * `/e/...` and leave before the engage beacon. Home and `/create`
 * are not answer links.
 *
 * @param path - Path from {@link normalizeLandingPath}.
 * @returns Whether the path is a shared event.
 * @example
 * ```ts
 * isSharedAnswerPath("/en/e/abc");
 * ```
 */
function isSharedAnswerPath(path: string): boolean {
  return /^\/(?:(?:en|ko)\/)?e\/[^/]+/.test(path);
}

/**
 * One zh desktop page view outside Japan, with no sign of a person.
 *
 * {@link markForeignZhDesktopBounces} calls this. The 2026-11-30 fleet
 * landed on `/create` with the planner CTA, which
 * {@link rowHasAcquisitionSignal} treats as a campaign, and on `/ko` or
 * `/de` in groups smaller than {@link DISTRIBUTED_CRAWLER_MIN_VISITORS}.
 * {@link plannerCreateHref} writes `utm_source=planner`, so the tag alone
 * is not the filter. Japanese, Japan, mobile, a shared answer link, and
 * any engage, click, input, answer, or create stay.
 *
 * @param bucket - One visitor's events on one calendar day.
 * @returns Whether that day should be `suspectedCrawler`.
 * @example
 * ```ts
 * isForeignZhDesktopBounce(bucket);
 * ```
 */
function isForeignZhDesktopBounce(bucket: VisitorDayActivity): boolean {
  // The leak is Chinese desktop. Other languages stay, including ja abroad.
  if (bucket.language !== "zh") return false;
  // Phones in the same language are people opening a link.
  if (bucket.uaClass !== "desktop") return false;
  // Japan, and a country Vercel could not resolve, stay.
  if (!bucket.country || bucket.country === "JP") return false;
  // The beacon, or any click, input, answer, or create, is a person.
  if (bucket.engagePaths.length > 0 || bucket.meaningful > 0) return false;
  // Opening a second URL the same day is browsing.
  if (bucket.pageViews.length !== 1) return false;
  const landing = bucket.pageViews[0];
  // A single page view is what made this bucket a candidate.
  /* v8 ignore next */
  if (!landing) return false;
  // Chat apps strip the referrer on `/e/...`. That open stays.
  if (isSharedAnswerPath(normalizeLandingPath(pathFromRow(landing)))) return false;
  return true;
}

/**
 * Add zh desktop bounces outside Japan to the suspected set.
 *
 * {@link findSuspectedCrawlerByDay} calls this after quiet landings.
 * One visitor is enough. A referrer or UTM, including the planner CTA,
 * does not keep the day. Visitors already marked stay marked.
 *
 * @param activity - Per visitor-day buckets for the summary range.
 * @param byDay - Suspected visitor ids keyed by `YYYY-MM-DD`. Updated in place.
 * @returns Nothing. Matching visitor ids are added to `byDay`.
 * @example
 * ```ts
 * markForeignZhDesktopBounces(activity, byDay);
 * ```
 */
function markForeignZhDesktopBounces(
  activity: Map<string, VisitorDayActivity>,
  byDay: Map<string, Set<string>>,
): void {
  for (const bucket of activity.values()) {
    if (!isForeignZhDesktopBounce(bucket)) continue;
    const visitors = byDay.get(bucket.date) ?? new Set<string>();
    visitors.add(bucket.visitorId);
    byDay.set(bucket.date, visitors);
  }
}

type DistributedCandidate = {
  date: string;
  visitorId: string;
  country: string;
  path: string;
};

/**
 * One direct page view and nothing else.
 *
 * {@link markDistributedCrawlerVisitors} calls this. A `page_engage`
 * beacon, a second page, a referrer, or any click, input, answer, or create
 * means the visitor is not part of the fleet. Quiet-page landings that match
 * this shape are included so a few home and diary hits join the same group.
 *
 * @param bucket - One visitor's events on one calendar day.
 * @returns Whether the day is a single unengaged direct view.
 */
function isSingleUnengagedDirectView(bucket: VisitorDayActivity): boolean {
  if (bucket.meaningful > 0 || bucket.acquired) return false;
  // Staying long enough for the beacon, or interacting, is a person.
  if (bucket.engagePaths.length > 0) return false;
  return bucket.pageViews.length === 1;
}

/**
 * True when the biggest country is more than {@link DISTRIBUTED_CRAWLER_MAX_TOP_COUNTRY_SHARE}.
 *
 * {@link markDistributedCrawlerVisitors} calls this. Tenths avoid a binary
 * float landing on the wrong side of 70%.
 *
 * @param top - Visitors from the most common country.
 * @param size - Visitors in the language and device group.
 * @returns Whether the group is concentrated in one country.
 */
function topCountryExceedsShare(top: number, size: number): boolean {
  const capTimes10 = Math.round(DISTRIBUTED_CRAWLER_MAX_TOP_COUNTRY_SHARE * 10);
  return top * 10 > size * capTimes10;
}

/**
 * Add a same-day language and device fleet to the suspected set.
 *
 * {@link findSuspectedCrawlerByDay} calls this after quiet landings are
 * marked. Visitors already in `byDay` stay there; home and diary visitors in
 * the same group are added. An engaged visitor is not a member, so they do
 * not count toward the size and they are not removed.
 *
 * @param activity - Per visitor-day buckets for the summary range.
 * @param byDay - Suspected visitor ids keyed by `YYYY-MM-DD`. Updated in place.
 * @returns Nothing. Matching visitor ids are added to `byDay`.
 */
function markDistributedCrawlerVisitors(
  activity: Map<string, VisitorDayActivity>,
  byDay: Map<string, Set<string>>,
): void {
  const groups = new Map<string, DistributedCandidate[]>();

  for (const bucket of activity.values()) {
    if (!isSingleUnengagedDirectView(bucket)) continue;
    const language = bucket.language;
    const uaClass = bucket.uaClass;
    const country = bucket.country;
    const landing = bucket.pageViews[0];
    // Missing language, device, or country cannot prove a rotating fleet.
    if (!language || !uaClass || !country || !landing) continue;
    const key = `${bucket.date}\u0000${language}\u0000${uaClass}`;
    const list = groups.get(key) ?? [];
    list.push({
      date: bucket.date,
      visitorId: bucket.visitorId,
      country,
      path: normalizeLandingPath(pathFromRow(landing)),
    });
    groups.set(key, list);
  }

  for (const list of groups.values()) {
    if (list.length < DISTRIBUTED_CRAWLER_MIN_VISITORS) continue;
    const countryCounts = new Map<string, number>();
    const paths = new Set<string>();
    for (const candidate of list) {
      countryCounts.set(candidate.country, (countryCounts.get(candidate.country) ?? 0) + 1);
      paths.add(candidate.path);
    }
    if (countryCounts.size < DISTRIBUTED_CRAWLER_MIN_COUNTRIES) continue;
    if (paths.size < DISTRIBUTED_CRAWLER_MIN_PATHS) continue;
    let top = 0;
    for (const count of countryCounts.values()) {
      if (count > top) top = count;
    }
    // One country with most of the group is an audience, not a proxy rotation.
    if (topCountryExceedsShare(top, list.length)) continue;

    for (const candidate of list) {
      const visitors = byDay.get(candidate.date) ?? new Set<string>();
      visitors.add(candidate.visitorId);
      byDay.set(candidate.date, visitors);
    }
  }
}

const UTM_NONE = "(none)";

function addUtmBucket(
  buckets: Map<string, CountBucket & UtmBreakdown>,
  row: AnalyticsRow,
): void {
  const source = row.utmSource || null;
  const medium = row.utmMedium || null;
  const campaign = row.utmCampaign || null;
  if (!source && !medium && !campaign) return;

  const key = `${source ?? ""}\u0000${medium ?? ""}\u0000${campaign ?? ""}`;
  const bucket = buckets.get(key) ?? {
    source: source ?? UTM_NONE,
    medium: medium ?? UTM_NONE,
    campaign: campaign ?? UTM_NONE,
    pageViews: 0,
    uniqueVisitors: 0,
    visitors: new Set<string>(),
  };
  bucket.pageViews += 1;
  if (row.visitorId) bucket.visitors.add(row.visitorId);
  buckets.set(key, bucket);
}

function toUtmBreakdown(
  buckets: Map<string, CountBucket & UtmBreakdown>,
): UtmBreakdown[] {
  return [...buckets.values()]
    .map((bucket) => ({
      source: bucket.source,
      medium: bucket.medium,
      campaign: bucket.campaign,
      pageViews: bucket.pageViews,
      uniqueVisitors: bucket.visitors.size,
    }))
    .sort((a, b) => {
      const viewDiff = b.pageViews - a.pageViews;
      if (viewDiff !== 0) return viewDiff;
      return `${a.source}${a.medium}${a.campaign}`.localeCompare(
        `${b.source}${b.medium}${b.campaign}`,
      );
    })
    .slice(0, BREAKDOWN_LIMIT);
}

/** One validation reason for human `answer_submit_invalid` rows. */
export type AnswerInvalidReasonBreakdown = {
  reason: string;
  count: number;
  mobile: number;
  desktop: number;
  other: number;
  /** Primary language subtag, or `(unknown)`. */
  languages: Record<string, number>;
  /** Same visitor and event already had both a slot mark and a name. */
  both: number;
  /** A slot mark came first. No name yet. */
  slotOnly: number;
  /** A name came first. No slot mark yet. */
  nameOnly: number;
  /** Neither step was stored before this failure. */
  neither: number;
};

/** One calendar day of human answer submits and validation failures. */
export type AnswerInvalidDay = {
  date: string;
  availabilitySubmissions: number;
  invalids: number;
  byReason: Record<string, number>;
};

/**
 * Human answer-validation failures, split by reason and what happened before.
 *
 * The summary total `answerSubmitInvalids` is only a count. The probe route
 * calls this so a missing name and a missing slot stay apart, with device,
 * language, and whether that visitor had already marked a slot or typed a
 * name on the same event. Internal browsers, `[test]` events, and `uaClass`
 * `bot` stay out, the same way {@link aggregateAnalytics} drops them.
 * A suspected crawler cannot be in this set: this event is itself a
 * meaningful action, so the crawler pass would not drop it.
 */
export type AnswerInvalidSummary = {
  availabilitySubmissions: number;
  invalids: number;
  /** `answer_submit_invalid` rows dropped as internal or `[test]`. */
  excludedInternal: number;
  /** `answer_submit_invalid` rows dropped because `uaClass` is `bot`. */
  excludedBot: number;
  reasons: AnswerInvalidReasonBreakdown[];
  daily: AnswerInvalidDay[];
};

type MutableInvalidReason = AnswerInvalidReasonBreakdown & {
  languageCounts: Map<string, number>;
};

/**
 * Visitor and event for an answer-funnel row.
 *
 * {@link summarizeAnswerSubmitInvalids} uses this so a name typed on a
 * different event does not count as the step before this failure.
 * Metadata wins. Older rows that only stored `/e/:id` still match.
 *
 * @param row - One analytics event.
 * @returns `visitorId` + event id, or empty when either is missing.
 */
function answerPriorKey(row: AnalyticsRow): string {
  const visitorId = row.visitorId?.trim() ?? "";
  // A blank id cannot be joined to an earlier step.
  if (!visitorId) return "";
  const fromMetadata = eventIdFromRow(row);
  if (fromMetadata) return `${visitorId}\0${fromMetadata}`;
  const fromPath = eventIdFromEventPath(row.path ?? "");
  // No event id means the step belongs to an unknown invite.
  if (!fromPath) return "";
  return `${visitorId}\0${fromPath}`;
}

/**
 * Validation code stored on an `answer_submit_invalid` row.
 *
 * @param row - One analytics event.
 * @returns `metadata.reason`, or `(none)` when the field is missing.
 */
function answerInvalidReason(row: AnalyticsRow): string {
  const raw = parseMetadata(row.metadata)?.reason;
  if (typeof raw === "string" && raw.length > 0) return raw;
  return "(none)";
}

/**
 * Split human answer failures by reason, device, language, and earlier steps.
 *
 * The probe route calls this with the rows already limited to the requested
 * days. A slot mark or a name counts only when it is strictly earlier on the
 * same visitor and the same event. Bot, internal, and `[test]` rows are
 * counted aside and left out of `reasons`.
 *
 * @param rows - Analytics rows in the summary window.
 * @param tz - Time zone for {@link bucketDate}.
 * @param options.testEventIds - Event ids whose title is `[test]`.
 * @returns Counts only. Visitor ids are not returned.
 * @example
 * ```ts
 * summarizeAnswerSubmitInvalids(rows, "Asia/Tokyo");
 * ```
 */
export function summarizeAnswerSubmitInvalids(
  rows: AnalyticsRow[],
  tz: string,
  options?: { testEventIds?: ReadonlySet<string> },
): AnswerInvalidSummary {
  const testEventIds = options?.testEventIds;
  const prior = new Map<string, { slotAt: number | null; nameAt: number | null }>();
  const included: { row: AnalyticsRow; at: number }[] = [];
  let excludedInternal = 0;
  let excludedBot = 0;

  for (const row of rows) {
    // Same omission as the human summary: our browsers, then known bots.
    if (rowIsInternal(row, testEventIds)) {
      if (row.type === "answer_submit_invalid") excludedInternal += 1;
      continue;
    }
    if (rowIsBot(row)) {
      if (row.type === "answer_submit_invalid") excludedBot += 1;
      continue;
    }
    const at = Date.parse(row.createdAt);
    // An unreadable timestamp cannot be ordered against an earlier step.
    if (Number.isNaN(at)) continue;
    included.push({ row, at });
    if (row.type !== "answer_slot_pick" && row.type !== "answer_name_input") continue;
    const key = answerPriorKey(row);
    if (!key) continue;
    const bucket = prior.get(key) ?? { slotAt: null, nameAt: null };
    if (row.type === "answer_slot_pick") {
      // Keep the earliest mark. A later tap is still the same step.
      if (bucket.slotAt === null || at < bucket.slotAt) bucket.slotAt = at;
    } else if (bucket.nameAt === null || at < bucket.nameAt) {
      bucket.nameAt = at;
    }
    prior.set(key, bucket);
  }

  const byReason = new Map<string, MutableInvalidReason>();
  const days = new Map<string, AnswerInvalidDay>();
  let availabilitySubmissions = 0;
  let invalids = 0;

  for (const { row, at } of included) {
    const date = bucketDate(row.createdAt, tz);
    const day = days.get(date) ?? {
      date,
      availabilitySubmissions: 0,
      invalids: 0,
      byReason: {},
    };
    days.set(date, day);
    if (row.type === "availability_submit") {
      availabilitySubmissions += 1;
      day.availabilitySubmissions += 1;
      continue;
    }
    if (row.type !== "answer_submit_invalid") continue;

    const reason = answerInvalidReason(row);
    const device =
      row.uaClass === "mobile" || row.uaClass === "desktop" ? row.uaClass : "other";
    const language = primaryLanguageSubtag(row.language) ?? "(unknown)";
    const key = answerPriorKey(row);
    const marks = key ? prior.get(key) : undefined;
    const hadSlot = marks?.slotAt != null && marks.slotAt < at;
    const hadName = marks?.nameAt != null && marks.nameAt < at;

    let reasonRow = byReason.get(reason);
    if (!reasonRow) {
      reasonRow = {
        reason,
        count: 0,
        mobile: 0,
        desktop: 0,
        other: 0,
        languages: {},
        both: 0,
        slotOnly: 0,
        nameOnly: 0,
        neither: 0,
        languageCounts: new Map(),
      };
      byReason.set(reason, reasonRow);
    }
    reasonRow.count += 1;
    reasonRow[device] += 1;
    reasonRow.languageCounts.set(language, (reasonRow.languageCounts.get(language) ?? 0) + 1);
    // The four cells are exclusive. `both` is not also counted as slot-only.
    if (hadSlot && hadName) reasonRow.both += 1;
    else if (hadSlot) reasonRow.slotOnly += 1;
    else if (hadName) reasonRow.nameOnly += 1;
    else reasonRow.neither += 1;

    invalids += 1;
    day.invalids += 1;
    day.byReason[reason] = (day.byReason[reason] ?? 0) + 1;
  }

  const reasons = [...byReason.values()]
    .map((bucket) => {
      const languages: Record<string, number> = {};
      for (const language of [...bucket.languageCounts.keys()].sort()) {
        languages[language] = bucket.languageCounts.get(language) as number;
      }
      return {
        reason: bucket.reason,
        count: bucket.count,
        mobile: bucket.mobile,
        desktop: bucket.desktop,
        other: bucket.other,
        languages,
        both: bucket.both,
        slotOnly: bucket.slotOnly,
        nameOnly: bucket.nameOnly,
        neither: bucket.neither,
      };
    })
    .sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason));

  return {
    availabilitySubmissions,
    invalids,
    excludedInternal,
    excludedBot,
    reasons,
    daily: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)),
  };
}

