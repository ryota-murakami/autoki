import { NextRequest, NextResponse } from "next/server";
import { nanoid } from "nanoid";
import { guardWrite, tooManyResponse } from "@/lib/api-guard";
import { ensureDb } from "@/lib/db";
import { events } from "@/lib/db/schema";
import {
  analyticsContextFromRequest,
  readVisitorIdFromRequest,
  trackAnalyticsSafe,
} from "@/lib/analytics";
import { readEventDraft, type EventDraftInput } from "@/lib/event-draft";
import { RATE_WINDOW_MS, takeRateLimit } from "@/lib/rate-limit";

export type CreateEventBody = EventDraftInput;

/**
 * Create a new schedulable event and return share/results URLs.
 *
 * @example POST /api/events
 */
export async function POST(request: NextRequest) {
  try {
    // One isolate-wide cap, then a per-address cap inside {@link guardWrite}.
    const global = takeRateLimit("create:global", 60, RATE_WINDOW_MS);
    if (!global.ok) return tooManyResponse(global.retryAfterSeconds);

    const guarded = await guardWrite(request, "create", 10, 32_768);
    if (!guarded.ok) return guarded.response;
    const body = guarded.value as CreateEventBody;
    const read = readEventDraft(body);
    if (!read.ok) {
      return NextResponse.json({ error: read.error }, { status: 400 });
    }

    const db = await ensureDb();
    const id = nanoid(10);
    const organizerKey = nanoid(16);
    const createdAt = new Date().toISOString();
    const { draft, slotKeys } = read;
    const { allowMaybe, ...columns } = draft;

    await db.insert(events).values({
      id,
      organizerKey,
      createdAt,
      ...columns,
      allowMaybe: allowMaybe ? 1 : 0,
    });

    await trackAnalyticsSafe({
      type: "create_event",
      visitorId: readVisitorIdFromRequest(request),
      path: "/create",
      metadata: { eventId: id, slotCount: slotKeys.length, maybe_enabled: allowMaybe },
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
