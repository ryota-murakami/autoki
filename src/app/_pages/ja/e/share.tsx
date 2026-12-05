import type { Metadata } from "next";
import { SharePageClient } from "@/components/share-page-client";
import { eventPageMetadata } from "@/lib/event-metadata";
import { getEventById, requireEvent } from "@/lib/events";

type PageProps = {
  params: Promise<{ id: string }>;
};

/** Title edits reach unfurls within a minute, and sooner via revalidatePath. */
export const revalidate = 60;

/**
 * Dynamic share-page metadata: event name for unfurls, always noindex.
 *
 * @param params - Route id for `/e/[id]`.
 * @returns {@link eventPageMetadata} for the loaded event.
 */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  try {
    const event = await getEventById(id);
    return eventPageMetadata(event, `/ja/e/${id}`, "share");
  } catch {
    return eventPageMetadata(null, `/ja/e/${id}`, "share");
  }
}

/** Public share page route for invitee availability. @example /e/[id] */
export default async function EventSharePage({ params }: PageProps) {
  const { id } = await params;
  await requireEvent(id);
  return <SharePageClient eventId={id} />;
}
