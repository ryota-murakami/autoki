import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { ensureDb } from "@/lib/db";
import { events } from "@/lib/db/schema";
import { loadEventResult, toPublicBestSlot } from "@/lib/event-results";
import { confirmedWindowSpan, untouchedSlotKeys } from "@/lib/slots";
import { isPublicId } from "@/lib/public-id";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * Public recommended times for the answer page, without attendee names.
 *
 * The participant page calls this after someone has answered, so each
 * best slot can offer a calendar button. The organizer key is not accepted.
 *
 * @example GET /api/events/[id]/highlights
 */
export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    if (!isPublicId(id)) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    const db = await ensureDb();
    const [event] = await db.select().from(events).where(eq(events.id, id)).limit(1);
    if (!event) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    const result = await loadEventResult(event);
    return NextResponse.json({
      confirmedSlot: result.confirmedSlot,
      slotDurationMinutes: result.durationMinutes,
      // Two touching hours stay one block on the participant banner.
      confirmedSpanMinutes: confirmedWindowSpan(
        result.bestSlots,
        result.durationMinutes,
        result.confirmedSlot,
      ),
      organizerTimezone: event.organizerTimezone,
      title: event.title,
      bestSlots: result.bestSlots.map(toPublicBestSlot),
      // Score 0 slots never enter bestSlots. The answer page still names them.
      untouchedSlotKeys: untouchedSlotKeys(result.overlaps),
    });
  } catch (error) {
    console.error("get highlights failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
