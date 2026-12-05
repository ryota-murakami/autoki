import type { Metadata } from "next";
import { CreatedPageClient } from "@/components/created-page-client";
import { eventPageMetadata } from "@/lib/event-metadata";
import { getCreatedPageSeed, getEventById, requireEvent } from "@/lib/events";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ key?: string; notice?: string }>;
};

/**
 * Durable post-create URL so refresh does not lose share / results links.
 *
 * @param params - Event id.
 * @returns Metadata marked noindex; never includes the organizer key.
 */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  try {
    const event = await getEventById(id);
    return eventPageMetadata(event, `/ja/e/${id}/created`, "created");
  } catch {
    return eventPageMetadata(null, `/ja/e/${id}/created`, "created");
  }
}

/** Organizer “save these links” page after create. @example /e/[id]/created?key=... */
export default async function EventCreatedPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  await requireEvent(id);
  const { key, notice } = await searchParams;
  const seeded = await getCreatedPageSeed(id);
  return (
    <CreatedPageClient
      eventId={id}
      organizerKey={key ?? null}
      notice={notice === "confirmed-cleared" || notice === "saved" ? notice : null}
      initialTitle={seeded.title}
      initialIntent={seeded.intent}
    />
  );
}
