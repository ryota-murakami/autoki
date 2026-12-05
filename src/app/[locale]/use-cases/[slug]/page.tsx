import type { Metadata } from "next";
import { notFound } from "next/navigation";
import EnglishPage, {
  generateMetadata as enMeta,
  generateStaticParams as enParams,
} from "@/app/_pages/en/use-cases/slug/page";
import KoreanPage, {
  generateMetadata as koMeta,
  generateStaticParams as koParams,
} from "@/app/_pages/ko/use-cases/slug/page";
import { pickLocale } from "@/lib/i18n/locale-gate";

export const dynamicParams = false;

/** English and Korean occasion pages. Japanese slugs stay on `/tsukaikata`. */
export function generateStaticParams(): Array<{ locale: "en" | "ko"; slug: string }> {
  return [
    ...enParams().map((item) => ({ locale: "en" as const, slug: item.slug })),
    ...koParams().map((item) => ({ locale: "ko" as const, slug: item.slug })),
  ];
}

function unavailable(): never {
  notFound();
}

type Props = { params: Promise<{ locale?: string; slug: string }> };

/** Occasion title. Japanese 404s on this segment. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const load = pickLocale(locale, { ja: null, en: enMeta, ko: koMeta });
  if (load === null) notFound();
  return load({ params: Promise.resolve({ slug }) });
}

/** One English or Korean use-case page. */
export default async function UseCasePage({ params }: Props) {
  const { locale, slug } = await params;
  const screen = pickLocale(locale, { ja: unavailable, en: EnglishPage, ko: KoreanPage });
  return screen({ params: Promise.resolve({ slug }) });
}
