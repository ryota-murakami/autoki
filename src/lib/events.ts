import { notFound } from "next/navigation";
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

/**
 * Load an event or answer 404 before the page streams.
 *
 * Share, results, created, and edit pages call this. A missing id used to
 * render the client shell with HTTP 200 and only 「イベントが見つかりません」.
 *
 * @param id - Public event id from the route.
 * @returns The event row.
 * @throws When the id is missing. Next.js turns that into the locale 404.
 * @example
 * ```ts
 * const event = await requireEvent(id);
 * ```
 */
export async function requireEvent(id: string): Promise<Event> {
  const event = await getEventById(id);
  // Missing and unreachable both become the locale 404, not a 200 shell.
  if (!event) notFound();
  return event;
}

/**
 * Name and invite kind for the created page's first paint.
 *
 * Both locale pages call this so the heading is the event name, not the
 * public id, and an attendance event does not briefly use the free-time invite.
 *
 * @param id - Public event id.
 * @returns Empty title and `schedule` when the row cannot be read.
 * @example
 * ```ts
 * const seed = await getCreatedPageSeed("x7k2m9abcd");
 * ```
 */
export async function getCreatedPageSeed(id: string): Promise<{
  title: string;
  intent: "schedule" | "fixed";
}> {
  try {
    const event = await getEventById(id);
    return {
      title: event?.title?.trim() ?? "",
      intent: event?.dateMode === "fixed" ? "fixed" : "schedule",
    };
  } catch {
    return { title: "", intent: "schedule" };
  }
}
