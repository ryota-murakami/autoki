import { NextRequest, NextResponse } from "next/server";
import { count, eq } from "drizzle-orm";
import { guardWrite } from "@/lib/api-guard";
import {
  analyticsContextFromRequest,
  readVisitorIdFromRequest,
  trackAnalyticsSafe,
} from "@/lib/analytics";
import { ensureDb } from "@/lib/db";
import { availabilities, events } from "@/lib/db/schema";
import {
  EVENT_TITLE_MAX,
  isTitleOnlyEdit,
  readEventDraft,
  type EventDraftInput,
} from "@/lib/event-draft";
import { buildEventEditView, planEventEdit } from "@/lib/event-edit";
import { isPublicId } from "@/lib/public-id";
import { organizerKeyMatches } from "@/lib/secrets";

type RouteContext = { params: Promise<{ id: string }> };

/**
 * Load the organizer edit form.
 *
 * The created page and the results page link here with the same secret key
 * as confirm. Missing key is 401. A wrong key is 403. The body never includes
 * the key.
 *
 * @example GET /api/events/[id]/edit?key=...
 */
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

    const [counted] = await db
      .select({ value: count() })
      .from(availabilities)
      .where(eq(availabilities.eventId, id));

    return NextResponse.json(buildEventEditView(event, Number(counted?.value ?? 0)));
  } catch (error) {
    console.error("load event edit failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}

/**
 * Save organizer changes onto the existing event id.
 *
 * A body with only `title` updates the name even after answers arrive.
 * A full settings body rewrites the grid only when nobody has answered.
 * Answers that would no longer match a slot are not deleted; the save is
 * rejected with `answers_exist` instead.
 *
 * @example PATCH /api/events/[id]/edit { "key": "...", "title": "Dinner" }
 */
export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    if (!isPublicId(id)) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    const guarded = await guardWrite(request, "edit", 60, 32_768);
    if (!guarded.ok) return guarded.response;
    const body = guarded.value as EventDraftInput & { key?: unknown };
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

    const [counted] = await db
      .select({ value: count() })
      .from(availabilities)
      .where(eq(availabilities.eventId, id));
    const answerCount = Number(counted?.value ?? 0);

    // Title-only is the path once answers exist. It never touches slot keys.
    if (isTitleOnlyEdit(body)) {
      const title = body.title?.replace(/[\u0000-\u001f\u007f]/g, "").trim() ?? "";
      if (!title) {
        return NextResponse.json({ error: "title_required" }, { status: 400 });
      }
      if (title.length > EVENT_TITLE_MAX) {
        return NextResponse.json({ error: "title_too_long" }, { status: 400 });
      }
      await db.update(events).set({ title }).where(eq(events.id, id));
      trackEdit(request, id, false, answerCount);
      return NextResponse.json({
        id,
        title,
        structural: false,
        confirmedCleared: false,
        answerCount,
        slotCount: buildEventEditView({ ...event, title }, answerCount).slotKeys.length,
      });
    }

    const read = readEventDraft(body);
    if (!read.ok) {
      return NextResponse.json({ error: read.error }, { status: 400 });
    }

    const planned = planEventEdit({
      current: event,
      draft: read.draft,
      answerCount,
      confirmedSlot: event.confirmedSlot ?? null,
    });
    if (!planned.ok) {
      return NextResponse.json({ error: planned.error }, { status: 409 });
    }

    const { plan } = planned;
    if (plan.structural) {
      // Post-create adds and removals belong to the old grid. The new settings replace them.
      await db
        .update(events)
        .set({
          ...plan.draft,
          addedSlots: null,
          removedSlots: null,
          confirmedSlot: plan.confirmedSlot,
        })
        .where(eq(events.id, id));
    } else {
      await db.update(events).set({ title: plan.title }).where(eq(events.id, id));
    }

    trackEdit(request, id, plan.structural, answerCount);

    return NextResponse.json({
      id,
      title: plan.title,
      structural: plan.structural,
      confirmedCleared: plan.confirmedCleared,
      answerCount,
      slotCount: plan.slotKeys.length,
    });
  } catch (error) {
    console.error("edit event failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}

function trackEdit(
  request: NextRequest,
  eventId: string,
  structural: boolean,
  answerCount: number,
): void {
  trackAnalyticsSafe({
    type: "event_edit",
    visitorId: readVisitorIdFromRequest(request),
    path: `/e/${eventId}/edit`,
    metadata: { eventId, structural, answerCount },
    ...analyticsContextFromRequest(request),
  });
}
