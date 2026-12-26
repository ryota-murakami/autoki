import type { Metadata } from "next";
import { AlternativePageView } from "@/components/alternative-page-view";
import { alternativePageMetadata } from "@/lib/alternatives/metadata";
import { ALTERNATIVES } from "@/lib/alternatives/meta";

export const dynamicParams = false;

/**
 * Prebuild every Japanese comparison URL.
 *
 * @returns One `{ slug }` per tool that has a Japanese page.
 */
export function generateStaticParams(): Array<{ locale: "ja"; slug: string }> {
  return ALTERNATIVES.flatMap((item) => (item.ja ? [{ locale: "ja", slug: item.ja.slug }] : []));
}

/**
 * Japanese comparison metadata. English counterparts live under `/en/alternatives` and Korean under `/ko/alternatives`.
 *
 * @param params - Route slug.
 * @returns Metadata for `/hikaku/[slug]`.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return alternativePageMetadata(slug, "ja");
}

/** Japanese comparison article. @example GET /hikaku/chouseisan */
export default async function AlternativePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <AlternativePageView slug={slug} locale="ja" />;
}
