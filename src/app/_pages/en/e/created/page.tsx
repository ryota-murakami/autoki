import type { Metadata } from "next";
import { CreatedPageClient } from "@/components/created-page-client";
import { eventPageMetadata } from "@/lib/event-metadata";
import { getCreatedPageSeed, getEventById, requireEvent } from "@/lib/events";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ key?: string; notice?: string }>;
};

/**
 * English post-create page. The organizer key is not part of the canonical URL.
 *
 * @param params - Event id.
 * @returns Metadata marked noindex.
 */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  try {
    const event = await getEventById(id);
    return eventPageMetadata(event, `/en/e/${id}/created`, "created");
  } catch {
    return eventPageMetadata(null, `/en/e/${id}/created`, "created");
  }
}

/** English “save these links” page. Share URLs point at `/en/e/...`. */
export default async function EnglishEventCreatedPage({ params, searchParams }: PageProps) {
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
