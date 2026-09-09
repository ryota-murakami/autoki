import { ResultsPageClient } from "@/components/results-page-client";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ key?: string }>;
};

/** Organizer results page requiring secret key query param. @example /e/[id]/results?key=... */
export default async function EventResultsPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const { key } = await searchParams;

  return <ResultsPageClient eventId={id} organizerKey={key ?? null} />;
}
