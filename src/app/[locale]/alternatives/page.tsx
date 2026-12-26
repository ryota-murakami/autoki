import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AlternativeIndexView } from "@/components/alternative-index-view";
import { alternativeIndexMetadata } from "@/lib/alternatives/metadata";

/** `/en/alternatives` and `/ko/alternatives`. Japanese is `/hikaku`. */
export function generateStaticParams(): Array<{ locale: "en" | "ko" }> {
  return [{ locale: "en" }, { locale: "ko" }];
}

/**
 * Index title. An unprefixed `/alternatives` 404s.
 *
 * @param params - `[locale]` from the URL.
 * @returns Metadata for that language.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale?: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (locale !== "en" && locale !== "ko") notFound();
  return alternativeIndexMetadata(locale);
}

/**
 * English or Korean comparison index.
 *
 * @param params - `[locale]` from the URL.
 * @example GET /en/alternatives
 */
export default async function AlternativeIndexPage({
  params,
}: {
  params: Promise<{ locale?: string }>;
}) {
  const { locale } = await params;
  if (locale !== "en" && locale !== "ko") notFound();
  return <AlternativeIndexView locale={locale} />;
}
