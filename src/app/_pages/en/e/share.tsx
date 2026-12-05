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
 * English share-page metadata. Always noindex; the event name is for unfurls.
 *
 * @param params - Route id for `/en/e/[id]`.
 * @returns {@link eventPageMetadata} for the loaded event.
 */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  try {
    const event = await getEventById(id);
    return eventPageMetadata(event, `/en/e/${id}`, "share");
  } catch {
    return eventPageMetadata(null, `/en/e/${id}`, "share");
  }
}

/** English invitee page for the same event as `/e/[id]`. @example /en/e/[id] */
export default async function EnglishEventSharePage({ params }: PageProps) {
  const { id } = await params;
  await requireEvent(id);
  return <SharePageClient eventId={id} />;
}
