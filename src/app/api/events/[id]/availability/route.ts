import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { guardWrite } from "@/lib/api-guard";
import { ensureDb } from "@/lib/db";
import { availabilities, events } from "@/lib/db/schema";
import {
  analyticsContextFromRequest,
  readVisitorIdFromRequest,
  trackAnalyticsSafe,
} from "@/lib/analytics";
import { isPublicId } from "@/lib/public-id";
import {
  answersForStorage,
  countAnsweredSlots,
  countChosenAnswers,
  eventAllowsMaybe,
  maybeAnswerRejected,
  normalizeSubmitAnswers,
  parseAvailabilitySlots,
  readDisplayName,
  serializeAvailabilitySlots,
  type AnswerState,
} from "@/lib/availability";
import {
  addedAtForSlots,
  generateSlotKeys,
  hydrateStoredAnswers,
} from "@/lib/slots";

type RouteContext = { params: Promise<{ id: string }> };

export type SubmitAvailabilityBody = {
  id?: string;
  displayName: string;
  slots?: string[];
  answers?: Record<string, AnswerState>;
  /**
   * `3` when the grey-start grid submitted.
   * Omitted by older clients, which still mean a missing key is 不可.
   * {@link answersForStorage} branches on this.
   */
  answersVersion?: number;
};

/**
 * Insert or update invitee availability for an event.
 *
 * Passing `{@link SubmitAvailabilityBody.id}` updates that row when it
 * belongs to the event so the same browser does not create duplicates.
 *
 * @example POST /api/events/[id]/availability
 */
export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    if (!isPublicId(id)) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    const guarded = await guardWrite(request, "answer", 120, 65_536);
    if (!guarded.ok) return guarded.response;
    const body = guarded.value as SubmitAvailabilityBody;

    const name = readDisplayName(body.displayName);
    if (!name.ok) {
      return NextResponse.json({ error: name.error }, { status: 400 });
    }

    const submitted = normalizeSubmitAnswers(body);

    const db = await ensureDb();
    const [event] = await db.select().from(events).where(eq(events.id, id)).limit(1);

    if (!event) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    const validSlots = generateSlotKeys(event);
    const answers = answersForStorage(submitted, validSlots, body.answersVersion);
    const allowMaybe = eventAllowsMaybe(event.allowMaybe, event.dateMode);
    // A schedule poll with the switch off cannot store a new たぶん. 未定 still can.
    if (maybeAnswerRejected(answers, allowMaybe)) {
      return NextResponse.json({ error: "maybe_disabled" }, { status: 400 });
    }
    // 不参加 is a complete answer on a decided time. A scheduling grid still
    // needs at least one yes or maybe.
    const answered =
      event.dateMode === "fixed" ? countChosenAnswers(answers) : countAnsweredSlots(answers);

    if (answered === 0) {
      return NextResponse.json({ error: "slots_required" }, { status: 400 });
    }

    const slotsJson = serializeAvailabilitySlots(answers);
    const displayName = name.name;
    // A client id is only a lookup key. Anything this app did not mint is ignored.
    let answerId = typeof body.id === "string" && isPublicId(body.id) ? body.id : null;

    if (answerId) {
      const [existing] = await db
        .select({ id: availabilities.id })
        .from(availabilities)
        .where(
          and(eq(availabilities.id, answerId), eq(availabilities.eventId, id)),
        )
        .limit(1);

      if (existing) {
        await db
          .update(availabilities)
          .set({
            displayName,
            slots: slotsJson,
            // Last submit is the moment they saw the current candidates.
            // Slots added after this stay unanswered instead of counting as no.
            createdAt: new Date().toISOString(),
          })
          .where(eq(availabilities.id, existing.id));
      } else {
        // Stale localStorage id — insert a fresh row instead of 404.
        answerId = nanoid(12);
        await db.insert(availabilities).values({
          id: answerId,
          eventId: id,
          displayName,
          slots: slotsJson,
          createdAt: new Date().toISOString(),
        });
      }
    } else {
      answerId = nanoid(12);
      await db.insert(availabilities).values({
        id: answerId,
        eventId: id,
        displayName,
        slots: slotsJson,
        createdAt: new Date().toISOString(),
      });
    }

    await trackAnalyticsSafe({
      type: "availability_submit",
      visitorId: readVisitorIdFromRequest(request),
      path: `/e/${id}`,
      metadata: { eventId: id, slotCount: countAnsweredSlots(answers) },
      ...analyticsContextFromRequest(request),
    });

    return NextResponse.json({ ok: true, id: answerId });
  } catch (error) {
    console.error("submit availability failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}

/**
 * Public count, or one stored answer when `answerId` is provided.
 *
 * The id is an unguessable nanoid kept in the invitee's localStorage.
 *
 * @example GET /api/events/[id]/availability?answerId=...
 */
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    if (!isPublicId(id)) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    const answerId = request.nextUrl.searchParams.get("answerId");
    if (answerId && !isPublicId(answerId)) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    const db = await ensureDb();

    if (answerId) {
      const [row] = await db
        .select()
        .from(availabilities)
        .where(
          and(eq(availabilities.id, answerId), eq(availabilities.eventId, id)),
        )
        .limit(1);

      if (!row) {
        return NextResponse.json({ error: "not_found" }, { status: 404 });
      }

      const [event] = await db.select().from(events).where(eq(events.id, id)).limit(1);
      if (!event) {
        return NextResponse.json({ error: "not_found" }, { status: 404 });
      }

      const stored = parseAvailabilitySlots(row.slots);
      const slotKeys = generateSlotKeys(event);
      // Legacy blanks come back as 不可. Slots added later come back grey.
      const answers = hydrateStoredAnswers(
        stored,
        slotKeys,
        row.createdAt,
        addedAtForSlots(event, slotKeys),
      );

      return NextResponse.json({
        id: row.id,
        displayName: row.displayName,
        answers,
      });
    }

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
