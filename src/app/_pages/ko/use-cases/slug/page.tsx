import type { Metadata } from "next";
import { OccasionPageView } from "@/components/occasion-page-view";
import { occasionPageMetadata } from "@/lib/occasions/metadata";
import { OCCASIONS } from "@/lib/occasions/meta";

export const dynamicParams = false;

/**
 * Prebuild every Korean use-case URL.
 *
 * @returns One `{ slug }` per occasion that has a Korean page.
 * @example
 * ```ts
 * generateStaticParams();
 * ```
 */
export function generateStaticParams(): Array<{ slug: string }> {
  return OCCASIONS.flatMap((occasion) =>
    occasion.ko ? [{ slug: occasion.ko.slug }] : [],
  );
}

/**
 * Korean use-case metadata. Japanese and English counterparts stay on their own URLs.
 *
 * @param params - Route slug.
 * @returns Metadata for `/ko/use-cases/[slug]`.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return occasionPageMetadata(slug, "ko");
}

/** Korean scheduling guide. @example GET /ko/use-cases/songnyeonhoe */
export default async function KoreanOccasionPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <OccasionPageView slug={slug} locale="ko" />;
}
