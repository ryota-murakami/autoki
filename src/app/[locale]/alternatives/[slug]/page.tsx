import type { Metadata } from "next";
import { AlternativePageView } from "@/components/alternative-page-view";
import { alternativePageMetadata } from "@/lib/alternatives/metadata";
import { ALTERNATIVES } from "@/lib/alternatives/meta";

export const dynamicParams = false;

/**
 * Prebuild every English comparison URL.
 *
 * @returns One `{ slug }` per tool that has an English page.
 */
export function generateStaticParams(): Array<{ locale: "en"; slug: string }> {
  return ALTERNATIVES.flatMap((item) => (item.en ? [{ locale: "en", slug: item.en.slug }] : []));
}

/**
 * English comparison metadata.
 *
 * @param params - Route slug.
 * @returns Metadata for `/en/alternatives/[slug]`.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return alternativePageMetadata(slug, "en");
}

/** English comparison article. @example GET /en/alternatives/doodle */
export default async function EnglishAlternativePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <AlternativePageView slug={slug} locale="en" />;
}
