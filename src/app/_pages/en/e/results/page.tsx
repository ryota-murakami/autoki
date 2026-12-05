import type { Metadata } from "next";
import { ResultsPageClient } from "@/components/results-page-client";
import { eventPageMetadata } from "@/lib/event-metadata";
import { getEventById, requireEvent } from "@/lib/events";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ key?: string }>;
};

/**
 * English results metadata. The organizer key stays out of the canonical URL.
 *
 * @param params - Route id for `/en/e/[id]/results`.
 * @returns {@link eventPageMetadata} marked noindex.
 */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  try {
    const event = await getEventById(id);
    return eventPageMetadata(event, `/en/e/${id}/results`, "results");
  } catch {
    return eventPageMetadata(null, `/en/e/${id}/results`, "results");
  }
}

/** English organizer results. Same event as `/e/[id]/results`. */
export default async function EnglishEventResultsPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  await requireEvent(id);
  const { key } = await searchParams;
  return <ResultsPageClient eventId={id} organizerKey={key ?? null} />;
}
