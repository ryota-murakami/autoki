import type { Metadata } from "next";
import { ResultsPageClient } from "@/components/results-page-client";
import { eventPageMetadata } from "@/lib/event-metadata";
import { getEventById, requireEvent } from "@/lib/events";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ key?: string }>;
};

/**
 * Results metadata uses the event title and never the organizer `key`.
 *
 * @param params - Route id for `/e/[id]/results`.
 * @returns {@link eventPageMetadata} marked noindex.
 */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  try {
    const event = await getEventById(id);
    return eventPageMetadata(event, `/ja/e/${id}/results`, "results");
  } catch {
    return eventPageMetadata(null, `/ja/e/${id}/results`, "results");
  }
}

/** Organizer results page requiring secret key query param. @example /e/[id]/results?key=... */
export default async function EventResultsPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  await requireEvent(id);
  const { key } = await searchParams;

  return <ResultsPageClient eventId={id} organizerKey={key ?? null} />;
}
