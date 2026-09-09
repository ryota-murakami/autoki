import { NextRequest, NextResponse } from "next/server";
import { gte, lte, and } from "drizzle-orm";
import { ensureDb } from "@/lib/db";
import { analyticsEvents } from "@/lib/db/schema";
import { aggregateDailySummary } from "@/lib/analytics";

/** Return daily analytics aggregates for cron/automation fetch. @example GET /api/analytics/summary?from=2026-09-01 */
export async function GET(request: NextRequest) {
  const apiKey = process.env.ANALYTICS_API_KEY;
  const authHeader = request.headers.get("authorization");
  const queryKey = request.nextUrl.searchParams.get("key");

  if (apiKey) {
    const bearer = authHeader?.replace(/^Bearer\s+/i, "");
    if (bearer !== apiKey && queryKey !== apiKey) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
  }

  try {
    const from = request.nextUrl.searchParams.get("from");
    const to = request.nextUrl.searchParams.get("to");

    const db = await ensureDb();

    const conditions = [];
    if (from) {
      conditions.push(gte(analyticsEvents.createdAt, `${from}T00:00:00.000Z`));
    }
    if (to) {
      conditions.push(lte(analyticsEvents.createdAt, `${to}T23:59:59.999Z`));
    }

    const rows = await db
      .select({
        type: analyticsEvents.type,
        createdAt: analyticsEvents.createdAt,
      })
      .from(analyticsEvents)
      .where(conditions.length > 0 ? and(...conditions) : undefined);

    const daily = aggregateDailySummary(rows);
    const totals = daily.reduce(
      (acc, day) => ({
        pageViews: acc.pageViews + day.pageViews,
        eventsCreated: acc.eventsCreated + day.eventsCreated,
        shareOpens: acc.shareOpens + day.shareOpens,
        availabilitySubmissions:
          acc.availabilitySubmissions + day.availabilitySubmissions,
        bestSlotViews: acc.bestSlotViews + day.bestSlotViews,
        total: acc.total + day.total,
      }),
      {
        pageViews: 0,
        eventsCreated: 0,
        shareOpens: 0,
        availabilitySubmissions: 0,
        bestSlotViews: 0,
        total: 0,
      },
    );

    return NextResponse.json({
      generatedAt: new Date().toISOString(),
      range: { from, to },
      totals,
      daily,
    });
  } catch (error) {
    console.error("analytics summary failed", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
