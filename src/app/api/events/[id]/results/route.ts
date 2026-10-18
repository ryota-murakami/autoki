import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { ensureDb } from "@/lib/db";
import { availabilities, events } from "@/lib/db/schema";
import {
  analyticsContextFromRequest,
  readVisitorIdFromRequest,
  trackAnalyticsSafe,
} from "@/lib/analytics";
import { parseAvailabilitySlots } from "@/lib/availability";
import {
  computeOverlap,
  generateSlotKeys,
  getBestSlots,
} from "@/lib/slots";

type RouteContext = { params: Promise<{ id: string }> };

/** Return overlap heatmap data for organizer with secret key. @example GET /api/events/[id]/results?key=... */
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const key = request.nextUrl.searchParams.get("key");

    if (!key) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const db = await ensureDb();
    const [event] = await db.select().from(events).where(eq(events.id, id)).limit(1);

    if (!event) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    if (event.organizerKey !== key) {
      return NextResponse.json({ error: "unauthorized" }, { status: 403 });
    }

    const responses = await db
      .select()
      .from(availabilities)
      .where(eq(availabilities.eventId, id));

    const parsedResponses = responses.map((row) => ({
      id: row.id,
      displayName: row.displayName,
      answers: parseAvailabilitySlots(row.slots),
      createdAt: row.createdAt,
    }));

    const slotKeys = generateSlotKeys(event);
    const overlaps = computeOverlap(
      slotKeys,
      parsedResponses,
      event.organizerTimezone,
    );
    const bestSlots = getBestSlots(overlaps, 5);

    trackAnalyticsSafe({
      type: "best_slot_view",
      visitorId: readVisitorIdFromRequest(request),
      path: `/e/${id}/results`,
      metadata: { eventId: id, responseCount: parsedResponses.length },
      ...analyticsContextFromRequest(request),
    });

    return NextResponse.json({
      event: {
        id: event.id,
        title: event.title,
        organizerTimezone: event.organizerTimezone,
        slotKeys,
      },
      responseCount: parsedResponses.length,
      responses: parsedResponses,
      overlaps,
      bestSlots,
    });
  } catch (error) {
    console.error("get results failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
