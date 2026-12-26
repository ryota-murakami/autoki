import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AlternativePageView } from "@/components/alternative-page-view";
import { alternativePageMetadata } from "@/lib/alternatives/metadata";
import { ALTERNATIVES } from "@/lib/alternatives/meta";

export const dynamicParams = false;

/**
 * Prebuild every English and Korean comparison URL.
 *
 * @returns One `{ locale, slug }` per tool that has that language.
 */
export function generateStaticParams(): Array<{ locale: "en" | "ko"; slug: string }> {
  return ALTERNATIVES.flatMap((item) => [
    ...(item.en ? [{ locale: "en" as const, slug: item.en.slug }] : []),
    ...(item.ko ? [{ locale: "ko" as const, slug: item.ko.slug }] : []),
  ]);
}

/**
 * Comparison metadata for `/en/alternatives/[slug]` or `/ko/alternatives/[slug]`.
 *
 * @param params - Route locale and slug. A missing locale is the English unit render.
 * @returns Metadata for that article.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale?: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  // Direct unit calls omit the segment. Those files were written for English.
  const pageLocale = locale ?? "en";
  if (pageLocale !== "en" && pageLocale !== "ko") notFound();
  return alternativePageMetadata(slug, pageLocale);
}

/**
 * English or Korean comparison article.
 *
 * @param params - Route locale and slug. A missing locale is the English unit render.
 * @example GET /en/alternatives/doodle
 */
export default async function AlternativePage({
  params,
}: {
  params: Promise<{ locale?: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  // Direct unit calls pass only the slug. Those files were written for English.
  const pageLocale = locale ?? "en";
  if (pageLocale !== "en" && pageLocale !== "ko") notFound();
  return <AlternativePageView slug={slug} locale={pageLocale} />;
}
