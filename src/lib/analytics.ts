import { and, eq, gte, sql } from "drizzle-orm";
import { nanoid } from "nanoid";
import type { NextRequest } from "next/server";
import type { AnalyticsPayload, AnalyticsType } from "@/lib/analytics-types";
import {
  classifyUserAgent,
  countryFromVercelHeader,
  INTERNAL_CLIENT_HEADER,
  INTERNAL_COOKIE_NAME,
  isInternalTraffic,
  isTestEventTitle,
  primaryLanguageSubtag,
  REF_COOKIE_NAME,
  referrerHost,
  resolveVisitRef,
  sanitizePath,
  sanitizeRef,
  sanitizeUtm,
  sanitizeVisitorId,
  utmFromSearchParams,
  VISITOR_CLIENT_HEADER,
  VISITOR_COOKIE_NAME,
  type UaClass,
  type UtmFields,
} from "@/lib/analytics-shared";
import { ensureDb } from "@/lib/db";
import { secretsEqual } from "@/lib/secrets";
import { getSiteUrl } from "@/lib/site";
import { analyticsEvents, events } from "@/lib/db/schema";

export { ANALYTICS_TYPES, isAnalyticsType } from "@/lib/analytics-types";
export type { AnalyticsPayload, AnalyticsType } from "@/lib/analytics-types";
export {
  aggregateAnalytics,
  analyticsRangeBounds,
  CREATE_TEMPLATE_NONE,
  resolveTimeZone,
  summarizeAnswerSubmitInvalids,
} from "@/lib/analytics-aggregate";
export type {
  AnalyticsAggregate,
  AnswerInvalidDay,
  AnswerInvalidReasonBreakdown,
  AnswerInvalidSummary,
  CountryBreakdown,
  DailySummary,
  DeviceBreakdown,
  LanguageBreakdown,
  PathBreakdown,
  ReferrerBreakdown,
  RefBreakdown,
  SummaryTotals,
  TemplateBreakdown,
  UtmBreakdown,
} from "@/lib/analytics-aggregate";

export const PAGE_VIEW_SERVER_DEDUP_MS = 3_000;

/**
 * Read the first-party visitor cookie from a Next request.
 *
 * Used by event APIs so create/share/results actions attach the same
 * anonymous id the client tracker already minted.
 *
 * @param request - Incoming App Router request.
 * @returns Sanitized visitor id, or null.
 * @example
 * ```ts
 * readVisitorIdFromRequest(request);
 * ```
 */
export function readVisitorIdFromRequest(request: NextRequest): string | null {
  return (
    sanitizeVisitorId(request.cookies.get(VISITOR_COOKIE_NAME)?.value) ??
    // The create/answer/confirm fetches send the id when the cookie is absent.
    sanitizeVisitorId(request.headers.get(VISITOR_CLIENT_HEADER))
  );
}

/**
 * UA class, internal flag, referrer UTM, language, and country for one request.
 *
 * Event routes and analytics ingest call this so server-side events use
 * the same columns as page views. Body UTM and `ref`, when present, are merged later.
 * Language is the primary Accept-Language subtag. Country is Vercel's
 * `x-vercel-ip-country` code only — the client IP is not read.
 * A loopback `Referer` (`localhost`, `127.0.0.1`, `::1`) is internal traffic.
 *
 * @param request - App Router request.
 * @returns Fields ready to spread into {@link trackAnalytics}.
 * @example
 * ```ts
 * analyticsContextFromRequest(request);
 * ```
 */
export function analyticsContextFromRequest(request: NextRequest): {
  uaClass: UaClass;
  internal: number;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  ref: string | null;
  language: string | null;
  country: string | null;
  /** External referrer hostname. Same-origin and direct visits are null. */
  referrerHost: string | null;
} {
  const referer = request.headers.get("referer");
  let fromReferer: UtmFields | null = null;
  let refererRef: string | null = null;
  let refererHostName: string | null = null;
  // Same-origin production navigations stay direct. Loopback stays a host.
  const storedReferrerHost = referrerHost(referer, getSiteUrl());
  if (referer) {
    try {
      const url = new URL(referer);
      fromReferer = utmFromSearchParams(url.searchParams);
      refererRef = url.searchParams.get("ref");
      refererHostName = referrerHost(referer);
    } catch {
      fromReferer = null;
    }
  }
  return {
    uaClass: classifyUserAgent(request.headers.get("user-agent")),
    internal: isInternalTraffic({
      cookie: request.cookies.get(INTERNAL_COOKIE_NAME)?.value,
      referrerHostName: storedReferrerHost,
      pageUrl: referer,
      requestUrl: request.url,
      header: request.headers.get(INTERNAL_CLIENT_HEADER),
    })
      ? 1
      : 0,
    referrerHost: storedReferrerHost,
    utmSource: fromReferer?.source ?? null,
    utmMedium: fromReferer?.medium ?? null,
    utmCampaign: fromReferer?.campaign ?? null,
    // Page query, then the page URL's query on Referer, then the session cookie.
    ref: resolveVisitRef(
      [
        request.nextUrl.searchParams.get("ref"),
        refererRef,
        request.cookies.get(REF_COOKIE_NAME)?.value,
      ],
      refererHostName,
    ),
    language: primaryLanguageSubtag(request.headers.get("accept-language")),
    country: countryFromVercelHeader(request.headers.get("x-vercel-ip-country")),
  };
}

/**
 * Prefer an explicit UTM payload, then fall back to the referrer query.
 *
 * @param primary - Client-supplied fields (already untrusted).
 * @param fallback - Values parsed from the Referer header.
 * @returns Sanitized source, medium, and campaign.
 * @example
 * ```ts
 * mergeUtm({ source: "newsletter" }, null);
 * ```
 */
export function mergeUtm(
  primary: { source?: unknown; medium?: unknown; campaign?: unknown } | null,
  fallback: UtmFields | null,
): UtmFields {
  return {
    source: sanitizeUtm(primary?.source) ?? fallback?.source ?? null,
    medium: sanitizeUtm(primary?.medium) ?? fallback?.medium ?? null,
    campaign: sanitizeUtm(primary?.campaign) ?? fallback?.campaign ?? null,
  };
}

/**
 * Persist one analytics event row, ignoring duplicate page views from remounts.
 *
 * Called from the ingest route and server actions. A second `page_view` or
 * `page_engage` with the same {@link AnalyticsPayload.visitorId} + path inside
 * {@link PAGE_VIEW_SERVER_DEDUP_MS} is dropped so React remounts cannot
 * inflate the 100-visitors/day goal. Engagement rows do not replace page views.
 *
 * @param payload - Event type plus optional visitor/path/referrer columns.
 * @returns Whether a new row was written.
 * @example
 * ```ts
 * await trackAnalytics({ type: "page_view", path: "/", visitorId: "vid" });
 * ```
 */
export async function trackAnalytics(
  payload: AnalyticsPayload,
): Promise<{ recorded: boolean }> {
  const db = await ensureDb();
  const visitorId = sanitizeVisitorId(payload.visitorId);
  const path = sanitizePath(payload.path);
  const createdAt = new Date().toISOString();

  // Server-side safety net for the client remount burst (same visitor + path).
  // page_engage is deduped on its own type so it cannot suppress the page view.
  if (
    (payload.type === "page_view" || payload.type === "page_engage") &&
    visitorId &&
    path
  ) {
    const cutoff = new Date(Date.now() - PAGE_VIEW_SERVER_DEDUP_MS).toISOString();
    const [recent] = await db
      .select({ id: analyticsEvents.id })
      .from(analyticsEvents)
      .where(
        and(
          eq(analyticsEvents.type, payload.type),
          eq(analyticsEvents.visitorId, visitorId),
          eq(analyticsEvents.path, path),
          gte(analyticsEvents.createdAt, cutoff),
        ),
      )
      .limit(1);

    if (recent) return { recorded: false };
  }

  await db.insert(analyticsEvents).values({
    id: nanoid(12),
    type: payload.type,
    metadata: payload.metadata ? JSON.stringify(payload.metadata) : null,
    visitorId,
    path,
    referrerHost: payload.referrerHost ?? null,
    uaClass: payload.uaClass ?? null,
    internal: payload.internal === 1 ? 1 : payload.internal === 0 ? 0 : null,
    utmSource: payload.utmSource ?? null,
    utmMedium: payload.utmMedium ?? null,
    utmCampaign: payload.utmCampaign ?? null,
    ref: sanitizeRef(payload.ref),
    language: primaryLanguageSubtag(payload.language),
    country: countryFromVercelHeader(payload.country),
    createdAt,
  });

  return { recorded: true };
}

/**
 * Record an analytics event without failing the request that triggered it.
 *
 * Most routes ignore the returned promise. The confirm route awaits it so
 * the `slot_confirm` row is stored before the response, and a tracking
 * failure still does not fail the confirm.
 *
 * @param payload - Same shape as {@link trackAnalytics}.
 * @returns Resolves when the write finished or was logged and swallowed.
 * @example
 * ```ts
 * await trackAnalyticsSafe({ type: "create_event", metadata: { eventId: "x" } });
 * ```
 */
export function trackAnalyticsSafe(payload: AnalyticsPayload): Promise<void> {
  return trackAnalytics(payload).then(
    () => undefined,
    (error) => {
      console.error("analytics track failed", error);
    },
  );
}

/**
 * One server-recorded analytics row, marked internal when this visit is ours.
 *
 * Create, answer, confirm, edit, results, and calendar routes call this.
 * The cookie, the page `?internal=1`, and {@link INTERNAL_CLIENT_HEADER}
 * all count. A title starting with `[test]` counts even when none of those
 * arrived, which is how review fixtures were stored as real creates.
 *
 * @param request - The API request that performed the action.
 * @param input.title - Event title when this row belongs to one event.
 * @returns The payload for {@link trackAnalyticsSafe}.
 * @example
 * ```ts
 * trackAnalyticsSafe(serverAnalyticsFromRequest(request, {
 *   type: "create_event",
 *   path: "/create",
 *   title: "定例",
 * }));
 * ```
 */
export function serverAnalyticsFromRequest(
  request: NextRequest,
  input: {
    type: AnalyticsType;
    path?: string | null;
    metadata?: Record<string, unknown>;
    title?: string | null;
  },
): AnalyticsPayload {
  const context = analyticsContextFromRequest(request);
  // A review title stays internal after the cookie or the header was dropped.
  const internal = context.internal === 1 || isTestEventTitle(input.title) ? 1 : 0;
  return {
    type: input.type,
    visitorId: readVisitorIdFromRequest(request),
    path: input.path,
    metadata: input.metadata,
    ...context,
    internal,
  };
}

/**
 * Event ids whose current title is a review fixture.
 *
 * The summary route calls this so older `internal = 0` rows for those
 * events leave the human counters. Matching is {@link isTestEventTitle}.
 *
 * @returns Ids to pass as `testEventIds` to the aggregator.
 * @example
 * ```ts
 * const testEventIds = await listTestEventIds();
 * ```
 */
export async function listTestEventIds(): Promise<Set<string>> {
  const db = await ensureDb();
  // `[` would be a LIKE class. `instr` matches the literal marker.
  const rows = await db
    .select({ id: events.id, title: events.title })
    .from(events)
    .where(sql`instr(lower(${events.title}), '[test]') > 0`);
  const ids = new Set<string>();
  for (const row of rows) {
    if (isTestEventTitle(row.title)) ids.add(row.id);
  }
  return ids;
}

/**
 * Decide whether the analytics summary may be returned.
 *
 * The summary route calls this before reading rows. Production, including
 * Vercel preview and `next start`, requires `ANALYTICS_API_KEY`. `next dev`
 * stays open when the key is unset. A configured key is compared with
 * {@link secretsEqual} against the bearer token or the `key` query.
 *
 * @param input - Env, header, query, and `NODE_ENV`.
 * @returns Whether the handler should aggregate.
 * @example
 * ```ts
 * analyticsSummaryAllowed({ apiKey: "secret", authorization: "Bearer secret", queryKey: null, nodeEnv: "production" });
 * ```
 */
export function analyticsSummaryAllowed(input: {
  apiKey: string | undefined;
  authorization: string | null;
  queryKey: string | null;
  nodeEnv: string | undefined;
}): boolean {
  const apiKey = input.apiKey?.trim() ?? "";
  if (!apiKey) return input.nodeEnv !== "production";
  const bearer = input.authorization?.replace(/^Bearer\s+/i, "") ?? "";
  return secretsEqual(bearer, apiKey) || secretsEqual(input.queryKey ?? "", apiKey);
}
