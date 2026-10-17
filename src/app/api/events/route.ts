import { NextRequest, NextResponse } from "next/server";
import { nanoid } from "nanoid";
import { ensureDb } from "@/lib/db";
import { events } from "@/lib/db/schema";
import { readVisitorIdFromRequest, trackAnalyticsSafe } from "@/lib/analytics";
import { generateSlotKeys } from "@/lib/slots";

export type CreateEventBody = {
  title: string;
  organizerTimezone: string;
  dateMode: "range" | "specific";
  rangeStart?: string;
  rangeEnd?: string;
  specificDays?: string[];
  timeStart: number;
  timeEnd: number;
};

/** Create a new schedulable event and return share/results URLs. @example POST /api/events */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as CreateEventBody;

    if (!body.title?.trim()) {
      return NextResponse.json({ error: "title_required" }, { status: 400 });
    }

    if (body.timeEnd <= body.timeStart) {
      return NextResponse.json({ error: "time_invalid" }, { status: 400 });
    }

    if (body.dateMode === "range" && (!body.rangeStart || !body.rangeEnd)) {
      return NextResponse.json({ error: "dates_required" }, { status: 400 });
    }

    if (body.dateMode === "specific" && (!body.specificDays || body.specificDays.length === 0)) {
      return NextResponse.json({ error: "dates_required" }, { status: 400 });
    }

    const db = await ensureDb();
    const id = nanoid(10);
    const organizerKey = nanoid(16);
    const createdAt = new Date().toISOString();

    const record = {
      id,
      title: body.title.trim(),
      organizerTimezone: body.organizerTimezone,
      dateMode: body.dateMode,
      rangeStart: body.dateMode === "range" ? body.rangeStart ?? null : null,
      rangeEnd: body.dateMode === "range" ? body.rangeEnd ?? null : null,
      specificDays:
        body.dateMode === "specific" ? JSON.stringify(body.specificDays) : null,
      timeStart: body.timeStart,
      timeEnd: body.timeEnd,
      organizerKey,
      createdAt,
    };

    await db.insert(events).values(record);

    const slotKeys = generateSlotKeys(record);
    if (slotKeys.length === 0) {
      return NextResponse.json({ error: "dates_required" }, { status: 400 });
    }

    trackAnalyticsSafe({
      type: "create_event",
      visitorId: readVisitorIdFromRequest(request),
      path: "/create",
      metadata: { eventId: id, slotCount: slotKeys.length },
    });

    return NextResponse.json({
      id,
      organizerKey,
      sharePath: `/e/${id}`,
      resultsPath: `/e/${id}/results?key=${organizerKey}`,
      slotCount: slotKeys.length,
    });
  } catch (error) {
    console.error("create event failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
