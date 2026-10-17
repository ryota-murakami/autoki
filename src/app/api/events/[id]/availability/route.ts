import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { ensureDb } from "@/lib/db";
import { availabilities, events } from "@/lib/db/schema";
import { readVisitorIdFromRequest, trackAnalyticsSafe } from "@/lib/analytics";
import { generateSlotKeys } from "@/lib/slots";

type RouteContext = { params: Promise<{ id: string }> };

export type SubmitAvailabilityBody = {
  displayName: string;
  slots: string[];
};

/** Store invitee availability for an event. @example POST /api/events/[id]/availability */
export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as SubmitAvailabilityBody;

    if (!body.displayName?.trim()) {
      return NextResponse.json({ error: "name_required" }, { status: 400 });
    }

    if (!body.slots || body.slots.length === 0) {
      return NextResponse.json({ error: "slots_required" }, { status: 400 });
    }

    const db = await ensureDb();
    const [event] = await db.select().from(events).where(eq(events.id, id)).limit(1);

    if (!event) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    const validSlots = new Set(generateSlotKeys(event));
    const filteredSlots = body.slots.filter((slot) => validSlots.has(slot));

    if (filteredSlots.length === 0) {
      return NextResponse.json({ error: "slots_required" }, { status: 400 });
    }

    await db.insert(availabilities).values({
      id: nanoid(12),
      eventId: id,
      displayName: body.displayName.trim(),
      slots: JSON.stringify(filteredSlots),
      createdAt: new Date().toISOString(),
    });

    trackAnalyticsSafe({
      type: "availability_submit",
      visitorId: readVisitorIdFromRequest(request),
      path: `/e/${id}`,
      metadata: { eventId: id, slotCount: filteredSlots.length },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("submit availability failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}

/** List availability submissions for an event (public count only on GET). @example GET /api/events/[id]/availability */
export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const db = await ensureDb();
    const rows = await db
      .select({ id: availabilities.id })
      .from(availabilities)
      .where(eq(availabilities.eventId, id));

    return NextResponse.json({ count: rows.length });
  } catch (error) {
    console.error("get availability count failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
