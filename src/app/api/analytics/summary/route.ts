import { NextRequest, NextResponse } from "next/server";
import { gte, lte, and } from "drizzle-orm";
import { ensureDb } from "@/lib/db";
import { analyticsEvents } from "@/lib/db/schema";
import {
  aggregateAnalytics,
  analyticsRangeBounds,
  analyticsSummaryAllowed,
  listTestEventIds,
  resolveTimeZone,
} from "@/lib/analytics";

/**
 * Return daily analytics aggregates for cron/automation fetch.
 *
 * Bearer / `?key=` auth is required in production. Optional `tz` (e.g. `Asia/Tokyo`)
 * buckets days and interprets `from`/`to` in that zone. Adds
 * `bots`, `internal`, `suspectedAutomated`, `suspectedCrawler`, `utm`, `refs`,
 * `ctaClicks`, `engagedVisitors`, `answerSlotPicks`, `answerNameInputs`,
 * `answerSubmitInvalids`, `createTitleInputs`, `createDatePicks`,
 * `createTimeChanges`, `createSubmitInvalids`, `createRangeExcludes`, `maybeEnabled`, `maybeDisabled`, `maybeToggles`,
 * `confirmShareCopies`, `shareClicks`, `languageSwitches`,
 * `recreateHintViews`, `recreateHintEdits`, `recreateConfirmViews`,
 * `recreateConfirmEdits`, `recreateConfirmNew`, `createDraftRestores`,
 * `devices`, `languages`, `countries`, and `createsByTemplate` without removing
 * existing fields. `createsByTemplate` groups human `create_event` rows by
 * `metadata.template`. A create with no template is `(none)`.
 * Bot, internal, suspected-automated, and suspected-crawler
 * rows are excluded from the human totals. Rows tied to an event whose
 * title starts with `[test]` (case and surrounding space ignored) are
 * internal too, including ones stored earlier with `internal = 0`. A suspected crawler is a direct
 * visit, with no referrer, UTM, or `ref`, whose only events are `page_view`
 * and `page_engage` on one deep SEO page or create URL and which finishes
 * within 15 seconds. The same bucket also includes a dispersed fleet: on one
 * day, at least 8 visitors share a language and device, each with one direct
 * page view and no engage, click, input, answer, or create, across at least
 * 3 paths and 4 countries, and no country is more than 70% of the group.
 * A smaller group stays. Home and `/e/...` stay unless that fleet check hits.
 * One visitor is also `suspectedCrawler` when the language is `zh`, the device
 * is desktop, and the country is set and is not JP, the day is one document
 * (a reload of that path still counts as one), and the first and last event
 * are within 15 seconds. `page_engage` on that document does not keep the day.
 * `utm_source=planner` is the planner's own create link, so the tag alone is
 * not the filter. ja, JP, mobile, a second path, a later return, and `/e/...` stay.
 * `includeSuspected=1` puts the two suspected groups back into those totals
 * and still reports the counts. `refs`
 * breaks down human page views by `?ref=` (and producthunt.com referrers).
 * `engagedVisitors` counts visitors whose beacon fired after they stayed
 * or interacted. `page_engage` rows are not included in `pageViews` or `total`.
 *
 * @example GET /api/analytics/summary?from=2026-09-01&tz=Asia/Tokyo
 */
export async function GET(request: NextRequest) {
  if (
    !analyticsSummaryAllowed({
      apiKey: process.env.ANALYTICS_API_KEY,
      authorization: request.headers.get("authorization"),
      queryKey: request.nextUrl.searchParams.get("key"),
      nodeEnv: process.env.NODE_ENV,
    })
  ) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const from = request.nextUrl.searchParams.get("from");
    const to = request.nextUrl.searchParams.get("to");
    const tz = resolveTimeZone(request.nextUrl.searchParams.get("tz"));
    // Same opt-in style as `?internal=1`. Any other value stays filtered.
    const includeSuspected = request.nextUrl.searchParams.get("includeSuspected") === "1";
    const { start, end } = analyticsRangeBounds(from, to, tz);

    const db = await ensureDb();

    const conditions = [];
    if (start) {
      conditions.push(gte(analyticsEvents.createdAt, start));
    }
    if (end) {
      conditions.push(lte(analyticsEvents.createdAt, end));
    }

    const rows = await db
      .select({
        type: analyticsEvents.type,
        createdAt: analyticsEvents.createdAt,
        visitorId: analyticsEvents.visitorId,
        path: analyticsEvents.path,
        referrerHost: analyticsEvents.referrerHost,
        metadata: analyticsEvents.metadata,
        uaClass: analyticsEvents.uaClass,
        internal: analyticsEvents.internal,
        utmSource: analyticsEvents.utmSource,
        utmMedium: analyticsEvents.utmMedium,
        utmCampaign: analyticsEvents.utmCampaign,
        ref: analyticsEvents.ref,
        language: analyticsEvents.language,
        country: analyticsEvents.country,
      })
      .from(analyticsEvents)
      .where(conditions.length > 0 ? and(...conditions) : undefined);

    const testEventIds = await listTestEventIds();
    const {
      daily,
      totals,
      paths,
      referrers,
      utm,
      refs,
      devices,
      languages,
      countries,
      createsByTemplate,
    } = aggregateAnalytics(rows, tz, { includeSuspected, testEventIds });

    return NextResponse.json({
      generatedAt: new Date().toISOString(),
      range: { from, to, tz },
      totals,
      daily,
      paths,
      referrers,
      utm,
      refs,
      devices,
      languages,
      countries,
      createsByTemplate,
    });
  } catch (error) {
    console.error("analytics summary failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
