import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { guardWrite } from "@/lib/api-guard";
import { ensureDb } from "@/lib/db";
import { availabilities, events } from "@/lib/db/schema";
import {
  planAddSlotKeys,
  planRemoveSlot,
  slotKeysForDays,
  stripSlotAnswer,
  type SlotEditError,
  type SlotEditPlan,
} from "@/lib/slot-edits";
import { isPublicId } from "@/lib/public-id";
import { organizerKeyMatches } from "@/lib/secrets";
import { revalidateEventShare } from "@/lib/revalidate-event-share";
import { generateSlotKeys } from "@/lib/slots";

type RouteContext = { params: Promise<{ id: string }> };

const ERROR_STATUS: Record<SlotEditError, number> = {
  invalid_slot: 400,
  dates_required: 400,
  slot_exists: 400,
  not_a_candidate: 400,
  confirmed_slot: 409,
  last_slot: 400,
  too_many: 400,
};

/**
 * Add or remove candidate slots on an existing event.
 *
 * The organizer results page calls this with the same secret key as confirm.
 * Missing key is 401. A wrong key is 403.
 * Additions use the event's original slot-key format. Removal drops only
 * that slot's stored answers and refuses the confirmed slot.
 *
 * @example POST /api/events/[id]/slots { "key": "...", "action": "add", "slotKeys": ["2026-11-02T19:00"] }
 */
export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    if (!isPublicId(id)) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    const guarded = await guardWrite(request, "edit", 60, 16_384);
    if (!guarded.ok) return guarded.response;
    const body = guarded.value as {
      key?: unknown;
      action?: unknown;
      slotKeys?: unknown;
      days?: unknown;
      slotKey?: unknown;
    };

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
    // A decided time is not a candidate grid. Adding hours would split it.
    if (event.dateMode === "fixed") {
      return NextResponse.json({ error: "invalid_slot" }, { status: 400 });
    }

    const nowIso = new Date().toISOString();
    let planned: { ok: true; plan: SlotEditPlan } | { ok: false; error: SlotEditError };
    let removedKey: string | null = null;

    if (body.action === "add") {
      if (!Array.isArray(body.slotKeys) || body.slotKeys.some((item) => typeof item !== "string")) {
        return NextResponse.json({ error: "invalid_slot" }, { status: 400 });
      }
      planned = planAddSlotKeys(event, body.slotKeys, nowIso);
    } else if (body.action === "addDays") {
      if (!Array.isArray(body.days) || body.days.some((item) => typeof item !== "string")) {
        return NextResponse.json({ error: "invalid_slot" }, { status: 400 });
      }
      const dayKeys = slotKeysForDays(event, body.days);
      if (!dayKeys) {
        return NextResponse.json({ error: "invalid_slot" }, { status: 400 });
      }
      planned = planAddSlotKeys(event, dayKeys, nowIso);
    } else if (body.action === "remove") {
      if (typeof body.slotKey !== "string" || !body.slotKey) {
        return NextResponse.json({ error: "invalid_slot" }, { status: 400 });
      }
      planned = planRemoveSlot(event, body.slotKey, event.confirmedSlot ?? null);
      removedKey = body.slotKey;
    } else {
      return NextResponse.json({ error: "invalid_slot" }, { status: 400 });
    }

    if (!planned.ok) {
      return NextResponse.json(
        { error: planned.error },
        { status: ERROR_STATUS[planned.error] },
      );
    }

    const { plan } = planned;
    // Same connection as the rest of the request. Drizzle's transaction helper
    // opens a second libSQL connection, which is a different :memory: database
    // and would drop the schema on the connection this process keeps.
    if (removedKey) {
      const rows = await db
        .select()
        .from(availabilities)
        .where(eq(availabilities.eventId, id));
      for (const row of rows) {
        const nextSlots = stripSlotAnswer(row.slots, removedKey);
        // Rows that never marked this time stay as stored, including legacy arrays.
        if (nextSlots == null) continue;
        await db
          .update(availabilities)
          .set({ slots: nextSlots })
          .where(eq(availabilities.id, row.id));
      }
    }

    await db
      .update(events)
      .set({
        addedSlots: JSON.stringify(plan.added),
        removedSlots: JSON.stringify(plan.removed),
      })
      .where(eq(events.id, id));

    const slotKeys = generateSlotKeys({
      ...event,
      addedSlots: JSON.stringify(plan.added),
      removedSlots: JSON.stringify(plan.removed),
    });
    // The card's date span follows adds and removals.
    await revalidateEventShare(id);

    return NextResponse.json({
      slotKeys,
      confirmedSlot: event.confirmedSlot ?? null,
      inserted: plan.inserted,
    });
  } catch (error) {
    console.error("edit slots failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
