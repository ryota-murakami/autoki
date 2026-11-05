import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { isAnalyticsType, type AnalyticsType } from "./analytics-types";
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
  total: number;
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
 * @returns Field on {@link DailySummary} excluding date, totals, and visitor sets.
 * `page_engage` is not a counter: it only feeds engaged-visitor sets.
 * @example
 * ```ts
 * typeToSummaryKey("share_open"); // "shareOpens"
 * ```
 */
export function typeToSummaryKey(
  type: Exclude<AnalyticsType, "page_engage">,
): keyof Omit<DailySummary, "date" | "total" | "uniqueVisitors" | "engagedVisitors"> {
  switch (type) {
    case "page_view":
      return "pageViews";
    case "create_event":
      return "eventsCreated";
    case "share_open":
      return "shareOpens";
    case "availability_submit":
      return "availabilitySubmissions";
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
    bestSlotViews: 0,
    demoViews: 0,
    demoCompletions: 0,
    ctaClicks: 0,
    calendarAdds: 0,
    eventEdits: 0,
    slotConfirms: 0,
    total: 0,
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

function dayBucket(
  byDate: Map<string, { summary: DailySummary; visitors: Set<string>; engaged: Set<string> }>,
  date: string,
): { summary: DailySummary; visitors: Set<string>; engaged: Set<string> } {
  const existing = byDate.get(date);
  if (existing) return existing;
  const created = {
    summary: emptyDaily(date),
    visitors: new Set<string>(),
    engaged: new Set<string>(),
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
 * Bot rows are omitted from pageViews, uniqueVisitors, engagedVisitors, paths,
 * referrers, and the human `total`. Internal rows (`internal = 1`, or a
 * `localhost` / `127.0.0.1` / `::1` referrer) are omitted from every human
 * counter. Both are returned as separate totals.
 * Visitors whose only human events in the range are direct `page_view`s
 * (no referrer, UTM, or `ref`) and who land in a burst of
 * {@link SUSPECTED_BURST_MIN_VISITORS} such visitors on the same path within
 * {@link SUSPECTED_BURST_WINDOW_MS} are omitted the same way and counted as
 * `suspectedAutomated`. A shared link (`utm` / `ref` / referrer) or any
 * other event, including `page_engage`, keeps the visitor. `utm` lists
 * human external page views that carried a campaign parameter. `refs` lists human
 * page views that carried `?ref=` or a Product Hunt referrer. `ctaClicks` counts
 * `cta_click` rows (participant create prompts) the same way.
 * `calendarAdds` counts `calendar_add` (Google Calendar and .ics).
 * `eventEdits` counts `event_edit` (an organizer changed an existing event).
 * `slotConfirms` counts `slot_confirm` (an organizer set the final slot).
 * `page_engage` rows do not increment pageViews or `total`. They only add the
 * visitor to `engagedVisitors` on the totals, the day, and the path.
 * `devices`, `languages`, and `countries` count human page views only.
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
): AnalyticsAggregate {
  const byDate = new Map<
    string,
    { summary: DailySummary; visitors: Set<string>; engaged: Set<string> }
  >();
  const rangeVisitors = new Set<string>();
  const rangeEngaged = new Set<string>();
  const paths = new Map<string, PathCountBucket>();
  const referrers = new Map<string, CountBucket>();
  const utmBuckets = new Map<string, CountBucket & UtmBreakdown>();
  const refs = new Map<string, CountBucket>();
  const devices = new Map<string, CountBucket>();
  const languages = new Map<string, CountBucket>();
  const countries = new Map<string, CountBucket>();
  const totals = emptyDaily("");
  let bots = 0;
  let internal = 0;
  let suspectedAutomated = 0;
  // Classified once so a burst cannot leak into any human breakdown.
  const suspectedVisitors = findSuspectedAutomatedVisitorIds(rows);

  for (const row of rows) {
    // Our own browsers and crawlers stay out of the human totals.
    if (rowIsInternal(row)) {
      internal += 1;
      continue;
    }
    if (rowIsBot(row)) {
      bots += 1;
      continue;
    }
    if (row.visitorId && suspectedVisitors.has(row.visitorId)) {
      suspectedAutomated += 1;
      continue;
    }

    // Engagement is a separate beacon. It must not inflate page views or total.
    if (row.type === "page_engage") {
      const date = bucketDate(row.createdAt, tz);
      const day = dayBucket(byDate, date);
      const pathBucket = pathBucketFor(paths, pathFromRow(row));
      if (row.visitorId) {
        day.engaged.add(row.visitorId);
        rangeEngaged.add(row.visitorId);
        pathBucket.engaged.add(row.visitorId);
      }
      continue;
    }

    const date = bucketDate(row.createdAt, tz);
    const day = dayBucket(byDate, date);

    day.summary.total += 1;
    totals.total += 1;

    if (isAnalyticsType(row.type) && row.type !== "page_engage") {
      const key = typeToSummaryKey(row.type);
      day.summary[key] += 1;
      totals[key] += 1;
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

  const daily = [...byDate.values()]
    .map(({ summary, visitors, engaged }) => ({
      ...summary,
      uniqueVisitors: visitors.size,
      engagedVisitors: engaged.size,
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
      bestSlotViews: totals.bestSlotViews,
      demoViews: totals.demoViews,
      demoCompletions: totals.demoCompletions,
      ctaClicks: totals.ctaClicks,
      calendarAdds: totals.calendarAdds,
      eventEdits: totals.eventEdits,
      slotConfirms: totals.slotConfirms,
      total: totals.total,
      bots,
      internal,
      suspectedAutomated,
    },
    paths: toPathBreakdown(paths),
    referrers: toBreakdown(referrers, "host") as ReferrerBreakdown[],
    utm: toUtmBreakdown(utmBuckets),
    refs: toBreakdown(refs, "ref") as RefBreakdown[],
    devices: toBreakdown(devices, "device") as DeviceBreakdown[],
    languages: toBreakdown(languages, "language") as LanguageBreakdown[],
    countries: toBreakdown(countries, "country") as CountryBreakdown[],
  };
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

function rowIsInternal(row: AnalyticsRow): boolean {
  if (row.internal === 1 || row.internal === true || row.internal === "1") return true;
  // Checks from dev or preview stored the loopback host with internal = 0.
  return isLoopbackReferrerHost(referrerFromRow(row));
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
  if (referrerFromRow(row) !== DIRECT_REFERRER_HOST) return false;
  if (row.utmSource || row.utmMedium || row.utmCampaign) return false;
  if (refFromRow(row)) return false;
  return true;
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
    if (!current) continue;
    inWindow.set(current.visitorId, (inWindow.get(current.visitorId) ?? 0) + 1);

    // Landings older than the window no longer belong to this burst.
    while (left < right) {
      const oldest = ordered[left];
      if (!oldest || current.at - oldest.at <= SUSPECTED_BURST_WINDOW_MS) break;
      const next = (inWindow.get(oldest.visitorId) ?? 1) - 1;
      if (next <= 0) inWindow.delete(oldest.visitorId);
      else inWindow.set(oldest.visitorId, next);
      left += 1;
    }

    if (inWindow.size >= SUSPECTED_BURST_MIN_VISITORS) {
      for (const visitorId of inWindow.keys()) suspected.add(visitorId);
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

