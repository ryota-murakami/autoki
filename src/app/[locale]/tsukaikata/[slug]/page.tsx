import type { Metadata } from "next";
import { OccasionPageView } from "@/components/occasion-page-view";
import { occasionPageMetadata } from "@/lib/occasions/metadata";
import { OCCASIONS } from "@/lib/occasions/meta";

export const dynamicParams = false;

/**
 * Prebuild every Japanese use-case URL.
 *
 * @returns One `{ slug }` per occasion that has a Japanese page.
 * @example
 * ```ts
 * generateStaticParams();
 * ```
 */
export function generateStaticParams(): Array<{ locale: "ja"; slug: string }> {
  return OCCASIONS.flatMap((occasion) =>
    occasion.ja ? [{ locale: "ja", slug: occasion.ja.slug }] : [],
  );
}

/**
 * Japanese use-case metadata. English counterparts live under `/en/use-cases`.
 *
 * @param params - Route slug.
 * @returns Metadata for `/tsukaikata/[slug]`.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return occasionPageMetadata(slug, "ja");
}

/** Japanese scheduling guide. @example GET /tsukaikata/bonenkai */
export default async function OccasionPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <OccasionPageView slug={slug} locale="ja" />;
}
