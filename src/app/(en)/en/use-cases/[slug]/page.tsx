import type { Metadata } from "next";
import { OccasionPageView } from "@/components/occasion-page-view";
import { occasionPageMetadata } from "@/lib/occasions/metadata";
import { OCCASIONS } from "@/lib/occasions/meta";

export const dynamicParams = false;

/**
 * Prebuild every English use-case URL.
 *
 * @returns One `{ slug }` per occasion that has an English page.
 */
export function generateStaticParams(): Array<{ slug: string }> {
  return OCCASIONS.flatMap((occasion) =>
    occasion.en ? [{ slug: occasion.en.slug }] : [],
  );
}

/**
 * English use-case metadata.
 *
 * @param params - Route slug.
 * @returns Metadata for `/en/use-cases/[slug]`.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return occasionPageMetadata(slug, "en");
}

/** English scheduling guide. @example GET /en/use-cases/team-meeting */
export default async function EnglishOccasionPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <OccasionPageView slug={slug} locale="en" />;
}
