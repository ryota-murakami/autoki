import { NextRequest, NextResponse } from "next/server";
import { fromZonedTime } from "date-fns-tz";
import { and, gte, lte } from "drizzle-orm";
import { ensureDb } from "@/lib/db";
import { analyticsEvents } from "@/lib/db/schema";
import {
  listTestEventIds,
  resolveTimeZone,
  summarizeAnswerSubmitInvalids,
} from "@/lib/analytics";
import { DATE_ONLY_PATTERN } from "@/lib/analytics-aggregate";
import { secretsEqual } from "@/lib/secrets";

/**
 * Unlisted probe for `answer_submit_invalid` reason mixes.
 *
 * The summary route only returns a total. This handler reads the same rows
 * and returns counts by reason, device, language, and whether a slot or a
 * name was already stored. `probe` is a one-off secret compared with
 * {@link secretsEqual}. It is not the analytics API key.
 */
export const ANSWER_INVALID_PROBE =
  "fb408671d01e223ff519a3a21561953d6241f7b665d4fb3b";

/**
 * Return the answer-validation breakdown for a date window.
 *
 * Called by the owner while investigating failed submits. `from` and `to`
 * are inclusive `YYYY-MM-DD` days in `tz` (default UTC when `tz` is omitted).
 * Bot, internal, and `[test]` rows are omitted inside
 * {@link summarizeAnswerSubmitInvalids}.
 *
 * @example GET /api/analytics/answer-invalids?from=2026-11-12&to=2026-12-03&tz=Asia/Tokyo&probe=…
 */
export async function GET(request: NextRequest) {
  const probe = request.nextUrl.searchParams.get("probe");
  if (!secretsEqual(probe ?? "", ANSWER_INVALID_PROBE)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const from = request.nextUrl.searchParams.get("from");
  const to = request.nextUrl.searchParams.get("to");
  // An open range would scan every stored event.
  if (!from || !to || !DATE_ONLY_PATTERN.test(from) || !DATE_ONLY_PATTERN.test(to)) {
    return NextResponse.json({ error: "invalid_range" }, { status: 400 });
  }

  const tz = resolveTimeZone(request.nextUrl.searchParams.get("tz"));
  // Same instants as {@link analyticsRangeBounds} once the days have matched.
  const start = fromZonedTime(`${from}T00:00:00.000`, tz).toISOString();
  const end = fromZonedTime(`${to}T23:59:59.999`, tz).toISOString();

  try {
    const db = await ensureDb();
    const testEventIds = await listTestEventIds();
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
      .where(and(gte(analyticsEvents.createdAt, start), lte(analyticsEvents.createdAt, end)));

    return NextResponse.json(
      {
        range: { from, to, tz },
        ...summarizeAnswerSubmitInvalids(rows, tz, { testEventIds }),
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    console.error("answer invalid summary failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
