import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { guardWrite, tooManyResponse } from "@/lib/api-guard";
import {
  isFreshIdempotency,
  isIdempotencyConflict,
  readIdempotencyKey,
} from "@/lib/create-idempotency";
import { ensureDb } from "@/lib/db";
import { events, type Event } from "@/lib/db/schema";
import { serverAnalyticsFromRequest, trackAnalyticsSafe } from "@/lib/analytics";
import { readCreateTemplate } from "@/lib/create-prefill";
import { readEventDraft, type EventDraft, type EventDraftInput } from "@/lib/event-draft";
import { excludedDayCount } from "@/lib/range-excludes";
import { RATE_WINDOW_MS, takeRateLimit } from "@/lib/rate-limit";
import { generateSlotKeys } from "@/lib/slots";

export type CreateEventBody = EventDraftInput & {
  /** UUID minted once per create-form mount. Omitted by older clients. */
  idempotencyKey?: string;
  /** Occasion id from `?template=`. Analytics only. Not stored on the event. */
  template?: string;
};

type CreatedEvent = {
  kind: "created";
  id: string;
  organizerKey: string;
  slotCount: number;
};

type CreateOutcome = { kind: "replay"; event: Event } | CreatedEvent;

/**
 * JSON body shared by a new insert and by an idempotent replay.
 *
 * The create route calls this so a repeat POST cannot drift from the
 * first response. The client only needs `id`, `organizerKey`, and
 * `createdPath` to open the created page.
 *
 * @param id - Public event id.
 * @param organizerKey - Secret for the results and edit URLs.
 * @param slotCount - Candidate count shown nowhere required, kept for older clients.
 * @returns The create response.
 */
function createEventResponse(id: string, organizerKey: string, slotCount: number) {
  return NextResponse.json({
    id,
    organizerKey,
    sharePath: `/e/${id}`,
    resultsPath: `/e/${id}/results?key=${organizerKey}`,
    createdPath: `/e/${id}/created?key=${organizerKey}`,
    slotCount,
  });
}

/**
 * Load the event stored for this create key, if the column has one.
 *
 * The create route calls this before insert and again when the unique
 * index rejects a second insert. Queries stay on the caller's connection:
 * a libSQL interactive transaction drops the local `:memory:` connection.
 *
 * @param db - Schema-ready Drizzle client.
 * @param idempotencyKey - Normalized UUID.
 * @returns The row, or null.
 */
async function findByIdempotencyKey(
  db: Awaited<ReturnType<typeof ensureDb>>,
  idempotencyKey: string,
): Promise<Event | null> {
  const [existing] = await db
    .select()
    .from(events)
    .where(eq(events.idempotencyKey, idempotencyKey))
    .limit(1);
  return existing ?? null;
}

/**
 * Insert a new event, or return one this key already created.
 *
 * `POST` calls this inside the write. A fresh matching key is returned
 * without a second row. A key older than the window is cleared and reused
 * for the new event. Two overlapping inserts hit the unique index; the
 * caller turns that conflict into a replay.
 *
 * @param db - Schema-ready Drizzle client.
 * @param draft - Columns from {@link readEventDraft}.
 * @param slotKeys - Candidates counted on a brand-new response.
 * @param idempotencyKey - Normalized UUID, or null when the client omitted it.
 * @returns The existing row, or the id just inserted.
 */
async function createOrReplay(
  db: Awaited<ReturnType<typeof ensureDb>>,
  draft: EventDraft,
  slotKeys: string[],
  idempotencyKey: string | null,
): Promise<CreateOutcome> {
  if (idempotencyKey) {
    const existing = await findByIdempotencyKey(db, idempotencyKey);
    // Same form, still inside the window: hand back the row already stored.
    if (existing && isFreshIdempotency(existing.createdAt)) {
      return { kind: "replay", event: existing };
    }
    // The key expired. Free it so this submit can store a new event under it.
    if (existing) {
      await db
        .update(events)
        .set({ idempotencyKey: null })
        .where(eq(events.id, existing.id));
    }
  }

  const id = nanoid(10);
  const organizerKey = nanoid(16);
  const createdAt = new Date().toISOString();
  const { allowMaybe, ...columns } = draft;
  await db.insert(events).values({
    id,
    organizerKey,
    createdAt,
    ...columns,
    allowMaybe: allowMaybe ? 1 : 0,
    idempotencyKey,
  });
  return { kind: "created", id, organizerKey, slotCount: slotKeys.length };
}

/**
 * Create a new schedulable event and return share/results URLs.
 *
 * A second POST with the same `idempotencyKey` inside the short window
 * returns the first event instead of inserting another. Missing keys keep
 * the previous behavior.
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
    // readEventDraft already rejected a body that is not an object.
    const idempotencyKey = readIdempotencyKey(body.idempotencyKey);
    if (idempotencyKey === "invalid") {
      return NextResponse.json({ error: "invalid_idempotency_key" }, { status: 400 });
    }

    const db = await ensureDb();
    const { draft, slotKeys } = read;
    let outcome: CreateOutcome;
    try {
      outcome = await createOrReplay(db, draft, slotKeys, idempotencyKey);
    } catch (error) {
      // Two requests passed the lookup together. The unique index keeps one row.
      if (!idempotencyKey || !isIdempotencyConflict(error)) throw error;
      const existing = await findByIdempotencyKey(db, idempotencyKey);
      if (!existing || !isFreshIdempotency(existing.createdAt)) throw error;
      outcome = { kind: "replay", event: existing };
    }

    if (outcome.kind === "replay") {
      return createEventResponse(
        outcome.event.id,
        outcome.event.organizerKey,
        generateSlotKeys(outcome.event).length,
      );
    }

    const template = readCreateTemplate(body.template);
    await trackAnalyticsSafe(
      serverAnalyticsFromRequest(request, {
        type: "create_event",
        path: "/create",
        title: draft.title,
        metadata: {
          eventId: outcome.id,
          slotCount: outcome.slotCount,
          maybe_enabled: draft.allowMaybe,
          // A blank form has no template. Omit the key instead of storing an empty string.
          ...(template ? { template } : {}),
        },
      }),
    );

    // A create that left a day out. Edits and replays do not count again.
    const excludedCount = excludedDayCount(draft.excludedDays);
    if (excludedCount > 0) {
      await trackAnalyticsSafe(
        serverAnalyticsFromRequest(request, {
          type: "create_range_exclude",
          path: "/create",
          title: draft.title,
          metadata: { eventId: outcome.id, excluded_days: excludedCount },
        }),
      );
    }

    return createEventResponse(outcome.id, outcome.organizerKey, outcome.slotCount);
  } catch (error) {
    console.error("create event failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
