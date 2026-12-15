import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { ensureDb } from "@/lib/db";
import { events } from "@/lib/db/schema";
import { eventAllowsMaybe } from "@/lib/availability";
import { parseFixedBlocks } from "@/lib/fixed-attendance";
import { isPublicId } from "@/lib/public-id";
import {
  generateSlotKeys,
  parseExcludedDays,
  parseSpecificDatetimes,
  resolveSlotDuration,
} from "@/lib/slots";

type RouteContext = { params: Promise<{ id: string }> };

/** Fetch public event metadata and slot keys for share page. @example GET /api/events/abc */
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

    const slotKeys = generateSlotKeys(event);
    const excludedDays = event.dateMode === "range" ? parseExcludedDays(event.excludedDays) : [];

    return NextResponse.json({
      id: event.id,
      title: event.title,
      organizerTimezone: event.organizerTimezone,
      dateMode: event.dateMode,
      rangeStart: event.rangeStart,
      rangeEnd: event.rangeEnd,
      specificDays: event.specificDays ? JSON.parse(event.specificDays) : [],
      specificDatetimes: parseSpecificDatetimes(event.specificDatetimes),
      fixedBlocks: event.dateMode === "fixed" ? parseFixedBlocks(event.specificDatetimes) : [],
      timeStart: event.timeStart,
      timeEnd: event.timeEnd,
      slotDurationMinutes: resolveSlotDuration(event),
      timeStartMinutes: event.timeStartMinutes,
      timeEndMinutes: event.timeEndMinutes,
      slotKeys,
      // Old events and a full range omit the key so their JSON stays the same.
      ...(excludedDays.length > 0 ? { excludedDays } : {}),
      confirmedSlot: event.confirmedSlot ?? null,
      allowMaybe: eventAllowsMaybe(event.allowMaybe, event.dateMode),
    });
  } catch (error) {
    console.error("get event failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
