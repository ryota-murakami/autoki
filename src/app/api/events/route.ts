import { NextRequest, NextResponse } from "next/server";
import { nanoid } from "nanoid";
import { ensureDb } from "@/lib/db";
import { events } from "@/lib/db/schema";
import {
  analyticsContextFromRequest,
  readVisitorIdFromRequest,
  trackAnalyticsSafe,
} from "@/lib/analytics";
import { readEventDraft, type EventDraftInput } from "@/lib/event-draft";

export type CreateEventBody = EventDraftInput;

/**
 * Create a new schedulable event and return share/results URLs.
 *
 * @example POST /api/events
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as CreateEventBody;
    const read = readEventDraft(body);
    if (!read.ok) {
      return NextResponse.json({ error: read.error }, { status: 400 });
    }

    const db = await ensureDb();
    const id = nanoid(10);
    const organizerKey = nanoid(16);
    const createdAt = new Date().toISOString();
    const { draft, slotKeys } = read;

    await db.insert(events).values({
      id,
      organizerKey,
      createdAt,
      ...draft,
    });

    trackAnalyticsSafe({
      type: "create_event",
      visitorId: readVisitorIdFromRequest(request),
      path: "/create",
      metadata: { eventId: id, slotCount: slotKeys.length },
      ...analyticsContextFromRequest(request),
    });

    return NextResponse.json({
      id,
      organizerKey,
      sharePath: `/e/${id}`,
      resultsPath: `/e/${id}/results?key=${organizerKey}`,
      createdPath: `/e/${id}/created?key=${organizerKey}`,
      slotCount: slotKeys.length,
    });
  } catch (error) {
    console.error("create event failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
