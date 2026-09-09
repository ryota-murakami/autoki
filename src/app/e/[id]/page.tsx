import { SharePageClient } from "@/components/share-page-client";

type PageProps = {
  params: Promise<{ id: string }>;
};

/** Public share page route for invitee availability. @example /e/[id] */
export default async function EventSharePage({ params }: PageProps) {
  const { id } = await params;
  return <SharePageClient eventId={id} />;
}
