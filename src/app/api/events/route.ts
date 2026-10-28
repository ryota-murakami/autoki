import { NextRequest, NextResponse } from "next/server";
import { nanoid } from "nanoid";
import { ensureDb } from "@/lib/db";
import { events } from "@/lib/db/schema";
import {
  analyticsContextFromRequest,
  readVisitorIdFromRequest,
  trackAnalyticsSafe,
} from "@/lib/analytics";
import { readFixedBlocks, serializeFixedBlocks } from "@/lib/fixed-attendance";
import {
  createSlotFailure,
  generateSlotKeys,
  hoursFromMinuteWindow,
  isSlotDuration,
  parseSpecificDatetimes,
  resolveSlotDuration,
  type DateMode,
} from "@/lib/slots";

export type CreateEventBody = {
  title: string;
  organizerTimezone: string;
  dateMode: DateMode;
  rangeStart?: string;
  rangeEnd?: string;
  specificDays?: string[];
  specificDatetimes?: string[];
  fixedBlocks?: unknown;
  timeStart?: number;
  timeEnd?: number;
  timeStartMinutes?: number;
  timeEndMinutes?: number;
  slotDurationMinutes?: number;
};

/**
 * Create a new schedulable event and return share/results URLs.
 *
 * @example POST /api/events
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as CreateEventBody;
    const dateMode = body.dateMode;

    if (!body.title?.trim()) {
      return NextResponse.json({ error: "title_required" }, { status: 400 });
    }

    if (
      dateMode !== "range" &&
      dateMode !== "specific" &&
      dateMode !== "datetimes" &&
      dateMode !== "fixed"
    ) {
      return NextResponse.json({ error: "dates_required" }, { status: 400 });
    }

    const fixed =
      dateMode === "fixed" ? readFixedBlocks(body.fixedBlocks) : null;
    if (fixed && !fixed.ok) {
      return NextResponse.json({ error: fixed.error }, { status: 400 });
    }

    const requestedDuration = isSlotDuration(body.slotDurationMinutes)
      ? body.slotDurationMinutes
      : 60;

    const specificDatetimes =
      dateMode === "datetimes"
        ? parseSpecificDatetimes(body.specificDatetimes)
        : [];

    if (dateMode === "datetimes" && specificDatetimes.length === 0) {
      return NextResponse.json({ error: "dates_required" }, { status: 400 });
    }

    if (dateMode === "range" && (!body.rangeStart || !body.rangeEnd)) {
      return NextResponse.json({ error: "dates_required" }, { status: 400 });
    }

    if (
      dateMode === "specific" &&
      (!body.specificDays || body.specificDays.length === 0)
    ) {
      return NextResponse.json({ error: "dates_required" }, { status: 400 });
    }

    const firstFixed = fixed?.ok ? fixed.blocks[0] : null;
    const timeStartMinutes =
      dateMode === "datetimes"
        ? 0
        : firstFixed
          ? firstFixed.startMinutes
          : (body.timeStartMinutes ?? (body.timeStart ?? 9) * 60);
    const timeEndMinutes =
      dateMode === "datetimes"
        ? 24 * 60
        : firstFixed
          ? firstFixed.endMinutes
          : (body.timeEndMinutes ?? (body.timeEnd ?? 18) * 60);

    if (dateMode !== "datetimes" && dateMode !== "fixed" && timeEndMinutes <= timeStartMinutes) {
      return NextResponse.json({ error: "time_invalid" }, { status: 400 });
    }

    // A 20:00–20:30 window with a 60-minute choice is stored as 30 minutes.
    const slotDurationMinutes =
      dateMode === "datetimes"
        ? requestedDuration
        : firstFixed
          ? firstFixed.endMinutes - firstFixed.startMinutes
          : resolveSlotDuration({
            organizerTimezone: body.organizerTimezone,
            dateMode,
            timeStart: 0,
            timeEnd: 24,
            slotDurationMinutes: requestedDuration,
            timeStartMinutes,
            timeEndMinutes,
          });

    const { timeStart, timeEnd } = hoursFromMinuteWindow(
      timeStartMinutes,
      timeEndMinutes,
    );

    const db = await ensureDb();
    const id = nanoid(10);
    const organizerKey = nanoid(16);
    const createdAt = new Date().toISOString();

    const record = {
      id,
      title: body.title.trim(),
      organizerTimezone: body.organizerTimezone,
      dateMode,
      rangeStart: dateMode === "range" ? body.rangeStart ?? null : null,
      rangeEnd: dateMode === "range" ? body.rangeEnd ?? null : null,
      specificDays:
        dateMode === "specific" ? JSON.stringify(body.specificDays) : null,
      specificDatetimes:
        dateMode === "datetimes"
          ? JSON.stringify(specificDatetimes)
          : fixed?.ok
            ? serializeFixedBlocks(fixed.blocks)
            : null,
      timeStart,
      timeEnd,
      slotDurationMinutes,
      timeStartMinutes: dateMode === "datetimes" ? null : timeStartMinutes,
      timeEndMinutes: dateMode === "datetimes" ? null : timeEndMinutes,
      organizerKey,
      createdAt,
    };

    const failure = createSlotFailure(record, new Date());
    if (failure) {
      return NextResponse.json({ error: failure }, { status: 400 });
    }

    const slotKeys = generateSlotKeys(record);

    await db.insert(events).values(record);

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
