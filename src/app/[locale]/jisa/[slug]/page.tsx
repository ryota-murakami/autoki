import type { Metadata } from "next";
import { TimeDiffPairView } from "@/components/time-diff-pair-view";
import { timeDiffPairMetadata } from "@/lib/time-diff/metadata";
import { PAIRS } from "@/lib/time-diff/pairs";

export const dynamicParams = false;
/** Daily ISR. `TITLE_GAP_WINDOW_MS` in pair copy uses this same window. */
export const revalidate = 86_400;

/**
 * Prebuild every Japanese city-pair URL.
 *
 * @returns One `{ slug }` per catalog pair.
 * @example
 * ```ts
 * generateStaticParams();
 * ```
 */
export function generateStaticParams(): Array<{ locale: "ja"; slug: string }> {
  return PAIRS.map((pair) => ({ locale: "ja", slug: pair.slug }));
}

/**
 * Japanese pair metadata. English lives at `/en/time-difference/[slug]`.
 *
 * @param params - Route slug.
 * @returns Metadata for `/jisa/[slug]`.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return timeDiffPairMetadata(slug, "ja");
}

/** Statically rendered Japanese time-difference page. @example GET /jisa/tokyo-new-york */
export default async function TimeDiffPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <TimeDiffPairView slug={slug} locale="ja" />;
}
