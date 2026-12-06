import type { Metadata } from "next";
import { TimeDiffPairView } from "@/components/time-diff-pair-view";
import { timeDiffPairMetadata } from "@/lib/time-diff/metadata";
import { PAIRS } from "@/lib/time-diff/pairs";

export const dynamicParams = false;
/** Daily ISR. `TITLE_GAP_WINDOW_MS` in pair copy uses this same window. */
export const revalidate = 86_400;

/**
 * Prebuild every English city-pair URL that exists under `/jisa`.
 *
 * @returns One `{ slug }` per catalog pair.
 */
export function generateStaticParams(): Array<{ locale: "en"; slug: string }> {
  return PAIRS.map((pair) => ({ locale: "en", slug: pair.slug }));
}

/**
 * English pair metadata aimed at queries like "Tokyo New York time difference".
 *
 * @param params - Route slug.
 * @returns Metadata for `/en/time-difference/[slug]`.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return timeDiffPairMetadata(slug, "en");
}

/** English time-difference article. @example GET /en/time-difference/tokyo-new-york */
export default async function EnglishTimeDiffPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <TimeDiffPairView slug={slug} locale="en" />;
}
