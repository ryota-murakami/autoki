import { Suspense } from "react";
import type { Metadata } from "next";
import { EventEditClient } from "@/components/event-edit-client";
import { eventPageMetadata } from "@/lib/event-metadata";
import { getEventById, requireEvent } from "@/lib/events";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ key?: string }>;
};

/**
 * English organizer edit page. The key is not part of the canonical URL.
 *
 * @param params - Event id.
 * @returns Metadata marked noindex.
 */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  try {
    const event = await getEventById(id);
    return eventPageMetadata(event, `/en/e/${id}/edit`, "edit");
  } catch {
    return eventPageMetadata(null, `/en/e/${id}/edit`, "edit");
  }
}

/** English settings editor. Share URLs stay on `/en/e/...`. */
export default async function EnglishEventEditPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  await requireEvent(id);
  const { key } = await searchParams;
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-2xl px-4 py-16 text-center text-sm text-slate-500 dark:text-slate-400">…</div>
      }
    >
      <EventEditClient eventId={id} organizerKey={key ?? null} />
    </Suspense>
  );
}
