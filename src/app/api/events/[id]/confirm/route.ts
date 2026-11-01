import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { guardWrite } from "@/lib/api-guard";
import {
  analyticsContextFromRequest,
  readVisitorIdFromRequest,
  trackAnalyticsSafe,
} from "@/lib/analytics";
import { ensureDb } from "@/lib/db";
import { events } from "@/lib/db/schema";
import { isPublicId } from "@/lib/public-id";
import { organizerKeyMatches } from "@/lib/secrets";
import { generateSlotKeys } from "@/lib/slots";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * Set or clear the one confirmed slot for an event.
 *
 * The organizer results page calls this with the secret key. `slotKey`
 * null clears the choice. A non-null key must be one of the event's
 * candidates. Participants read the result from the public event payload.
 *
 * @example POST /api/events/[id]/confirm { "key": "...", "slotKey": "2026-10-28T18:00" }
 */
export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    if (!isPublicId(id)) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    const guarded = await guardWrite(request, "edit", 60, 8_192);
    if (!guarded.ok) return guarded.response;
    const body = guarded.value as { key?: unknown; slotKey?: unknown };

    if (typeof body.key !== "string" || !body.key) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const db = await ensureDb();
    const [event] = await db.select().from(events).where(eq(events.id, id)).limit(1);
    if (!event) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    if (!organizerKeyMatches(event.organizerKey, body.key)) {
      return NextResponse.json({ error: "unauthorized" }, { status: 403 });
    }

    if (body.slotKey === null) {
      await db.update(events).set({ confirmedSlot: null }).where(eq(events.id, id));
      return NextResponse.json({ confirmedSlot: null });
    }

    if (typeof body.slotKey !== "string" || !generateSlotKeys(event).includes(body.slotKey)) {
      return NextResponse.json({ error: "invalid_slot" }, { status: 400 });
    }

    const changed = event.confirmedSlot !== body.slotKey;
    await db
      .update(events)
      .set({ confirmedSlot: body.slotKey })
      .where(eq(events.id, id));

    // Clearing is a different request (`slotKey: null`) and is not a confirm.
    // Repeating the same slot must not add another row.
    if (changed) {
      await trackAnalyticsSafe({
        type: "slot_confirm",
        visitorId: readVisitorIdFromRequest(request),
        path: `/e/${id}/results`,
        metadata: { eventId: id, slotKey: body.slotKey },
        ...analyticsContextFromRequest(request),
      });
    }

    return NextResponse.json({ confirmedSlot: body.slotKey });
  } catch (error) {
    console.error("confirm slot failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
