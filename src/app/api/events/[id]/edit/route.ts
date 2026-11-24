import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { guardWrite } from "@/lib/api-guard";
import { serverAnalyticsFromRequest, trackAnalyticsSafe } from "@/lib/analytics";
import {
  answersIncludeMaybe,
  eventAllowsMaybe,
  parseAvailabilitySlots,
} from "@/lib/availability";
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
import { revalidateEventShare } from "@/lib/revalidate-event-share";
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

    const rows = await db
      .select({ slots: availabilities.slots })
      .from(availabilities)
      .where(eq(availabilities.eventId, id));

    return NextResponse.json(
      buildEventEditView(event, rows.length, rows.some((row) => answerHasMaybe(row.slots))),
    );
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

    const rows = await db
      .select({ slots: availabilities.slots })
      .from(availabilities)
      .where(eq(availabilities.eventId, id));
    const answerCount = rows.length;
    const hadExistingMaybe = rows.some((row) => answerHasMaybe(row.slots));

    // Title-only is the path once answers exist. The maybe switch still saves.
    if (isTitleOnlyEdit(body)) {
      const title = body.title?.replace(/[\u0000-\u001f\u007f]/g, "").trim() ?? "";
      if (!title) {
        return NextResponse.json({ error: "title_required" }, { status: 400 });
      }
      if (title.length > EVENT_TITLE_MAX) {
        return NextResponse.json({ error: "title_too_long" }, { status: 400 });
      }
      const allowMaybe = allowMaybePatch(body.allowMaybe, event.dateMode);
      await db
        .update(events)
        .set(allowMaybe === undefined ? { title } : { title, allowMaybe: allowMaybe ? 1 : 0 })
        .where(eq(events.id, id));
      await trackEdit(request, id, false, answerCount, title);
      if (allowMaybe !== undefined) {
        await trackMaybeToggle(
          request,
          id,
          event.allowMaybe,
          allowMaybe,
          event.dateMode,
          hadExistingMaybe,
          title,
        );
      }
      await revalidateEventShare(id);
      return NextResponse.json({
        id,
        title,
        structural: false,
        confirmedCleared: false,
        answerCount,
        allowMaybe: allowMaybe ?? eventAllowsMaybe(event.allowMaybe, event.dateMode),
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
    const { allowMaybe, ...columns } = plan.draft;
    if (plan.structural) {
      // Post-create adds and removals belong to the old grid. The new settings replace them.
      await db
        .update(events)
        .set({
          ...columns,
          allowMaybe: allowMaybe ? 1 : 0,
          addedSlots: null,
          removedSlots: null,
          confirmedSlot: plan.confirmedSlot,
        })
        .where(eq(events.id, id));
    } else {
      // The grid did not change. Title and the たぶん switch can still move.
      await db
        .update(events)
        .set({ title: plan.title, allowMaybe: allowMaybe ? 1 : 0 })
        .where(eq(events.id, id));
    }

    await trackEdit(request, id, plan.structural, answerCount, plan.title);
    await trackMaybeToggle(
      request,
      id,
      event.allowMaybe,
      allowMaybe,
      event.dateMode,
      hadExistingMaybe,
      plan.title,
    );
    await revalidateEventShare(id);

    return NextResponse.json({
      id,
      title: plan.title,
      structural: plan.structural,
      confirmedCleared: plan.confirmedCleared,
      answerCount,
      allowMaybe,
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
  title: string,
): Promise<void> {
  return trackAnalyticsSafe(
    serverAnalyticsFromRequest(request, {
      type: "event_edit",
      path: `/e/${eventId}/edit`,
      title,
      metadata: { eventId, structural, answerCount },
    }),
  );
}

/**
 * Record a たぶん switch change, and skip a save that left it alone.
 *
 * The edit route calls this after the row is written. Fixed attendance
 * never emits it. `from` / `to` are the stored booleans.
 *
 * @param stored - Previous `allow_maybe` column.
 * @param next - Value just saved.
 * @param hadExistingMaybe - True when some answer already contains たぶん.
 */
function trackMaybeToggle(
  request: NextRequest,
  eventId: string,
  stored: number | null,
  next: boolean,
  dateMode: string,
  hadExistingMaybe: boolean,
  title: string,
): Promise<void> {
  const previous = eventAllowsMaybe(stored, dateMode);
  // Same position, or an attendance poll, is not a toggle.
  if (dateMode === "fixed" || previous === next) return Promise.resolve();
  return trackAnalyticsSafe(
    serverAnalyticsFromRequest(request, {
      type: "settings_maybe_toggled",
      path: `/e/${eventId}/edit`,
      title,
      metadata: { eventId, from: previous, to: next, had_existing_maybe: hadExistingMaybe },
    }),
  );
}

/**
 * Read an optional maybe flag on a title-only save.
 *
 * Omitted means "do not touch the column". A fixed event cannot turn 未定 off.
 *
 * @param value - `allowMaybe` from the JSON body.
 * @param dateMode - Stored event mode.
 * @returns The next boolean, or undefined when the client did not send one.
 */
function allowMaybePatch(value: unknown, dateMode: string): boolean | undefined {
  if (value === undefined) return undefined;
  if (dateMode === "fixed") return true;
  return value !== false && value !== 0;
}

/** True when one stored answer document contains たぶん. */
function answerHasMaybe(raw: string): boolean {
  return answersIncludeMaybe(parseAvailabilitySlots(raw));
}
