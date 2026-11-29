import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { serverAnalyticsFromRequest, trackAnalyticsSafe } from "@/lib/analytics";
import { ensureDb } from "@/lib/db";
import { events } from "@/lib/db/schema";
import {
  buildIcsEvent,
  calendarAddMetadata,
  calendarDetails,
  endQueryMatches,
  resolveIcsSlotKey,
  slotIntervalUtc,
} from "@/lib/calendar";
import { eventPath } from "@/lib/i18n/paths";
import { isPublicId } from "@/lib/public-id";
import { getSiteUrl } from "@/lib/site";
import { generateSlotKeys, resolveSlotDuration } from "@/lib/slots";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * Download one candidate as a UTC `.ics` file.
 *
 * `start` and `end` are UTC instants. `end` must match that slot plus the
 * event duration, so a crafted query cannot change the length. The calendar
 * buttons link here. No organizer key: the file only contains the public
 * title, time, and event URL. A legacy `start` that is still a slot key
 * is accepted by {@link resolveIcsSlotKey}.
 *
 * @example GET /api/events/[id]/ics?start=2026-10-28T09:00:00.000Z&end=2026-10-28T10:00:00.000Z&locale=ja
 */
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    if (!isPublicId(id)) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    const startParam = request.nextUrl.searchParams.get("start");
    if (!startParam) {
      return NextResponse.json({ error: "invalid_slot" }, { status: 400 });
    }

    const db = await ensureDb();
    const [event] = await db.select().from(events).where(eq(events.id, id)).limit(1);
    if (!event) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    const slotKeys = generateSlotKeys(event);
    const durationMinutes = resolveSlotDuration(event);
    // Only a real candidate can be exported under this event's title.
    const startKey = resolveIcsSlotKey(
      slotKeys,
      event.organizerTimezone,
      durationMinutes,
      startParam,
    );
    if (!startKey) {
      return NextResponse.json({ error: "invalid_slot" }, { status: 400 });
    }

    let range: { start: Date; end: Date };
    try {
      range = slotIntervalUtc(startKey, event.organizerTimezone, durationMinutes);
    } catch {
      return NextResponse.json({ error: "invalid_slot" }, { status: 400 });
    }

    if (!endQueryMatches(range.end, request.nextUrl.searchParams.get("end"))) {
      return NextResponse.json({ error: "time_mismatch" }, { status: 400 });
    }

    const locale = request.nextUrl.searchParams.get("locale") === "en" ? "en" : "ja";
    const eventUrl = `${getSiteUrl()}${eventPath(id, locale)}`;
    // The file response can replace the page. Record here so the click still counts.
    await trackAnalyticsSafe(
      serverAnalyticsFromRequest(request, {
        type: "calendar_add",
        path: eventPath(id, locale),
        title: event.title,
        metadata: calendarAddMetadata({ kind: "ics", eventId: id, slotKey: startKey }),
      }),
    );
    const body = buildIcsEvent({
      uid: `${id}-${startKey}@autoki.app`,
      title: event.title,
      details: calendarDetails(eventUrl, locale),
      eventUrl,
      start: range.start,
      end: range.end,
    });
    // Public ids are already `[A-Za-z0-9_-]`, so the filename stem is never empty.
    const safeId = id.replace(/[^A-Za-z0-9_-]/g, "");

    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="autoki-${safeId}.ics"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("ics download failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
