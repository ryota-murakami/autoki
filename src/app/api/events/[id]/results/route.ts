import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { ensureDb } from "@/lib/db";
import { events } from "@/lib/db/schema";
import {
  analyticsContextFromRequest,
  readVisitorIdFromRequest,
  trackAnalyticsSafe,
} from "@/lib/analytics";
import { eventAllowsMaybe } from "@/lib/availability";
import { loadEventResult } from "@/lib/event-results";
import { isPublicId } from "@/lib/public-id";
import { organizerKeyMatches } from "@/lib/secrets";
import { parseFixedBlocks } from "@/lib/fixed-attendance";
import { isLegacyHourlyEvent, resolveTimeWindow } from "@/lib/slots";

type RouteContext = { params: Promise<{ id: string }> };

/** Return overlap heatmap data for organizer with secret key. @example GET /api/events/[id]/results?key=... */
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    if (!isPublicId(id)) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    const key = request.nextUrl.searchParams.get("key");

    if (!key) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const db = await ensureDb();
    const [event] = await db.select().from(events).where(eq(events.id, id)).limit(1);

    if (!event) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    if (!organizerKeyMatches(event.organizerKey, key)) {
      return NextResponse.json({ error: "unauthorized" }, { status: 403 });
    }

    const result = await loadEventResult(event);

    trackAnalyticsSafe({
      type: "best_slot_view",
      visitorId: readVisitorIdFromRequest(request),
      path: `/e/${id}/results`,
      metadata: { eventId: id, responseCount: result.responses.length },
      ...analyticsContextFromRequest(request),
    });

    const window =
      event.dateMode === "datetimes" || event.dateMode === "fixed"
        ? null
        : resolveTimeWindow(event);

    return NextResponse.json({
      event: {
        id: event.id,
        title: event.title,
        organizerTimezone: event.organizerTimezone,
        dateMode: event.dateMode,
        legacyHourly: isLegacyHourlyEvent(event),
        windowStart: window?.start ?? null,
        windowEnd: window?.end ?? null,
        slotKeys: result.slotKeys,
        slotDurationMinutes: result.durationMinutes,
        confirmedSlot: result.confirmedSlot,
        addedAtBySlot: result.addedAtBySlot,
        allowMaybe: eventAllowsMaybe(event.allowMaybe, event.dateMode),
        fixedBlocks: event.dateMode === "fixed" ? parseFixedBlocks(event.specificDatetimes) : [],
      },
      responseCount: result.responses.length,
      responses: result.responses,
      overlaps: result.overlaps,
      bestSlots: result.bestSlots,
    });
  } catch (error) {
    console.error("get results failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
