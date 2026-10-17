import { and, eq, gte } from "drizzle-orm";
import { nanoid } from "nanoid";
import type { NextRequest } from "next/server";
import type { AnalyticsPayload } from "@/lib/analytics-types";
import {
  sanitizePath,
  sanitizeVisitorId,
  VISITOR_COOKIE_NAME,
} from "@/lib/analytics-shared";
import { ensureDb } from "@/lib/db";
import { analyticsEvents } from "@/lib/db/schema";

export { ANALYTICS_TYPES, isAnalyticsType } from "@/lib/analytics-types";
export type { AnalyticsPayload, AnalyticsType } from "@/lib/analytics-types";
export {
  aggregateAnalytics,
  analyticsRangeBounds,
  resolveTimeZone,
} from "@/lib/analytics-aggregate";
export type {
  AnalyticsAggregate,
  DailySummary,
  PathBreakdown,
  ReferrerBreakdown,
  SummaryTotals,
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
  return sanitizeVisitorId(request.cookies.get(VISITOR_COOKIE_NAME)?.value);
}

/**
 * Persist one analytics event row, ignoring duplicate page views from remounts.
 *
 * Called from the ingest route and server actions. A second `page_view` with
 * the same {@link AnalyticsPayload.visitorId} + path inside
 * {@link PAGE_VIEW_SERVER_DEDUP_MS} is dropped so React remounts cannot
 * inflate the 100-visitors/day goal.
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
  if (payload.type === "page_view" && visitorId && path) {
    const cutoff = new Date(Date.now() - PAGE_VIEW_SERVER_DEDUP_MS).toISOString();
    const [recent] = await db
      .select({ id: analyticsEvents.id })
      .from(analyticsEvents)
      .where(
        and(
          eq(analyticsEvents.type, "page_view"),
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
    createdAt,
  });

  return { recorded: true };
}

/**
 * Fire-and-forget analytics from server actions/routes.
 *
 * @param payload - Same shape as {@link trackAnalytics}.
 * @example
 * ```ts
 * trackAnalyticsSafe({ type: "create_event", metadata: { eventId: "x" } });
 * ```
 */
export function trackAnalyticsSafe(payload: AnalyticsPayload): void {
  trackAnalytics(payload).catch((error) => {
    console.error("analytics track failed", error);
  });
}
