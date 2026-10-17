import { eq } from "drizzle-orm";
import { ensureDb } from "@/lib/db";
import { events, type Event } from "@/lib/db/schema";

/**
 * Load one event for share/results metadata.
 *
 * Used by `generateMetadata` on `/e/[id]` routes so Slack/LINE/X unfurls
 * show the event title without exposing organizer keys.
 *
 * @param id - Public event id from the route.
 * @returns The event row, or null when missing / DB is unavailable.
 * @example
 * ```ts
 * const event = await getEventById("x7k2m9abcd");
 * ```
 */
export async function getEventById(id: string): Promise<Event | null> {
  const db = await ensureDb();
  const [event] = await db.select().from(events).where(eq(events.id, id)).limit(1);
  return event ?? null;
}
