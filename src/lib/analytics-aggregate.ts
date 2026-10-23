import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { isAnalyticsType, type AnalyticsType } from "./analytics-types";
import { refFromReferrerHost, referrerHost, sanitizePath, sanitizeRef } from "./analytics-shared";

export const BREAKDOWN_LIMIT = 20;
export const DIRECT_REFERRER_HOST = "(direct)";
export const UNKNOWN_PATH = "(unknown)";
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
};

export type DailySummary = {
  date: string;
  pageViews: number;
  uniqueVisitors: number;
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
  total: number;
};

export type SummaryTotals = Omit<DailySummary, "date"> & {
  /** Rows classified as bots. Excluded from pageViews and uniqueVisitors. */
  bots: number;
  /** Rows from browsers flagged with ?internal=1. Excluded from the other totals. */
  internal: number;
};

export type PathBreakdown = {
  path: string;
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
 * @returns Field on {@link DailySummary} excluding date/total/uniqueVisitors.
 * @example
 * ```ts
 * typeToSummaryKey("share_open"); // "shareOpens"
 * ```
 */
export function typeToSummaryKey(
  type: AnalyticsType,
): keyof Omit<DailySummary, "date" | "total" | "uniqueVisitors"> {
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
  }
}

function emptyDaily(date: string): DailySummary {
  return {
    date,
    pageViews: 0,
    uniqueVisitors: 0,
    eventsCreated: 0,
    shareOpens: 0,
    availabilitySubmissions: 0,
    bestSlotViews: 0,
    demoViews: 0,
    demoCompletions: 0,
    ctaClicks: 0,
    calendarAdds: 0,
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

function toBreakdown(
  buckets: Map<string, CountBucket>,
  keyName: "path" | "host" | "ref",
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
 * Bot rows are omitted from pageViews, uniqueVisitors, paths, referrers, and
 * the human `total`. Internal rows (`internal = 1`) are omitted from every
 * human counter. Both are returned as separate totals. `utm` lists human
 * external page views that carried a campaign parameter. `refs` lists human
 * page views that carried `?ref=` or a Product Hunt referrer. `ctaClicks` counts
 * `cta_click` rows (participant create prompts) the same way.
 * `calendarAdds` counts `calendar_add` (Google Calendar and .ics).
 *
 * @returns Daily series, range totals, and top path/referrer/utm tables.
 * @example
 * ```ts
 * aggregateAnalytics([{ type: "page_view", createdAt: "2026-09-09T15:00:00.000Z", visitorId: "a", path: "/" }], "Asia/Tokyo");
 * ```
 */
export function aggregateAnalytics(
  rows: AnalyticsRow[],
  tz: string,
): AnalyticsAggregate {
  const byDate = new Map<string, { summary: DailySummary; visitors: Set<string> }>();
  const rangeVisitors = new Set<string>();
  const paths = new Map<string, CountBucket>();
  const referrers = new Map<string, CountBucket>();
  const utmBuckets = new Map<string, CountBucket & UtmBreakdown>();
  const refs = new Map<string, CountBucket>();
  const totals = emptyDaily("");
  let bots = 0;
  let internal = 0;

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

    const date = bucketDate(row.createdAt, tz);
    const day = byDate.get(date) ?? {
      summary: emptyDaily(date),
      visitors: new Set<string>(),
    };

    day.summary.total += 1;
    totals.total += 1;

    if (isAnalyticsType(row.type)) {
      const key = typeToSummaryKey(row.type);
      day.summary[key] += 1;
      totals[key] += 1;
    }

    // Unique visitors are defined from page_view + anonymous first-party id.
    if (row.type === "page_view") {
      const path = pathFromRow(row);
      const host = referrerFromRow(row);
      const pathBucket = paths.get(path) ?? { pageViews: 0, visitors: new Set() };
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

      paths.set(path, pathBucket);
      referrers.set(host, referrerBucket);
      addUtmBucket(utmBuckets, row);
      addRefBucket(refs, row);
    }

    byDate.set(date, day);
  }

  const daily = [...byDate.values()]
    .map(({ summary, visitors }) => ({
      ...summary,
      uniqueVisitors: visitors.size,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  return {
    daily,
    totals: {
      pageViews: totals.pageViews,
      uniqueVisitors: rangeVisitors.size,
      eventsCreated: totals.eventsCreated,
      shareOpens: totals.shareOpens,
      availabilitySubmissions: totals.availabilitySubmissions,
      bestSlotViews: totals.bestSlotViews,
      demoViews: totals.demoViews,
      demoCompletions: totals.demoCompletions,
      ctaClicks: totals.ctaClicks,
      calendarAdds: totals.calendarAdds,
      total: totals.total,
      bots,
      internal,
    },
    paths: toBreakdown(paths, "path") as PathBreakdown[],
    referrers: toBreakdown(referrers, "host") as ReferrerBreakdown[],
    utm: toUtmBreakdown(utmBuckets),
    refs: toBreakdown(refs, "ref") as RefBreakdown[],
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
  return row.internal === 1 || row.internal === true || row.internal === "1";
}

function rowIsBot(row: AnalyticsRow): boolean {
  return row.uaClass === "bot";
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

