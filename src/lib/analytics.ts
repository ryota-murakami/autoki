import { nanoid } from "nanoid";
import { ensureDb } from "@/lib/db";
import { analyticsEvents } from "@/lib/db/schema";

export const ANALYTICS_TYPES = [
  "page_view",
  "create_event",
  "share_open",
  "availability_submit",
  "best_slot_view",
] as const;

export type AnalyticsType = (typeof ANALYTICS_TYPES)[number];

export type AnalyticsPayload = {
  type: AnalyticsType;
  metadata?: Record<string, unknown>;
};

/** Persist one analytics event row. @example trackAnalytics({ type: "page_view", metadata: { path: "/" } }) */
export async function trackAnalytics(payload: AnalyticsPayload): Promise<void> {
  const db = await ensureDb();
  await db.insert(analyticsEvents).values({
    id: nanoid(12),
    type: payload.type,
    metadata: payload.metadata ? JSON.stringify(payload.metadata) : null,
    createdAt: new Date().toISOString(),
  });
}

/** Fire-and-forget analytics from server actions/routes. @example trackAnalyticsSafe(payload) */
export function trackAnalyticsSafe(payload: AnalyticsPayload): void {
  trackAnalytics(payload).catch((error) => {
    console.error("analytics track failed", error);
  });
}

/** Validate incoming analytics type string. @example isAnalyticsType("page_view") */
export function isAnalyticsType(value: string): value is AnalyticsType {
  return ANALYTICS_TYPES.includes(value as AnalyticsType);
}

export type DailySummary = {
  date: string;
  pageViews: number;
  eventsCreated: number;
  shareOpens: number;
  availabilitySubmissions: number;
  bestSlotViews: number;
  total: number;
};

/** Map analytics type to summary bucket key. @example typeToSummaryKey("share_open") */
function typeToSummaryKey(type: AnalyticsType): keyof Omit<DailySummary, "date" | "total"> {
  switch (type) {
    case "page_view":
      return "pageViews";
    case "create_event":
      return "eventsCreated";
    case "share_open":
      return "shareOpens";
    case "availability_submit":
      return "availabilitySubmissions";
    case "best_slot_view":
      return "bestSlotViews";
  }
}

/** Aggregate analytics rows by UTC date for summary API. @example aggregateDailySummary(rows) */
export function aggregateDailySummary(
  rows: Array<{ type: string; createdAt: string }>,
): DailySummary[] {
  const byDate = new Map<string, DailySummary>();

  for (const row of rows) {
    const date = row.createdAt.slice(0, 10);
    const existing = byDate.get(date) ?? {
      date,
      pageViews: 0,
      eventsCreated: 0,
      shareOpens: 0,
      availabilitySubmissions: 0,
      bestSlotViews: 0,
      total: 0,
    };

    if (isAnalyticsType(row.type)) {
      const key = typeToSummaryKey(row.type);
      existing[key] += 1;
    }
    existing.total += 1;
    byDate.set(date, existing);
  }

  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}
